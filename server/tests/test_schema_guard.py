"""Lossless schema upgrades: version chain, newer-database refusal, pre-migration snapshots."""

from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path

import pytest
from hx_email.config import Settings
from hx_email.database import SCHEMA_STEPS, migrate
from hx_email.server.schema_guard import NewerSchemaError, Step, run_chain


def user_version(path: Path) -> int:
    with sqlite3.connect(path) as connection:
        return int(connection.execute("PRAGMA user_version").fetchone()[0])


def file_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def add_group(path: Path, name: str) -> None:
    with sqlite3.connect(path) as connection:
        connection.execute("INSERT INTO groups (user_id, name) VALUES (1, ?)", (name,))


def group_names(path: Path) -> list[str]:
    with sqlite3.connect(path) as connection:
        rows = connection.execute("SELECT name FROM groups ORDER BY id").fetchall()
    return [str(row[0]) for row in rows]


def add_nickname_column(connection: sqlite3.Connection) -> None:
    connection.execute("ALTER TABLE groups ADD COLUMN nickname TEXT NOT NULL DEFAULT ''")
    connection.execute("UPDATE groups SET nickname = name")


def next_release_steps() -> tuple[Step, ...]:
    return (*SCHEMA_STEPS, Step(SCHEMA_STEPS[-1].version + 1, add_nickname_column))


def checkpoint(path: Path) -> None:
    with sqlite3.connect(path) as connection:
        connection.execute("PRAGMA wal_checkpoint(TRUNCATE)")


def test_newer_database_is_refused_and_left_untouched(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    database_path = migrate(settings)
    add_group(database_path, "keep-me")
    newer: int = SCHEMA_STEPS[-1].version + 1
    with sqlite3.connect(database_path) as connection:
        connection.execute(f"PRAGMA user_version = {newer}")
    checkpoint(database_path)
    before: str = file_digest(database_path)

    with pytest.raises(NewerSchemaError) as raised:
        migrate(settings)

    assert str(newer) in str(raised.value)
    assert user_version(database_path) == newer
    assert file_digest(database_path) == before
    assert group_names(database_path) == ["keep-me"]


def test_upgrade_downgrade_upgrade_keeps_data(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    database_path = migrate(settings)
    current: int = SCHEMA_STEPS[-1].version
    add_group(database_path, "written-by-current")

    run_chain(database_path, next_release_steps(), settings.data_dir / "backups")
    add_group(database_path, "written-by-next")
    assert user_version(database_path) == current + 1

    with pytest.raises(NewerSchemaError):
        migrate(settings)
    assert user_version(database_path) == current + 1

    run_chain(database_path, next_release_steps(), settings.data_dir / "backups")
    assert group_names(database_path) == ["written-by-current", "written-by-next"]
    with sqlite3.connect(database_path) as connection:
        nicknames = connection.execute("SELECT nickname FROM groups ORDER BY id").fetchall()
    assert nicknames == [("written-by-current",), ("",)]


def test_upgrade_takes_snapshot_that_restores_old_release(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    database_path = migrate(settings)
    add_group(database_path, "before-upgrade")
    backups: Path = settings.data_dir / "backups"

    run_chain(database_path, next_release_steps(), backups)

    snapshots: list[Path] = sorted(backups.glob("pre-migrate-*.sqlite3"))
    assert len(snapshots) == 1
    assert user_version(snapshots[0]) == SCHEMA_STEPS[-1].version
    assert group_names(snapshots[0]) == ["before-upgrade"]


def test_snapshots_are_pruned_to_three(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    database_path = migrate(settings)
    backups: Path = settings.data_dir / "backups"
    for _ in range(5):
        with sqlite3.connect(database_path) as connection:
            connection.execute(f"PRAGMA user_version = {SCHEMA_STEPS[0].version - 1}")
        migrate(settings)

    assert len(list(backups.glob("pre-migrate-*.sqlite3"))) == 3


def test_failed_step_rolls_back_and_keeps_version(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    database_path = migrate(settings)
    current: int = SCHEMA_STEPS[-1].version

    def half_done(connection: sqlite3.Connection) -> None:
        connection.execute("ALTER TABLE groups ADD COLUMN half TEXT NOT NULL DEFAULT ''")
        raise RuntimeError("boom")

    with pytest.raises(RuntimeError, match="boom"):
        run_chain(database_path, (*SCHEMA_STEPS, Step(current + 1, half_done)), tmp_path / "b")

    assert user_version(database_path) == current
    with sqlite3.connect(database_path) as connection:
        columns = {row[1] for row in connection.execute("PRAGMA table_info(groups)")}
    assert "half" not in columns


def test_fresh_database_needs_no_snapshot(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)

    database_path = migrate(settings)

    assert user_version(database_path) == SCHEMA_STEPS[-1].version
    assert not (settings.data_dir / "backups").exists()


def test_corrupt_database_is_not_overwritten(tmp_path: Path) -> None:
    settings = Settings(data_dir=tmp_path)
    settings.database_path.parent.mkdir(parents=True, exist_ok=True)
    settings.database_path.write_bytes(b"not a sqlite file" * 64)
    before: str = file_digest(settings.database_path)

    with pytest.raises(sqlite3.DatabaseError):
        migrate(settings)

    assert file_digest(settings.database_path) == before
