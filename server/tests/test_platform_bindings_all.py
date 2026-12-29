from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate

API = "/api/v1"


def login(client: TestClient, username: str, password: str) -> dict[str, str]:
    token: str = client.post(
        f"{API}/auth/login", json={"username": username, "password": password}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def bind(client: TestClient, headers: dict[str, str], address: str, platform: str) -> int:
    email = client.post(f"{API}/usable-emails", json={"address": address}, headers=headers).json()
    target = client.post(f"{API}/platforms", json={"name": platform}, headers=headers).json()
    client.post(
        f"{API}/usable-emails/{email['id']}/platform-bindings",
        json={"platform_id": target["id"], "status": "active", "notes": ""},
        headers=headers,
    )
    return int(email["id"])


def test_all_bindings_come_back_in_one_call_scoped_to_the_caller(tmp_path: object) -> None:
    settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client = TestClient(create_app(settings))
    admin = login(client, "admin", "admin")
    client.put(f"{API}/admin/settings/registration", json={"enabled": True}, headers=admin)
    name = "bob"
    client.post(f"{API}/auth/register", json={"username": name, "password": f"{name}-pass"})
    bob = login(client, name, f"{name}-pass")
    one = bind(client, admin, "one@example.com", "GitHub")
    two = bind(client, admin, "two@example.com", "Stripe")
    bind(client, bob, "bob@example.com", "GitHub")

    response = client.get(f"{API}/platform-bindings", headers=admin)

    assert response.status_code == 200
    rows = response.json()["platform_bindings"]
    assert [(row["usable_email_id"], row["platform"]["name"]) for row in rows] == [
        (one, "GitHub"),
        (two, "Stripe"),
    ]
    assert client.get(f"{API}/platform-bindings").status_code == 401
