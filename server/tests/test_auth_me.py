from fastapi.testclient import TestClient
from hx_email.app import create_app
from hx_email.config import Settings
from hx_email.database import migrate


def test_auth_me_returns_the_token_owner_not_an_admin_guess(tmp_path: object) -> None:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))
    admin_token: str = client.post(
        "/api/v1/auth/login", json={"username": "admin", "password": "admin"}
    ).json()["access_token"]
    client.put(
        "/api/v1/admin/settings/registration",
        json={"enabled": True},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    name = "alice"
    alice: dict[str, object] = client.post(
        "/api/v1/auth/register", json={"username": name, "password": f"{name}-pass"}
    ).json()

    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {alice['access_token']}"})

    assert me.status_code == 200
    assert me.json() == {"id": alice["user"]["id"], "username": "alice", "is_admin": False}  # type: ignore[index]


def test_auth_me_rejects_missing_token(tmp_path: object) -> None:
    settings: Settings = Settings(data_dir=tmp_path, admin_username="admin", admin_password="admin")
    migrate(settings)
    client: TestClient = TestClient(create_app(settings))

    assert client.get("/api/v1/auth/me").status_code == 401
