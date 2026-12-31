"""SQLite user_version migration chain that never rewrites a newer database."""

from __future__ import annotations

import sqlite3
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

from hx_email.server.schema_guard.snapshot import take_snapshot


@dataclass(frozen=True)
class Step:
    version: int
    apply: Callable[[sqlite3.Connection], None]


class NewerSchemaError(RuntimeError):
    """The database was written by a newer release; this release must not touch it."""

    def __init__(self, path: Path, found: int, supported: int) -> None:
        super().__init__(
            f"数据库 {path} 的结构版本是 {found}, 本程序最高支持 {supported}; "
            "它由更新的版本写入, 为避免覆盖数据已拒绝启动. "
            "请换回新版镜像, 或用 data/backups/ 里的快照恢复"
        )
        self.found = found
        self.supported = supported


def read_user_version(connection: sqlite3.Connection) -> int:
    return int(connection.execute("PRAGMA user_version").fetchone()[0])


def has_user_tables(connection: sqlite3.Connection) -> bool:
    row = connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' LIMIT 1"
    ).fetchone()
    return row is not None


# Refuse a newer database before any write; snapshot, then one transaction per Step
# Decision: .agents/notes/implemented/architecture/2027-01-01-sqlite-migration-chain.md
def run_chain(path: Path, steps: Sequence[Step], snapshot_dir: Path) -> int:
    """Bring the database at path to the last step's version; return that version."""
    versions: list[int] = [step.version for step in steps]
    if versions != sorted(set(versions)) or not versions:
        raise ValueError(f"migration steps must be strictly increasing: {versions}")
    latest: int = versions[-1]
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path, timeout=30, isolation_level=None)
    try:
        found: int = read_user_version(connection)
        if found > latest:
            raise NewerSchemaError(path, found, latest)
        pending: list[Step] = [step for step in steps if step.version > found]
        if not pending:
            return found
        if has_user_tables(connection):
            take_snapshot(connection, snapshot_dir, "pre-migrate", f"v{found}-to-v{latest}")
        for step in pending:
            apply_step(connection, path, step, latest)
        return latest
    finally:
        connection.close()


def apply_step(connection: sqlite3.Connection, path: Path, step: Step, latest: int) -> None:
    connection.execute("BEGIN IMMEDIATE")
    try:
        found: int = read_user_version(connection)
        if found > latest:
            raise NewerSchemaError(path, found, latest)
        if found < step.version:
            step.apply(connection)
            connection.execute(f"PRAGMA user_version = {int(step.version)}")
        connection.execute("COMMIT")
    except BaseException:
        connection.execute("ROLLBACK")
        raise
