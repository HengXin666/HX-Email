import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from hx_email.config import Settings
from hx_email.security import hash_password, migrate_stored_secrets
from hx_email.server.schema_guard import SCHEMA_STEPS, run_chain

__all__ = ["SCHEMA_STEPS", "connect", "migrate", "utc_now_iso"]


def utc_now_iso() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def connect(settings: Settings) -> sqlite3.Connection:
    connection = sqlite3.connect(settings.database_path, timeout=30)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA journal_mode=WAL")
    return connection


# Schema changes go through the guarded chain; only idempotent seeding runs here
# Decision: .agents/notes/implemented/architecture/2027-01-01-sqlite-migration-chain.md
def migrate(settings: Settings) -> Path:
    """Run pending schema steps (refusing a newer database), then idempotent seeding."""
    database_path = settings.database_path
    run_chain(database_path, SCHEMA_STEPS, settings.data_dir / "backups")
    with sqlite3.connect(database_path) as connection:
        connection.row_factory = sqlite3.Row
        connection.execute(
            """
            INSERT OR IGNORE INTO system_settings (key, value)
            VALUES ('registration_enabled', 'false')
            """
        )
        connection.execute(
            """
            INSERT OR IGNORE INTO users (username, password_hash, is_admin)
            VALUES (?, ?, 1)
            """,
            (settings.admin_username, hash_password(settings.admin_password)),
        )
        migrate_stored_secrets(settings, connection)
        seed_default_platform_rules(connection, settings)
    return database_path


def seed_default_platform_rules(connection: sqlite3.Connection, settings: Settings) -> None:
    """首次启动为管理员用户安装默认识别规则 (按种入标记只执行一次)。"""
    from hx_email.server.workspace.impl.rules_store import insert_default_rules

    seeded = connection.execute(
        "SELECT value FROM system_settings WHERE key = 'platform_rules_seeded_v1'"
    ).fetchone()
    if seeded is not None:
        return
    row = connection.execute(
        "SELECT id FROM users WHERE username = ?", (settings.admin_username,)
    ).fetchone()
    if row is None:
        return
    insert_default_rules(connection, int(row[0]))
    connection.execute(
        "INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, '1')",
        ("platform_rules_seeded_v1",),
    )
