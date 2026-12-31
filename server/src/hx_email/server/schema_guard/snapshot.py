"""Consistent SQLite snapshots with a fixed retention, and restore from one."""

from __future__ import annotations

import os
import sqlite3
import time
from pathlib import Path

KEEP_SNAPSHOTS: int = 3
SNAPSHOT_SUFFIX: str = ".sqlite3"


def take_snapshot(source: sqlite3.Connection, directory: Path, kind: str, detail: str) -> Path:
    """Copy the live database through the backup API, then keep the newest few of this kind."""
    directory.mkdir(parents=True, exist_ok=True)
    stamp: str = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    target_path: Path = directory / f"{kind}-{detail}-{stamp}-{time.time_ns()}{SNAPSHOT_SUFFIX}"
    partial: Path = target_path.with_name(target_path.name + ".partial")
    target = sqlite3.connect(partial)
    try:
        source.backup(target)
    finally:
        target.close()
    os.replace(partial, target_path)
    prune_snapshots(directory, kind)
    return target_path


def prune_snapshots(directory: Path, kind: str, keep: int = KEEP_SNAPSHOTS) -> None:
    snapshots: list[Path] = sorted(
        directory.glob(f"{kind}-*{SNAPSHOT_SUFFIX}"), key=lambda item: item.stat().st_mtime_ns
    )
    for stale in snapshots[:-keep] if keep > 0 else snapshots:
        stale.unlink(missing_ok=True)


def snapshot_file(database_path: Path, directory: Path, kind: str, detail: str) -> Path:
    """Snapshot a database file that may be in WAL mode."""
    source = sqlite3.connect(database_path, timeout=30)
    try:
        return take_snapshot(source, directory, kind, detail)
    finally:
        source.close()


def restore_snapshot(snapshot: Path, database_path: Path) -> None:
    """Replace the database (and its WAL side files) with a snapshot, atomically."""
    staged: Path = database_path.with_name(database_path.name + ".restoring")
    source = sqlite3.connect(snapshot)
    target = sqlite3.connect(staged)
    try:
        source.backup(target)
    finally:
        target.close()
        source.close()
    for side in ("-wal", "-shm"):
        Path(str(database_path) + side).unlink(missing_ok=True)
    os.replace(staged, database_path)
