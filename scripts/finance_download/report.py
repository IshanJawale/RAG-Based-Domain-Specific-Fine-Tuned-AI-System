"""Progress report (PROGRESS.md / status.py) rendered from the manifest."""
from __future__ import annotations

import ctypes
import os
import shutil
import sqlite3
import time
from datetime import datetime, timedelta
from pathlib import Path

RATE_WINDOW = 300  # seconds used for the "current rate" figures


def pid_alive(pid: int) -> bool:
    """True if a process with this PID exists (Windows-safe; never signals the process)."""
    if pid <= 0:
        return False
    if os.name == "nt":
        k32 = ctypes.windll.kernel32
        h = k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        try:
            code = ctypes.c_ulong()
            if not k32.GetExitCodeProcess(h, ctypes.byref(code)):
                return False
            return code.value == 259  # STILL_ACTIVE
        finally:
            k32.CloseHandle(h)
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def read_pid(data_dir: Path) -> int | None:
    try:
        return int((data_dir / "downloader.pid").read_text().split()[0])
    except (OSError, ValueError, IndexError):
        return None


def heartbeat_age(db: sqlite3.Connection) -> float | None:
    r = db.execute("SELECT value FROM meta WHERE key='heartbeat'").fetchone()
    if not r:
        return None
    try:
        return time.time() - float(r[0])
    except ValueError:
        return None


def downloader_alive(data_dir: Path, db: sqlite3.Connection) -> tuple[bool, int | None]:
    pid = read_pid(data_dir)
    if pid is None or not pid_alive(pid):
        return False, pid
    age = heartbeat_age(db)
    return (age is not None and age < 180), pid


def _gb(n: int | None) -> str:
    return f"{(n or 0) / 1024**3:.2f}"


def _fmt_eta(seconds: float) -> str:
    if seconds < 90:
        return "<2 min"
    td = timedelta(seconds=int(seconds))
    if td.days:
        return f"{td.days}d {td.seconds // 3600}h"
    h, rem = divmod(td.seconds, 3600)
    return f"{h}h {rem // 60}m" if h else f"{rem // 60}m"


def build_report(db: sqlite3.Connection, data_dir: Path, source_names: list[str] | None = None) -> str:
    db.row_factory = sqlite3.Row
    alive, pid = downloader_alive(data_dir, db)
    meta = {r["key"]: r["value"] for r in db.execute("SELECT * FROM meta")}
    states = {r["source"]: dict(r) for r in db.execute("SELECT * FROM source_state")}
    names = list(source_names or [])
    for s in states:
        if s not in names:
            names.append(s)
    free = shutil.disk_usage(data_dir).free
    cutoff = (datetime.now().astimezone() - timedelta(seconds=RATE_WINDOW)).isoformat(timespec="seconds")

    lines = ["# SEVA AI finance corpus download - progress", ""]
    lines.append(f"- Downloader: **{'RUNNING' if alive else 'NOT RUNNING'}**"
                 + (f" (PID {pid})" if pid and alive else "")
                 + (f" - stopped because: {meta['stop_reason']}" if not alive and meta.get("stop_reason") else ""))
    lines.append(f"- Started: {meta.get('run_started', '-')}")
    lines.append(f"- Last update: {datetime.now().astimezone().isoformat(timespec='seconds')}")
    lines.append(f"- Free disk space on data drive: {free / 1024**3:.1f} GB (guard stops downloading below 40 GB)")
    lines.append(f"- Data directory: `{data_dir}`")
    lines.append("")

    head = ("| Source | Status | Discovered | Downloaded | Failed | Skipped | Pending | GB on disk "
            "| Rate | ETA | Last error / note |")
    lines += ["## Per source", "", head, "|" + "---|" * 11]
    tot = dict(disc=0, done=0, failed=0, skipped=0, pending=0, bytes=0, rate_files=0.0, rate_bytes=0.0)
    for name in names:
        r = db.execute(
            "SELECT COUNT(*) disc, "
            "SUM(status='done') done, SUM(status='failed') failed, SUM(status='skipped') skipped, "
            "SUM(status='pending') pending, SUM(CASE WHEN status='done' THEN bytes ELSE 0 END) bytes "
            "FROM files WHERE source=?", (name,)).fetchone()
        rr = db.execute("SELECT COUNT(*) n, COALESCE(SUM(bytes),0) b FROM files WHERE source=? AND downloaded_at>=? "
                        "AND handler!='inline'", (name, cutoff)).fetchone()
        st = states.get(name, {})
        status = st.get("status") or "queued"
        if not alive and status in ("discovering", "downloading", "queued"):
            status = f"paused ({status})" if status != "queued" else "not started"
        done, failed, skipped, pending = (r["done"] or 0), (r["failed"] or 0), (r["skipped"] or 0), (r["pending"] or 0)
        fpm = rr["n"] / (RATE_WINDOW / 60) if alive else 0.0
        mbps = rr["b"] / RATE_WINDOW / 1024**2 if alive else 0.0
        rate = f"{fpm:.1f} files/min, {mbps:.2f} MB/s" if alive and status in ("discovering", "downloading") else "-"
        if alive and fpm > 0 and pending:
            eta = _fmt_eta(pending / fpm * 60)
            if status == "discovering":
                eta = ">= " + eta
        elif status == "done":
            eta = "-"
        else:
            eta = "?"
        err = db.execute("SELECT last_error FROM files WHERE source=? AND last_error IS NOT NULL "
                         "ORDER BY id DESC LIMIT 1", (name,)).fetchone()
        note = st.get("message") or ""
        last_err = st.get("last_error") or (err["last_error"] if err else "")
        text = "; ".join(x for x in (note, last_err) if x).replace("|", "/").replace("\n", " ")[:220]
        lines.append(f"| {name} | {status} | {r['disc']} | {done} | {failed} | {skipped} | {pending} | "
                     f"{_gb(r['bytes'])} | {rate} | {eta} | {text} |")
        tot["disc"] += r["disc"]; tot["done"] += done; tot["failed"] += failed
        tot["skipped"] += skipped; tot["pending"] += pending; tot["bytes"] += r["bytes"] or 0
        tot["rate_files"] += fpm; tot["rate_bytes"] += mbps
    eta_all = _fmt_eta(tot["pending"] / tot["rate_files"] * 60) if alive and tot["rate_files"] > 0 and tot["pending"] else "?"
    lines.append(f"| **TOTAL** | | {tot['disc']} | {tot['done']} | {tot['failed']} | {tot['skipped']} | "
                 f"{tot['pending']} | {_gb(tot['bytes'])} | {tot['rate_files']:.1f} files/min, "
                 f"{tot['rate_bytes']:.2f} MB/s | {eta_all} | |")
    lines.append("")
    lines.append("Rates are averaged over the last 5 minutes. ETA only covers files discovered so far "
                 "(it grows while a source is still discovering).")
    lines.append("")

    lines += ["## Per category", "", "| Source | Category | Discovered | Downloaded | Failed | Skipped | Pending | GB |",
              "|---|---|---|---|---|---|---|---|"]
    for r in db.execute(
            "SELECT source, category, COUNT(*) disc, SUM(status='done') done, SUM(status='failed') failed, "
            "SUM(status='skipped') skipped, SUM(status='pending') pending, "
            "SUM(CASE WHEN status='done' THEN bytes ELSE 0 END) bytes FROM files GROUP BY source, category "
            "ORDER BY source, category"):
        lines.append(f"| {r['source']} | {r['category']} | {r['disc']} | {r['done'] or 0} | {r['failed'] or 0} | "
                     f"{r['skipped'] or 0} | {r['pending'] or 0} | {_gb(r['bytes'])} |")
    lines.append("")
    return "\n".join(lines)
