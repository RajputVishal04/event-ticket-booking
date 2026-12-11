from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.models import User
from app.security import create_access_token


@pytest.fixture
def client_and_db(tmp_path):
    db_file = tmp_path / "test_auth.db"
    engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client, TestingSessionLocal

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


def test_register_user_creates_hashed_password_and_role(client_and_db):
    client, SessionLocal = client_and_db

    response = client.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "password": "mysecretpassword",
            "role": "user",
        },
    )

    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "alice@example.com"
    assert data["role"] == "user"
    assert "id" in data
    assert "password" not in data
    assert "hashed_password" not in data

    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "alice@example.com").first()
        assert user is not None
        assert user.hashed_password != "mysecretpassword"
        assert user.role == "user"


def test_register_admin_user(client_and_db):
    client, _ = client_and_db

    response = client.post(
        "/api/auth/register",
        json={
            "email": "admin@example.com",
            "password": "adminpassword123",
            "role": "admin",
        },
    )

    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "admin@example.com"
    assert data["role"] == "admin"


def test_register_duplicate_email_returns_400(client_and_db):
    client, _ = client_and_db
    payload = {
        "email": "dup@example.com",
        "password": "password123",
        "role": "user",
    }

    first = client.post("/api/auth/register", json=payload)
    assert first.status_code == 201

    second = client.post("/api/auth/register", json=payload)
    assert second.status_code == 400


def test_login_valid_credentials_returns_jwt(client_and_db):
    client, _ = client_and_db
    client.post(
        "/api/auth/register",
        json={
            "email": "bob@example.com",
            "password": "bobpassword",
            "role": "user",
        },
    )

    response = client.post(
        "/api/auth/login",
        json={
            "email": "bob@example.com",
            "password": "bobpassword",
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert len(data["access_token"].split(".")) == 3


def test_login_invalid_credentials_returns_401(client_and_db):
    client, _ = client_and_db
    client.post(
        "/api/auth/register",
        json={
            "email": "carol@example.com",
            "password": "correctpassword",
            "role": "user",
        },
    )

    wrong_password = client.post(
        "/api/auth/login",
        json={
            "email": "carol@example.com",
            "password": "wrongpassword",
        },
    )
    assert wrong_password.status_code == 401

    unknown_user = client.post(
        "/api/auth/login",
        json={
            "email": "nobody@example.com",
            "password": "correctpassword",
        },
    )
    assert unknown_user.status_code == 401


def test_protected_endpoint_rejects_missing_malformed_expired_and_orphaned_tokens(client_and_db):
    client, _ = client_and_db

    # Missing token
    assert client.get("/api/bookings/me").status_code == 401

    # Malformed token
    assert (
        client.get(
            "/api/bookings/me",
            headers={"Authorization": "Bearer not.a.valid.jwt"},
        ).status_code
        == 401
    )

    # Expired token
    expired_token = create_access_token(
        data={"sub": "1", "email": "ghost@example.com", "role": "user"},
        expires_delta=timedelta(minutes=-5),
    )
    assert (
        client.get(
            "/api/bookings/me",
            headers={"Authorization": f"Bearer {expired_token}"},
        ).status_code
        == 401
    )

    # Valid signature for non-existent user ID
    orphan_token = create_access_token(
        data={"sub": "999999", "email": "missing@example.com", "role": "user"}
    )
    assert (
        client.get(
            "/api/bookings/me",
            headers={"Authorization": f"Bearer {orphan_token}"},
        ).status_code
        == 401
    )


def test_register_rejects_invalid_role(client_and_db):
    client, _ = client_and_db
    resp = client.post(
        "/api/auth/register",
        json={
            "email": "super@example.com",
            "password": "password123",
            "role": "superadmin",
        },
    )
    assert resp.status_code == 422
