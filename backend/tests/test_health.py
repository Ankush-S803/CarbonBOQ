from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.main import app


def test_health(engine: Engine) -> None:
    with TestClient(app) as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
