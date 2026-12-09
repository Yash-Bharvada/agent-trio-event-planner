from __future__ import annotations

import datetime as dt
import json

from fastapi.testclient import TestClient

from backend.app.config import Settings, _parse_port
from backend.app.llm import LLMError, MockLLMClient
from backend.app.main import create_app, get_llm_client
from backend.app.schemas import PlanRequest


def _make_client(llm_override: object | None = None) -> TestClient:
    settings = Settings(
        gemini_api_key="test-key",
        gemini_model="gemini-2.5-flash",
        allowed_origins=["http://localhost:5173"],
        mock_llm=True,
        port=8080,
    )
    app = create_app(settings=settings)
    app.dependency_overrides[get_llm_client] = lambda: (llm_override or MockLLMClient())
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


def test_cors_allows_configured_origin() -> None:
    client = _make_client()
    resp = client.options(
        "/api/plan",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_plan_rejects_bad_input_422_and_sanitizes_control_chars() -> None:
    client = _make_client()
    future = (dt.date.today() + dt.timedelta(days=10)).isoformat()
    past = (dt.date.today() - dt.timedelta(days=2)).isoformat()

    assert client.post("/api/plan", json={"event_type": "Meetup", "date": past, "budget": 1000, "guests": 10}).status_code == 422
    assert (
        client.post(
            "/api/plan",
            json={"event_type": "Meetup", "date": future, "budget": 1000, "guests": 10, "extra_field": "bad"},
        ).status_code
        == 422
    )
    assert client.post("/api/plan", json={"event_type": "Meetup", "date": future, "budget": -50, "guests": 10}).status_code == 422
    assert client.post("/api/plan", json={"event_type": "A", "date": future, "budget": 1000, "guests": 10}).status_code == 422
    assert client.post("/api/plan", json={"event_type": "Meetup", "date": future, "budget": 1000, "guests": 5001}).status_code == 422
    assert (
        client.post(
            "/api/plan",
            json={"event_type": "Meetup", "date": future, "budget": 1000, "guests": 10, "notes": "x" * 301},
        ).status_code
        == 422
    )

    sanitized = PlanRequest(
        event_type="Tech\x00  Meetup\n",
        date=dt.date.fromisoformat(future),
        budget=1000,
        guests=10,
        notes="\x07  \t  ",
    )
    assert sanitized.event_type == "Tech Meetup"
    assert sanitized.notes is None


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
        events = [json.loads(line[len("data: "):]) for line in resp.iter_lines() if line.startswith("data: ")]

    agent_events = [e for e in events if e["type"] == "agent"]
    final_events = [e for e in events if e["type"] == "final"]
    assert len(agent_events) >= 4
    assert len(final_events) == 1
    assert final_events[0]["status"] == "approved"
    assert "schedule" in final_events[0]["plan"]
    assert "budget" in final_events[0]["plan"]
    assert "checklist" in final_events[0]["plan"]


def test_plan_sse_emits_error_event_on_llm_failure() -> None:
    class _BrokenLLM:
        async def generate_json(self, system_prompt: str, user_prompt: str, schema: object = None) -> dict[str, object]:
            raise LLMError("Upstream rate limit")

    client = _make_client(llm_override=_BrokenLLM())
    future = (dt.date.today() + dt.timedelta(days=15)).isoformat()
    with client.stream(
        "POST",
        "/api/plan",
        json={"event_type": "Workshop", "date": future, "budget": 5000, "guests": 20},
    ) as resp:
        assert resp.status_code == 200
        events = [json.loads(line[len("data: "):]) for line in resp.iter_lines() if line.startswith("data: ")]

    assert events[-1] == {"type": "error", "message": "Upstream rate limit"}


def test_rate_limit_enforced_after_ten_requests() -> None:
    client = _make_client()
    future = (dt.date.today() + dt.timedelta(days=15)).isoformat()
    payload = {"event_type": "Meetup", "date": future, "budget": 5000, "guests": 20}

    for _ in range(10):
        r = client.post("/api/plan", json=payload)
        assert r.status_code == 200

    limited = client.post("/api/plan", json=payload)
    assert limited.status_code == 429


def test_static_spa_serving_and_unknown_api_404() -> None:
    client = _make_client()
    root_resp = client.get("/")
    assert root_resp.status_code == 200
    assert "text/html" in root_resp.headers.get("content-type", "")
    assert "Agent Trio" in root_resp.text

    spa_resp = client.get("/planner/overview")
    assert spa_resp.status_code == 200
    assert "text/html" in spa_resp.headers.get("content-type", "")

    api_404 = client.get("/api/does-not-exist")
    assert api_404.status_code == 404
    assert api_404.json() == {"detail": "Not Found"}


def test_parse_port_validation() -> None:
    assert _parse_port("8080") == 8080
    for bad in ("abc", "0", "70000"):
        try:
            _parse_port(bad)
            raise AssertionError(f"Expected ValueError for {bad}")
        except ValueError:
            pass
