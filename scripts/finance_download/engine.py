"""Orchestration: per-source discover + download threads, progress writer, stop/disk guards."""
from __future__ import annotations

import base64
import importlib
import json
import os
import sqlite3
import threading
import time
import traceback
from pathlib import Path
from types import ModuleType

import core
from core import (BadContent, BlockedError, Context, DiscoveryLimit, FetchError, Fetcher, Manifest,
                  RobotsDisallowed, Stopped, setup_logger)
import report

SOURCE_NAMES = ["rbi", "sebi", "cbic", "gstcouncil", "indiacode", "itax", "mca"]


def load_sources(names: list[str]) -> dict[str, ModuleType]:
    return {n: importlib.import_module(f"sources.{n}") for n in names}


# --------------------------------------------------------------------------- generic handlers
def handle_plain(ctx: Context, row: sqlite3.Row) -> None:
    meta = json.loads(row["meta"]) if row["meta"] else {}
    expect_pdf = meta.get("expect") == "pdf" or core.ext_from_url(row["file_url"]) == ".pdf"
    part = ctx.dest_path(row, ".part")
    info = ctx.f.download(row["file_url"], part, expect_pdf=expect_pdf, headers=meta.get("headers"))
    ctx.finalize_download(row, part, info, expect_pdf=expect_pdf)


def handle_b64_json(ctx: Context, row: sqlite3.Row) -> None:
    """GET a JSON document {"data": "<base64 pdf>"} (CBIC tax portal)."""
    resp = ctx.f.get(row["file_url"], headers={"Accept": "application/json"})
    try:
        payload = resp.json()
        data = payload.get("data") or payload.get("pdfData")
    except ValueError:
        raise BadContent(f"non-JSON answer ({resp.headers.get('content-type')})")
    if not data:
        raise BadContent("API returned no document data")
    content = base64.b64decode(data)
    if b"%PDF" not in content[:1024]:
        raise BadContent(f"decoded payload is not a PDF (starts {content[:30]!r})")
    ctx.store_bytes(row, content, ".pdf", "application/pdf")


GENERIC_HANDLERS = {"plain": handle_plain, "b64_json": handle_b64_json}


# --------------------------------------------------------------------------- source runner
class SourceRunner:
    def __init__(self, name: str, mod: ModuleType, data_dir: Path, manifest: Manifest, fetcher: Fetcher,
                 stop: threading.Event, limit: int | None, rediscover: bool, discover_only: bool):
        self.name, self.mod, self.m, self.stop = name, mod, manifest, stop
        self.log = setup_logger(name, data_dir / "logs")
        self.ctx = Context(name, data_dir, manifest, fetcher, stop, self.log, limit)
        self.handlers = dict(GENERIC_HANDLERS)
        self.handlers.update(getattr(mod, "HANDLERS", {}))
        self.rediscover, self.discover_only = rediscover, discover_only
        self.discovery_finished = threading.Event()
        self.blocked_reason: str | None = None
        self.threads = [threading.Thread(target=self._discover, name=f"{name}-discover", daemon=True)]
        if not discover_only:
            self.threads.append(threading.Thread(target=self._worker, name=f"{name}-download", daemon=True))

    def start(self) -> None:
        for t in self.threads:
            t.start()

    def alive(self) -> bool:
        return any(t.is_alive() for t in self.threads)

    # -- discovery
    def _discover(self) -> None:
        st = self.m.get_state(self.name)
        try:
            if self.rediscover:
                self.m.clear_cursors(self.name)
                self.m.set_state(self.name, discover_done=0)
                st["discover_done"] = 0
            if st.get("discover_done"):
                self.log.info("discovery already complete (use --rediscover to refresh)")
                self.m.set_state(self.name, status="discovered" if self.discover_only else "downloading")
                return
            self.m.set_state(self.name, status="discovering", message=None, last_error=None,
                             started_at=core.now_iso())
            self.mod.discover(self.ctx)
            self.m.set_state(self.name, discover_done=1,
                             status="discovered" if self.discover_only else "downloading")
            self.log.info("discovery finished")
        except Stopped:
            self.log.info("discovery interrupted by stop request")
            self.m.set_state(self.name, status="stopped")
        except DiscoveryLimit:
            self.log.info("discovery stopped at --limit")
            self.m.set_state(self.name, status="downloading")
        except BlockedError as e:
            self.blocked_reason = str(e)
            self.log.error("BLOCKED: %s", e)
            self.m.set_state(self.name, status="blocked", message=f"blocked: {e}"[:400])
        except Exception as e:  # noqa: BLE001
            self.log.error("discovery failed: %s\n%s", e, traceback.format_exc())
            self.m.set_state(self.name, status="error", last_error=f"discovery: {type(e).__name__}: {e}"[:400])
        finally:
            self.discovery_finished.set()

    # -- download
    def _worker(self) -> None:
        ctx, m = self.ctx, self.m
        done_run = 0
        block_streak = 0
        try:
            while not self.stop.is_set():
                if self.blocked_reason:
                    return
                if ctx.limit is not None and done_run >= ctx.limit:
                    return
                row = m.next_pending(self.name)
                if row is None:
                    n, nxt = m.pending_info(self.name)
                    if n == 0 and self.discovery_finished.is_set():
                        return
                    wait = 5.0 if not nxt else max(1.0, min(30.0, nxt - time.time()))
                    self.stop.wait(wait)
                    continue
                try:
                    ctx.check_disk()
                    handler = self.handlers[row["handler"]]
                    handler(ctx, row)
                    done_run += 1
                    block_streak = 0
                except Stopped:
                    return
                except RobotsDisallowed:
                    m.mark_skipped(row["id"], "disallowed by robots.txt")
                except BlockedError as e:
                    block_streak += 1
                    m.mark_fail(row["id"], f"blocked: {e}")
                    self.log.error("blocked on %s: %s", row["file_url"], e)
                    if block_streak >= 10:
                        self.blocked_reason = str(e)
                        m.set_state(self.name, status="blocked", message=f"blocked after 10 consecutive block pages: {e}"[:400])
                        return
                except (FetchError, BadContent) as e:
                    m.mark_fail(row["id"], str(e))
                    self.log.warning("fail %s: %s", row["file_url"], e)
                except Exception as e:  # noqa: BLE001
                    m.mark_fail(row["id"], f"{type(e).__name__}: {e}")
                    self.log.error("error on %s: %s\n%s", row["file_url"], e, traceback.format_exc())
        finally:
            if self.stop.is_set():
                if self.m.get_state(self.name).get("status") in ("discovering", "downloading"):
                    self.m.set_state(self.name, status="stopped")
            else:
                self._finish_state()

    def _finish_state(self) -> None:
        st = self.m.get_state(self.name)
        if st.get("status") in ("blocked", "error"):
            return
        n_pending, _ = self.m.pending_info(self.name)
        if st.get("discover_done") and n_pending == 0:
            failed = self.m.count(self.name, status="failed")
            if failed:
                self.m.set_state(self.name, status="done", last_error=f"{failed} files failed after 5 attempts")
            else:
                self.m.set_state(self.name, status="done")
        elif n_pending:
            self.m.set_state(self.name, status="stopped")  # limit reached


# --------------------------------------------------------------------------- top level
class Downloader:
    def __init__(self, data_dir: Path, sources: list[str], limit: int | None = None, rediscover: bool = False,
                 discover_only: bool = False):
        self.data_dir = data_dir
        self.sources = sources
        self.limit, self.rediscover, self.discover_only = limit, rediscover, discover_only
        self.stop = threading.Event()
        self.log = setup_logger("run", data_dir / "logs", console=True)
        self.m = Manifest(data_dir / "manifest.sqlite")
        self.fetcher = Fetcher(self.stop, self.log)
        self.runners: list[SourceRunner] = []

    def _progress_loop(self) -> None:
        stop_file = self.data_dir / "STOP"
        last_write = 0.0
        while True:
            now = time.time()
            if stop_file.exists() and not self.stop.is_set():
                self.log.info("STOP file found - finishing current files and exiting")
                self.m.meta_set("stop_reason", "stopped by user (run.py --stop)")
                self.stop.set()
            if now - last_write >= 60 or self.stop.is_set() or not any(r.alive() for r in self.runners):
                self.write_progress()
                last_write = now
            if not any(r.alive() for r in self.runners):
                return
            self.stop.wait(2.0)

    def write_progress(self) -> None:
        try:
            self.m.meta_set("heartbeat", str(time.time()))
            db = sqlite3.connect(str(self.data_dir / "manifest.sqlite"), timeout=60)
            try:
                text = report.build_report(db, self.data_dir, self.sources)
            finally:
                db.close()
            tmp = self.data_dir / "PROGRESS.md.tmp"
            tmp.write_text(text, encoding="utf-8")
            tmp.replace(self.data_dir / "PROGRESS.md")
        except Exception as e:  # noqa: BLE001
            self.log.error("progress write failed: %s", e)

    def run(self) -> None:
        d = self.data_dir
        pid_file = d / "downloader.pid"
        pid_file.write_text(f"{os.getpid()}\n", encoding="utf-8")
        (d / "STOP").unlink(missing_ok=True)
        self.m.reset_failed()
        self.m.meta_set("run_started", core.now_iso())
        self.m.meta_set("stop_reason", "")
        mods = load_sources(self.sources)
        self.log.info("starting sources: %s (limit=%s)", ", ".join(self.sources), self.limit)
        for name in self.sources:
            cur = self.m.get_state(name).get("status")
            if cur in ("blocked", "error", "stopped", "discovering", "downloading"):
                self.m.set_state(name, status="queued")
            r = SourceRunner(name, mods[name], d, self.m, self.fetcher, self.stop, self.limit,
                             self.rediscover, self.discover_only)
            self.runners.append(r)
        for r in self.runners:
            r.start()
        try:
            self._progress_loop()
        finally:
            for r in self.runners:
                for t in r.threads:
                    t.join(timeout=300)
            for r in self.runners:
                if r.ctx.disk_stop_reason:
                    self.m.meta_set("stop_reason", r.ctx.disk_stop_reason)
            self.write_progress()
            pid_file.unlink(missing_ok=True)
            (d / "STOP").unlink(missing_ok=True)
            self.log.info("downloader exited")
