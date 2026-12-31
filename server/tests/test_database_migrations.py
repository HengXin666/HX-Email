import sqlite3

from hx_email.config import Settings
from hx_email.database import SCHEMA_STEPS, migrate


def test_migrate_creates_sqlite_database_in_configured_data_dir(tmp_path):
    settings = Settings(data_dir=tmp_path / "hx-data")

    database_path = migrate(settings)

    assert database_path == tmp_path / "hx-data" / "hx_email.sqlite3"
    assert database_path.exists()

    with sqlite3.connect(database_path) as connection:
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        registration_enabled = connection.execute(
            "SELECT value FROM system_settings WHERE key = 'registration_enabled'"
        ).fetchone()[0]
        admin = connection.execute(
            "SELECT username, is_admin FROM users WHERE username = ?",
            (settings.admin_username,),
        ).fetchone()
        email_accounts_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(email_accounts)").fetchall()
        }
        usable_email_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(usable_emails)").fetchall()
        }
        group_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(groups)").fetchall()
        }
        temp_mailbox_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(temp_mailboxes)").fetchall()
        }
        platform_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(platforms)").fetchall()
        }
        platform_binding_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(platform_bindings)").fetchall()
        }
        mail_pool_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(mail_pool_entries)").fetchall()
        }
        fetched_message_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(fetched_messages)").fetchall()
        }
        delivery_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(message_deliveries)").fetchall()
        }

    assert version == SCHEMA_STEPS[-1].version
    assert registration_enabled == "false"
    assert admin == (settings.admin_username, 1)
    assert {"provider", "primary_address", "status"}.issubset(email_accounts_columns)
    assert {"email_account_id", "kind", "status", "group_id", "created_at"}.issubset(
        usable_email_columns
    )
    assert {"notify_enabled", "polling_enabled", "allowed_provider"}.issubset(group_columns)
    assert {"user_id", "usable_email_id", "provider", "provider_mailbox_id"}.issubset(
        temp_mailbox_columns
    )
    assert {"user_id", "name"}.issubset(platform_columns)
    assert {"user_id", "usable_email_id", "platform_id", "status", "notes"}.issubset(
        platform_binding_columns
    )
    assert {
        "user_id",
        "usable_email_id",
        "status",
        "claim_key",
        "completed_project_key",
    }.issubset(mail_pool_columns)
    assert {"email_account_id", "message_id", "body_hash"}.issubset(fetched_message_columns)
    assert {
        "fetched_message_id",
        "channel",
        "status",
        "attempts",
        "last_error",
        "delivered_at",
    }.issubset(delivery_columns)


def test_migrate_upgrades_v9_polling_and_delivery_schema(tmp_path) -> None:
    settings = Settings(data_dir=tmp_path / "hx-data")
    database_path = migrate(settings)
    with sqlite3.connect(database_path) as connection:
        connection.execute("DROP TABLE message_deliveries")
        connection.execute("ALTER TABLE groups DROP COLUMN polling_enabled")
        connection.execute("PRAGMA user_version = 9")

    migrate(settings)

    with sqlite3.connect(database_path) as connection:
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        group_columns = {
            row[1] for row in connection.execute("PRAGMA table_info(groups)").fetchall()
        }
        delivery_table = connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'message_deliveries'"
        ).fetchone()

    assert version == SCHEMA_STEPS[-1].version
    assert "polling_enabled" in group_columns
    assert delivery_table == ("message_deliveries",)
