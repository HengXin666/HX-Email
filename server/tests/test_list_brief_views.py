from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate


def make_client(tmp_path: object) -> tuple[TestClient, dict[str, str]]:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))
    token: str = client.post(
        "/api/v1/auth/login", json={"username": "admin", "password": "admin"}
    ).json()["access_token"]
    return client, {"Authorization": f"Bearer {token}"}


def add_accounts(client: TestClient, headers: dict[str, str], count: int) -> None:
    for index in range(count):
        response = client.post(
            "/api/v1/email-accounts",
            json={
                "provider": "imap",
                "primary_address": f"user{index}@example.com",
                "display_name": f"User {index}",
                "imap_host": "8.8.8.8",
                "imap_port": 993,
                "username": f"user{index}@example.com",
                "imap_password": f"secret{index}",
                "alias_addresses": [f"alias{index}@example.com"],
            },
            headers=headers,
        )
        assert response.status_code == 201, response.text


def test_brief_account_list_drops_credentials_and_keeps_alias_addresses(tmp_path: object) -> None:
    client, headers = make_client(tmp_path)
    add_accounts(client, headers, 2)

    body: dict[str, object] = client.get(
        "/api/v1/email-accounts?view=brief&page_size=1000", headers=headers
    ).json()

    accounts: list[dict[str, object]] = body["accounts"]  # type: ignore[assignment]
    assert len(accounts) == 2
    first: dict[str, object] = accounts[0]
    for secret_or_bulky in ("imap_password", "client_id", "refresh_token", "username", "imap_host"):
        assert secret_or_bulky not in first
    assert "primary_usable_email" not in first
    assert first["has_imap_password"] is True
    aliases: list[dict[str, object]] = first["usable_emails"]  # type: ignore[assignment]
    assert {item["kind"] for item in aliases} == {"primary", "alias"}
    assert set(aliases[0]) == {"id", "address", "label", "kind", "status"}
    assert body["pagination"] == {"page": 1, "page_size": 1000, "total_count": 2, "total_pages": 1}


def test_full_account_list_keeps_its_200_page_cap(tmp_path: object) -> None:
    client, headers = make_client(tmp_path)
    add_accounts(client, headers, 1)

    full: dict[str, object] = client.get(
        "/api/v1/email-accounts?page_size=1000", headers=headers
    ).json()

    assert full["pagination"]["page_size"] == 200  # type: ignore[index]
    assert "primary_usable_email" in full["accounts"][0]  # type: ignore[index]


def test_usable_emails_pages_with_limit_offset_and_reports_total(tmp_path: object) -> None:
    client, headers = make_client(tmp_path)
    add_accounts(client, headers, 3)

    whole: dict[str, object] = client.get("/api/v1/usable-emails", headers=headers).json()
    page: dict[str, object] = client.get(
        "/api/v1/usable-emails?limit=2&offset=2", headers=headers
    ).json()

    assert whole["total"] == 6
    assert whole["truncated"] is False
    assert len(whole["usable_emails"]) == 6  # type: ignore[arg-type]
    assert page["total"] == 6
    assert (
        [item["id"] for item in page["usable_emails"]]
        == [  # type: ignore[union-attr]
            item["id"]
            for item in whole["usable_emails"][2:4]  # type: ignore[index]
        ]
    )
    assert all(item["email_account_id"] for item in page["usable_emails"])  # type: ignore[union-attr]


def test_usable_emails_rejects_limits_outside_bounds(tmp_path: object) -> None:
    client, headers = make_client(tmp_path)

    assert client.get("/api/v1/usable-emails?limit=0", headers=headers).status_code == 422
    assert client.get("/api/v1/usable-emails?limit=1001", headers=headers).status_code == 422
    assert client.get("/api/v1/usable-emails?offset=-1", headers=headers).status_code == 422
