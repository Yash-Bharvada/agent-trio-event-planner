from __future__ import annotations

import datetime as dt
import json

from fastapi.testclient import TestClient

from backend.app.config import Settings
from backend.app.llm import MockLLMClient
from backend.app.main import create_app, get_llm_client


def _make_client() -> TestClient:
    settings = Settings(
        gemini_api_key="test-key",
        gemini_model="gemini-2.5-flash",
        allowed_origins=["*"],
        mock_llm=True,
        port=8080,
    )
    app = create_app(settings=settings)
    app.dependency_overrides[get_llm_client] = lambda: MockLLMClient()
    return TestClient(app)


def test_health_and_security_headers() -> None:
    client = _make_client()
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert "Content-Security-Policy" in resp.headers
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_plan_rejects_bad_input_422() -> None:
    client = _make_client()
    future = (dt.date.today() + dt.timedelta(days=10)).isoformat()
    past = (dt.date.today() - dt.timedelta(days=2)).isoformat()

    # Past date
    r1 = client.post("/api/plan", json={"event_type": "Meetup", "date": past, "budget": 1000, "guests": 10})
    assert r1.status_code == 422

    # Unknown extra field
    r2 = client.post(
        "/api/plan",
        json={"event_type": "Meetup", "date": future, "budget": 1000, "guests": 10, "extra_field": "bad"},
    )
    assert r2.status_code == 422

    # Negative budget
    r3 = client.post("/api/plan", json={"event_type": "Meetup", "date": future, "budget": -50, "guests": 10})
    assert r3.status_code == 422


def test_plan_sse_emits_agent_and_final_events() -> None:
    client = _make_client()
    future = (dt.date.today() + dt.timedelta(days=15)).isoformat()
    payload = {
        "event_type": "College Fest",
        "date": future,
        "budget": 50000,
        "guests": 200,
        "notes": "Outdoor stage",
    }

    with client.stream("POST", "/api/plan", json=payload) as resp:
        assert resp.status_code == 200
        assert "text/event-stream" in resp.headers.get("content-type", "")
        events = []
        for line in resp.iter_lines():
            if line.startswith("data: "):
                events.append(json.loads(line[len("data: "):]))

    agent_events = [e for e in events if e["type"] == "agent"]
    final_events = [e for e in events if e["type"] == "final"]
    assert len(agent_events) >= 4
    assert len(final_events) == 1
    assert final_events[0]["status"] == "approved"
    assert "schedule" in final_events[0]["plan"]
    assert "budget" in final_events[0]["plan"]
    assert "checklist" in final_events[0]["plan"]


def test_static_spa_serving_and_fallback() -> None:
    client = _make_client()
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert "text/html" in root_resp.headers.get("content-type", "")
    assert "Agent Trio" in root_resp.text

    spa_resp = client.get("/planner/overview")
    assert spa_resp.status_code == 200
    assert "text/html" in spa_resp.headers.get("content-type", "")
