"""Start / stop / resume the finance corpus downloader.

  run.py                       run everything (resumes automatically)
  run.py --detach              same, but as a hidden background process that survives this terminal
  run.py --source rbi,sebi     only some sources
  run.py --source rbi --limit 20   quick sample into data/finance_raw_sample (separate manifest)
  run.py --stop                ask a running downloader to finish its current files and exit
  run.py --rediscover          re-crawl the listings (picks up new documents) instead of resuming only downloads
"""
from __future__ import annotations

import argparse
import os
import sqlite3
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import core  # noqa: E402
import report  # noqa: E402
from engine import SOURCE_NAMES, Downloader  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", help=f"comma separated subset of: {', '.join(SOURCE_NAMES)}")
    ap.add_argument("--limit", type=int, help="sample mode: stop each source after N documents")
    ap.add_argument("--data-dir", type=Path, help="override data directory")
    ap.add_argument("--discover-only", action="store_true", help="only crawl listings, download nothing")
    ap.add_argument("--rediscover", action="store_true", help="redo discovery even if it completed earlier")
    ap.add_argument("--stop", action="store_true", help="stop a running downloader cleanly")
    ap.add_argument("--detach", action="store_true", help="relaunch as a hidden background process")
    args = ap.parse_args()

    data_dir = args.data_dir or (core.ROOT / "data" / ("finance_raw_sample" if args.limit else "finance_raw"))
    data_dir = data_dir.resolve()
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "logs").mkdir(exist_ok=True)

    if args.stop:
        return do_stop(data_dir)

    sources = [s.strip() for s in args.source.split(",")] if args.source else list(SOURCE_NAMES)
    bad = [s for s in sources if s not in SOURCE_NAMES]
    if bad:
        ap.error(f"unknown source(s): {bad}")

    pid = report.read_pid(data_dir)
    if pid and report.pid_alive(pid):
        print(f"A downloader is already running (PID {pid}). Use --stop first.")
        return 1

    if args.detach:
        cmd = [sys.executable, str(HERE / "run.py")] + [a for a in sys.argv[1:] if a != "--detach"]
        out = open(data_dir / "logs" / "run.out", "ab")
        flags = 0
        if os.name == "nt":
            flags = 0x00000008 | 0x00000200 | 0x08000000  # DETACHED_PROCESS | NEW_PROCESS_GROUP | NO_WINDOW
        p = subprocess.Popen(cmd, cwd=str(core.ROOT), stdout=out, stderr=out, stdin=subprocess.DEVNULL,
                             creationflags=flags, close_fds=True)
        print(f"started detached downloader, PID {p.pid}; logs: {data_dir / 'logs' / 'run.out'}")
        return 0

    Downloader(data_dir, sources, limit=args.limit, rediscover=args.rediscover,
               discover_only=args.discover_only).run()
    return 0


def do_stop(data_dir: Path) -> int:
    pid = report.read_pid(data_dir)
    if not pid or not report.pid_alive(pid):
        print("No downloader is running.")
        (data_dir / "downloader.pid").unlink(missing_ok=True)
        return 0
    (data_dir / "STOP").write_text("stop\n")
    print(f"Stop requested for PID {pid}; waiting for it to finish current files ...")
    for _ in range(180):
        time.sleep(2)
        if not report.pid_alive(pid):
            print("Downloader stopped cleanly.")
            return 0
    print("Still shutting down (a large file may be in progress). It will exit on its own; check status.py.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
