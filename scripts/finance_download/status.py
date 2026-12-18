"""Print the download progress table straight from the manifest (works whether or not the downloader runs).

  status.py            full report
  status.py --data-dir data/finance_raw_sample
"""
from __future__ import annotations

import argparse
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import core  # noqa: E402
import report  # noqa: E402
from engine import SOURCE_NAMES  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", type=Path, default=core.DEFAULT_DATA)
    args = ap.parse_args()
    db_path = args.data_dir / "manifest.sqlite"
    if not db_path.exists():
        print(f"No manifest at {db_path} - the downloader has not been started yet.")
        return 1
    db = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=30)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    print(report.build_report(db, args.data_dir, SOURCE_NAMES))
    return 0


if __name__ == "__main__":
    sys.exit(main())
