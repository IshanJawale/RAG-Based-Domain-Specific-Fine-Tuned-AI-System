"""Shared plumbing for the finance corpus downloader.

Contains: paths/constants, the SQLite manifest, the polite per-host fetcher
(rate limit, retries, robots.txt, block-page detection) and small helpers.
"""
from __future__ import annotations

import hashlib
import json
import logging
import re
import shutil
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Iterable, Optional
from urllib.parse import unquote, urlparse
from urllib.robotparser import RobotFileParser

import requests

try:  # use the OS trust store: several Indian gov sites serve incomplete cert chains
    import truststore

    truststore.inject_into_ssl()
except ImportError:  # pragma: no cover
    pass

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA = ROOT / "data" / "finance_raw"

USER_AGENT = "SEVA-AI-corpus-builder/1.0 (research; polite crawler)"
MIN_INTERVAL = 1.0  # seconds between two requests to the same host
MIN_FREE_BYTES = 40 * 1024**3
MAX_ATTEMPTS = 5  # per manifest row


# --------------------------------------------------------------------------- errors
class FetchError(Exception):
    """Non-retryable (or retries exhausted) fetch failure."""

    def __init__(self, msg: str, status: int | None = None):
        super().__init__(msg)
        self.status = status


class BlockedError(FetchError):
    """The site answered with a bot-protection / access-denied page."""


class RobotsDisallowed(Exception):
    pass


class BadContent(Exception):
    """Downloaded bytes are not what the manifest row promised (e.g. HTML saved as .pdf)."""


class Stopped(Exception):
    pass


# --------------------------------------------------------------------------- helpers
def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def slug(text: str, maxlen: int = 80) -> str:
    text = unquote(text or "")
    text = re.sub(r"[^A-Za-z0-9._()-]+", "_", text).strip("._-")
    return (text[:maxlen].rstrip("._-")) or "doc"


_MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def parse_date(text: str | None) -> Optional[str]:
    """Best-effort conversion of the many date formats seen on these sites to YYYY-MM-DD."""
    if not text:
        return None
    t = str(text).strip()
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", t)
    if m:
        return m.group(0)
    m = re.search(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4})", t)
    if m:
        d, mo, y = map(int, m.groups())
        if 1 <= mo <= 12 and 1 <= d <= 31:
            return f"{y:04d}-{mo:02d}-{d:02d}"
    m = re.search(r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})", t)
    if m and m.group(1).lower() in _MONTHS:
        return f"{int(m.group(3)):04d}-{_MONTHS[m.group(1).lower()]:02d}-{int(m.group(2)):02d}"
    m = re.search(r"(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})", t)
    if m and m.group(2).lower() in _MONTHS:
        return f"{int(m.group(3)):04d}-{_MONTHS[m.group(2).lower()]:02d}-{int(m.group(1)):02d}"
    return None


def year_of(date: str | None, fallback: str | None = None) -> str:
    if date and re.match(r"\d{4}", date):
        return date[:4]
    if fallback and re.fullmatch(r"\d{4}", str(fallback)):
        return str(fallback)
    return "unknown"


_EXTS = {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".zip", ".htm", ".html", ".txt", ".rtf", ".ppt", ".pptx", ".json"}


def ext_from_url(url: str) -> str:
    path = urlparse(url).path.lower()
    for e in _EXTS:
        if path.endswith(e):
            return e
    return ""


def now_ts() -> float:
    return time.time()


# --------------------------------------------------------------------------- manifest
SCHEMA = """
CREATE TABLE IF NOT EXISTS files(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL, category TEXT NOT NULL, year TEXT,
  title TEXT, number TEXT, doc_date TEXT,
  page_url TEXT, file_url TEXT NOT NULL,
  handler TEXT NOT NULL DEFAULT 'plain', priority INTEGER NOT NULL DEFAULT 50, meta TEXT,
  status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT, next_try REAL NOT NULL DEFAULT 0,
  local_path TEXT, sha256 TEXT, bytes INTEGER, content_type TEXT,
  downloaded_at TEXT, discovered_at TEXT NOT NULL,
  UNIQUE(source, file_url));
CREATE INDEX IF NOT EXISTS idx_files_pick ON files(source, status, priority, id);
CREATE INDEX IF NOT EXISTS idx_files_done ON files(downloaded_at);
CREATE TABLE IF NOT EXISTS source_state(
  source TEXT PRIMARY KEY, status TEXT, message TEXT, discover_done INTEGER NOT NULL DEFAULT 0,
  started_at TEXT, updated_at TEXT, last_error TEXT);
CREATE TABLE IF NOT EXISTS cursors(source TEXT, key TEXT, value TEXT, PRIMARY KEY(source, key));
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT);
"""


class Manifest:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self.db = sqlite3.connect(str(path), check_same_thread=False, timeout=60)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.db.executescript(SCHEMA)
        self.db.commit()

    # -- low level
    def _x(self, sql: str, args: Iterable = ()) -> sqlite3.Cursor:
        with self._lock:
            cur = self.db.execute(sql, tuple(args))
            self.db.commit()
            return cur

    def _q(self, sql: str, args: Iterable = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self.db.execute(sql, tuple(args)).fetchall()

    # -- rows
    def add(self, source: str, category: str, file_url: str, *, title: str = "", number: str = "",
            doc_date: str | None = None, year: str | None = None, page_url: str | None = None,
            handler: str = "plain", priority: int = 50, meta: dict | None = None) -> bool:
        doc_date = parse_date(doc_date) or doc_date
        year = year or year_of(doc_date)
        cur = self._x(
            "INSERT OR IGNORE INTO files(source,category,year,title,number,doc_date,page_url,file_url,"
            "handler,priority,meta,discovered_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
            (source, category, year, (title or "")[:500], (number or "")[:200], doc_date, page_url, file_url,
             handler, priority, json.dumps(meta) if meta else None, now_iso()))
        return cur.rowcount > 0

    def exists(self, source: str, file_url: str) -> Optional[sqlite3.Row]:
        r = self._q("SELECT * FROM files WHERE source=? AND file_url=?", (source, file_url))
        return r[0] if r else None

    def next_pending(self, source: str) -> Optional[sqlite3.Row]:
        r = self._q("SELECT * FROM files WHERE source=? AND status='pending' AND next_try<=? "
                    "ORDER BY priority, id LIMIT 1", (source, now_ts()))
        return r[0] if r else None

    def pending_info(self, source: str) -> tuple[int, Optional[float]]:
        r = self._q("SELECT COUNT(*) c, MIN(next_try) m FROM files WHERE source=? AND status='pending'", (source,))[0]
        return r["c"], r["m"]

    def mark_done(self, row_id: int, path: str, sha: str, size: int, ctype: str | None) -> None:
        self._x("UPDATE files SET status='done', local_path=?, sha256=?, bytes=?, content_type=?, "
                "downloaded_at=?, last_error=NULL WHERE id=?", (path, sha, size, ctype, now_iso(), row_id))

    def mark_fail(self, row_id: int, err: str) -> None:
        row = self._q("SELECT attempts FROM files WHERE id=?", (row_id,))[0]
        attempts = row["attempts"] + 1
        if attempts >= MAX_ATTEMPTS:
            self._x("UPDATE files SET status='failed', attempts=?, last_error=? WHERE id=?",
                    (attempts, err[:500], row_id))
        else:
            delay = min(60 * 2 ** (attempts - 1), 1800)
            self._x("UPDATE files SET attempts=?, last_error=?, next_try=? WHERE id=?",
                    (attempts, err[:500], now_ts() + delay, row_id))

    def mark_skipped(self, row_id: int, why: str) -> None:
        self._x("UPDATE files SET status='skipped', last_error=? WHERE id=?", (why[:500], row_id))

    def count(self, source: str, *, status: str | None = None) -> int:
        if status:
            return self._q("SELECT COUNT(*) c FROM files WHERE source=? AND status=?", (source, status))[0]["c"]
        return self._q("SELECT COUNT(*) c FROM files WHERE source=?", (source,))[0]["c"]

    def reset_failed(self) -> int:
        """On restart: rows that failed 5 times in an earlier run get one more round of attempts? No -
        'failed' rows are final; only rows still 'pending' are retried. Their back-off timers are cleared."""
        self._x("UPDATE files SET next_try=0 WHERE status='pending'")
        return 0

    # -- source state
    def set_state(self, source: str, **kw: Any) -> None:
        with self._lock:
            self.db.execute("INSERT OR IGNORE INTO source_state(source) VALUES(?)", (source,))
            kw["updated_at"] = now_iso()
            cols = ", ".join(f"{k}=?" for k in kw)
            self.db.execute(f"UPDATE source_state SET {cols} WHERE source=?", (*kw.values(), source))
            self.db.commit()

    def get_state(self, source: str) -> dict:
        r = self._q("SELECT * FROM source_state WHERE source=?", (source,))
        return dict(r[0]) if r else {}

    def cursor_get(self, source: str, key: str, default: str | None = None) -> str | None:
        r = self._q("SELECT value FROM cursors WHERE source=? AND key=?", (source, key))
        return r[0]["value"] if r else default

    def cursor_set(self, source: str, key: str, value: str) -> None:
        self._x("INSERT OR REPLACE INTO cursors(source,key,value) VALUES(?,?,?)", (source, key, str(value)))

    def clear_cursors(self, source: str) -> None:
        self._x("DELETE FROM cursors WHERE source=?", (source,))

    def meta_get(self, key: str, default: str | None = None) -> str | None:
        r = self._q("SELECT value FROM meta WHERE key=?", (key,))
        return r[0]["value"] if r else default

    def meta_set(self, key: str, value: str) -> None:
        self._x("INSERT OR REPLACE INTO meta(key,value) VALUES(?,?)", (key, str(value)))


# --------------------------------------------------------------------------- fetcher
_BLOCK_RE = re.compile(
    r"access denied|request rejected|unauthori[sz]ed request blocked|you are not authori[sz]ed to view|"
    r"errors\.edgesuite\.net|attention required|are you a robot|verify you are human", re.I)
_TRANSIENT = {429, 500, 502, 503, 504, 520, 521, 522, 523, 524}


class _Gate:
    """One request at a time per host, >= MIN_INTERVAL between the end of one request and the next."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.last_end = 0.0
        self.penalty_until = 0.0

    @contextmanager
    def slot(self, stop: threading.Event):
        with self.lock:
            while True:
                wait = max(self.last_end + MIN_INTERVAL, self.penalty_until) - time.monotonic()
                if wait <= 0:
                    break
                if stop.is_set():
                    raise Stopped()
                time.sleep(min(wait, 1.0))
            try:
                yield
            finally:
                self.last_end = time.monotonic()


class Fetcher:
    def __init__(self, stop: threading.Event, log: logging.Logger, min_free: int = MIN_FREE_BYTES):
        self.stop = stop
        self.log = log
        self._gates: dict[str, _Gate] = {}
        self._sessions: dict[str, requests.Session] = {}
        self._robots: dict[str, Optional[RobotFileParser]] = {}
        self._glock = threading.Lock()
        self.robots_notes: dict[str, str] = {}
        self.disallowed: dict[str, int] = {}  # host -> count of robots-skipped URLs

    # -- plumbing
    def _gate(self, host: str) -> _Gate:
        with self._glock:
            return self._gates.setdefault(host, _Gate())

    def _session(self, host: str) -> requests.Session:
        with self._glock:
            s = self._sessions.get(host)
            if s is None:
                s = requests.Session()
                s.headers.update({"User-Agent": USER_AGENT, "Accept": "*/*"})
                self._sessions[host] = s
            return s

    def _sleep(self, seconds: float) -> None:
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if self.stop.is_set():
                raise Stopped()
            time.sleep(min(1.0, end - time.monotonic()))

    @staticmethod
    def host_of(url: str) -> str:
        return urlparse(url).netloc.lower()

    # -- robots
    def robots_allowed(self, url: str) -> bool:
        p = urlparse(url)
        host = p.netloc.lower()
        if host not in self._robots:
            self._load_robots(p.scheme, host)
        rp = self._robots.get(host)
        if rp is None:
            return True
        path = p.path or "/"
        if p.query:
            path += "?" + p.query
        return rp.can_fetch(USER_AGENT, path)

    def _load_robots(self, scheme: str, host: str) -> None:
        url = f"{scheme}://{host}/robots.txt"
        rp: Optional[RobotFileParser] = None
        note = ""
        try:
            resp = self._raw("GET", url, headers=None, tries=2)
            ctype = resp.headers.get("content-type", "")
            if resp.status_code == 200 and "html" not in ctype.lower():
                rp = RobotFileParser()
                rp.parse(resp.text.splitlines())
                note = "robots.txt honoured"
            elif resp.status_code == 200:
                note = "robots.txt URL returned HTML (none published)"
            else:
                note = f"robots.txt unavailable (HTTP {resp.status_code}); treated as no restrictions"
        except (FetchError, requests.RequestException) as e:
            note = f"robots.txt unreachable ({str(e)[:80]}); treated as no restrictions"
        self._robots[host] = rp
        self.robots_notes[host] = note
        self.log.info("robots %s: %s", host, note)

    # -- core request with retries
    def _raw(self, method: str, url: str, *, headers: dict | None, tries: int, **kw: Any) -> requests.Response:
        host = self.host_of(url)
        gate, sess = self._gate(host), self._session(host)
        last: Exception | None = None
        for attempt in range(tries):
            if self.stop.is_set():
                raise Stopped()
            retry_after = 0.0
            try:
                with gate.slot(self.stop):
                    resp = sess.request(method, url, headers=headers, timeout=(20, 120), **kw)
                    body_len = len(resp.content)
                if resp.status_code in _TRANSIENT:
                    try:
                        retry_after = min(float(resp.headers.get("Retry-After", 0)), 300)
                    except ValueError:
                        retry_after = 0
                    last = FetchError(f"HTTP {resp.status_code}", resp.status_code)
                    if resp.status_code == 429:
                        gate.penalty_until = time.monotonic() + max(retry_after, 30)
                else:
                    self._check_blocked(resp, body_len)
                    return resp
            except (requests.ConnectionError, requests.Timeout, requests.exceptions.ChunkedEncodingError) as e:
                last = FetchError(f"{type(e).__name__}: {str(e)[:120]}")
            if attempt < tries - 1:
                delay = max(retry_after, min(4 * 2 ** attempt, 120))
                self.log.warning("retry %d/%d for %s in %.0fs (%s)", attempt + 1, tries - 1, url, delay, last)
                self._sleep(delay)
        assert last is not None
        raise last if isinstance(last, FetchError) else FetchError(str(last))

    @staticmethod
    def _check_blocked(resp: requests.Response, body_len: int) -> None:
        if resp.status_code in (403, 406, 418, 200, 401) and body_len < 3000:
            ctype = resp.headers.get("content-type", "").lower()
            if "json" in ctype or "pdf" in ctype:
                return
            if _BLOCK_RE.search(resp.text[:3000]):
                snippet = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", resp.text))[:160].strip()
                raise BlockedError(f"HTTP {resp.status_code} block page: {snippet}", resp.status_code)

    def get(self, url: str, *, params: dict | None = None, headers: dict | None = None,
            method: str = "GET", data: Any = None, tries: int = 5, check_robots: bool = True) -> requests.Response:
        """Polite GET/POST returning the fully-read response. Raises FetchError/BlockedError/RobotsDisallowed."""
        if check_robots and not self.robots_allowed(url):
            self.disallowed[self.host_of(url)] = self.disallowed.get(self.host_of(url), 0) + 1
            raise RobotsDisallowed(url)
        resp = self._raw(method, url, headers=headers, tries=tries, params=params, data=data)
        if resp.status_code >= 400:
            raise FetchError(f"HTTP {resp.status_code}", resp.status_code)
        return resp

    def json(self, url: str, **kw: Any) -> Any:
        resp = self.get(url, headers={"Accept": "application/json"}, **kw)
        try:
            return resp.json()
        except ValueError:
            raise FetchError(f"non-JSON response ({resp.headers.get('content-type')}): {resp.text[:100]!r}")

    def download(self, url: str, dest: Path, *, expect_pdf: bool, headers: dict | None = None,
                 tries: int = 5) -> dict:
        """Stream `url` to `dest` (a .part path). Returns sha256/bytes/content-type/head. The host slot is held
        for the whole transfer (one connection per host)."""
        if not self.robots_allowed(url):
            self.disallowed[self.host_of(url)] = self.disallowed.get(self.host_of(url), 0) + 1
            raise RobotsDisallowed(url)
        host = self.host_of(url)
        gate, sess = self._gate(host), self._session(host)
        last: Exception | None = None
        dest.parent.mkdir(parents=True, exist_ok=True)
        for attempt in range(tries):
            if self.stop.is_set():
                raise Stopped()
            retry_after = 0.0
            try:
                with gate.slot(self.stop):
                    resp = sess.get(url, headers=headers, timeout=(20, 120), stream=True)
                    try:
                        if resp.status_code in _TRANSIENT:
                            try:
                                retry_after = min(float(resp.headers.get("Retry-After", 0)), 300)
                            except ValueError:
                                retry_after = 0
                            if resp.status_code == 429:
                                gate.penalty_until = time.monotonic() + max(retry_after, 30)
                            last = FetchError(f"HTTP {resp.status_code}", resp.status_code)
                        elif resp.status_code >= 400:
                            body = resp.content[:3000]
                            if resp.status_code in (403, 406, 418) and _BLOCK_RE.search(body.decode("latin-1")):
                                raise BlockedError(f"HTTP {resp.status_code} block page", resp.status_code)
                            raise FetchError(f"HTTP {resp.status_code}", resp.status_code)
                        else:
                            h = hashlib.sha256()
                            size = 0
                            head = b""
                            with open(dest, "wb") as fh:
                                for chunk in resp.iter_content(1 << 16):
                                    if not chunk:
                                        continue
                                    if len(head) < 2048:
                                        head += chunk[: 2048 - len(head)]
                                    h.update(chunk)
                                    size += len(chunk)
                                    fh.write(chunk)
                            return {"sha256": h.hexdigest(), "bytes": size,
                                    "content_type": resp.headers.get("content-type"), "head": head,
                                    "final_url": resp.url}
                    finally:
                        resp.close()
            except (requests.ConnectionError, requests.Timeout, requests.exceptions.ChunkedEncodingError) as e:
                last = FetchError(f"{type(e).__name__}: {str(e)[:120]}")
            if attempt < tries - 1:
                delay = max(retry_after, min(4 * 2 ** attempt, 120))
                self.log.warning("retry %d/%d for %s in %.0fs (%s)", attempt + 1, tries - 1, url, delay, last)
                self._sleep(delay)
        assert last is not None
        raise last if isinstance(last, FetchError) else FetchError(str(last))


# --------------------------------------------------------------------------- source context
class Context:
    """What a source module gets: fetcher, manifest, logging, limits and storage helpers."""

    def __init__(self, source: str, data_dir: Path, manifest: Manifest, fetcher: Fetcher,
                 stop: threading.Event, log: logging.Logger, limit: int | None = None):
        self.source, self.data_dir, self.m, self.f = source, data_dir, manifest, fetcher
        self.stop, self.log, self.limit = stop, log, limit
        self.added = 0  # rows added this run (for --limit)
        self._disk_checked = 0.0
        self.disk_stop_reason: str | None = None

    # -- discovery helpers
    def add(self, category: str, file_url: str, **kw: Any) -> bool:
        if self.limit is not None and self.added >= self.limit:
            raise DiscoveryLimit()
        ok = self.m.add(self.source, category, file_url, **kw)
        if ok:
            self.added += 1
        return ok

    def check_stop(self) -> None:
        if self.stop.is_set():
            raise Stopped()

    # -- storage
    def dest_path(self, row: sqlite3.Row | dict, ext: str) -> Path:
        base = row["number"] if row["number"] else row["title"]
        name = f"{slug(base or 'doc', 90)}__{row['id']}{ext}"
        year = row["year"] or "unknown"
        return self.data_dir / self.source / slug(row["category"], 60) / slug(str(year), 10) / name

    def check_disk(self) -> None:
        t = time.monotonic()
        if t - self._disk_checked < 10:
            return
        self._disk_checked = t
        free = shutil.disk_usage(self.data_dir).free
        if free < MIN_FREE_BYTES:
            self.disk_stop_reason = f"disk guard: only {free / 1024**3:.1f} GB free on drive (< 40 GB)"
            self.stop.set()
            raise Stopped()

    def store_bytes(self, row: sqlite3.Row, content: bytes, ext: str, ctype: str | None) -> Path:
        dest = self.dest_path(row, ext)
        dest.parent.mkdir(parents=True, exist_ok=True)
        part = dest.with_suffix(dest.suffix + ".part")
        part.write_bytes(content)
        part.replace(dest)
        self.m.mark_done(row["id"], str(dest.relative_to(self.data_dir)).replace("\\", "/"),
                         hashlib.sha256(content).hexdigest(), len(content), ctype)
        return dest

    def inline(self, category: str, key_url: str, content: bytes | str, *, ext: str = ".html",
               ctype: str = "text/html", **kw: Any) -> bool:
        """Register a document whose content we already have in hand (HTML text, JSON...) and store it now."""
        if isinstance(content, str):
            content = content.encode("utf-8")
        if self.limit is not None and self.added >= self.limit:
            raise DiscoveryLimit()
        if not self.m.add(self.source, category, key_url, handler="inline", **kw):
            return False
        self.added += 1
        row = self.m.exists(self.source, key_url)
        self.store_bytes(row, content, ext, ctype)
        return True

    def finalize_download(self, row: sqlite3.Row, part: Path, info: dict, *, expect_pdf: bool) -> Path:
        head = info["head"]
        is_pdf = b"%PDF" in head[:1024]
        ext = ext_from_url(row["file_url"])
        if expect_pdf or ext == ".pdf":
            if not is_pdf:
                part.unlink(missing_ok=True)
                raise BadContent(f"expected PDF but got {info.get('content_type')} "
                                 f"({info['bytes']} bytes, starts {head[:40]!r})")
            ext = ".pdf"
        else:
            if is_pdf:
                ext = ".pdf"
            elif not ext:
                ct = (info.get("content_type") or "").lower()
                ext = ".html" if "html" in ct else ".json" if "json" in ct else ".txt" if "text" in ct else ".bin"
        if info["bytes"] == 0:
            part.unlink(missing_ok=True)
            raise BadContent("empty file")
        dest = self.dest_path(row, ext)
        dest.parent.mkdir(parents=True, exist_ok=True)
        part.replace(dest)
        self.m.mark_done(row["id"], str(dest.relative_to(self.data_dir)).replace("\\", "/"),
                         info["sha256"], info["bytes"], info.get("content_type"))
        return dest


class DiscoveryLimit(Exception):
    pass


def setup_logger(name: str, log_dir: Path, console: bool = False) -> logging.Logger:
    log_dir.mkdir(parents=True, exist_ok=True)
    lg = logging.getLogger(name)
    lg.setLevel(logging.INFO)
    if not lg.handlers:
        fh = logging.FileHandler(log_dir / f"{name}.log", encoding="utf-8")
        fh.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        lg.addHandler(fh)
        if console:
            ch = logging.StreamHandler()
            ch.setFormatter(logging.Formatter("%(asctime)s [%(name)s] %(message)s"))
            lg.addHandler(ch)
    lg.propagate = False
    return lg
