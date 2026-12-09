from __future__ import annotations

import datetime as dt
from typing import Any

import pytest

from backend.app.config import load_prompts
from backend.app.llm import LLMError, MockLLMClient
from backend.app.orchestrator import PlanLRUCache, run_planning_pipeline
from backend.app.schemas import Plan, PlanRequest


def _sample_request(budget: float = 50000.0, guests: int = 200, event_type: str = "College Fest") -> PlanRequest:
    return PlanRequest(
        event_type=event_type,
        date=dt.date.today() + dt.timedelta(days=30),
        budget=budget,
        guests=guests,
        notes="Include stage and refreshments",
    )


class _AlwaysReviseLLM(MockLLMClient):
    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: Any = None,
    ) -> dict[str, Any]:
        if "You are **Devil's Advocate**" in system_prompt:
            return {
                "verdict": "revise",
                "issues": [
                    {
                        "target": "budget",
                        "severity": "high",
                        "problem": "Budget remains tight for 500 guests.",
                        "fix_hint": "Add explicit scope trade-offs.",
                    }
                ],
                "assumptions": ["Minimal catering only."],
            }
        return await super().generate_json(system_prompt, user_prompt, schema=schema)


class _TrackingRevisionLLM(MockLLMClient):
    def __init__(self) -> None:
        super().__init__(trigger_revision_once=True)
        self.workhorse_round2_tasks: list[str] = []
        self._round = 1

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: Any = None,
    ) -> dict[str, Any]:
        if "You are **Mastermind**" in system_prompt and "failing_tasks" in user_prompt:
            self._round = 2
        if "You are **Workhorse**" in system_prompt and self._round == 2:
            for task in ("schedule", "budget", "checklist"):
                if f"Assigned task: {task}" in user_prompt:
                    self.workhorse_round2_tasks.append(task)
        return await super().generate_json(system_prompt, user_prompt, schema=schema)


class _FailingLLM:
    def __init__(self, exc: Exception) -> None:
        self._exc = exc

    async def generate_json(self, system_prompt: str, user_prompt: str, schema: Any = None) -> dict[str, Any]:
        raise self._exc


@pytest.mark.asyncio
async def test_orchestrator_approves_in_one_round() -> None:
    prompts = load_prompts()
    llm = MockLLMClient(trigger_revision_once=False)
    events = [e async for e in run_planning_pipeline(_sample_request(), llm, prompts)]

    final_events = [e for e in events if e["type"] == "final"]
    assert len(final_events) == 1
    final = final_events[0]
    assert final["status"] == "approved"
    assert final["rounds"] == 1
    assert len(final["plan"]["schedule"]) > 0
    assert len(final["plan"]["budget"]) > 0
    assert len(final["plan"]["checklist"]) > 0


@pytest.mark.asyncio
async def test_orchestrator_triggers_revision_only_for_failing_tasks() -> None:
    prompts = load_prompts()
    llm = _TrackingRevisionLLM()
    events = [e async for e in run_planning_pipeline(_sample_request(), llm, prompts)]

    final = [e for e in events if e["type"] == "final"][0]
    assert final["status"] == "approved"
    assert final["rounds"] == 2
    assert llm.workhorse_round2_tasks == ["budget"]
    assert any("Resolved in round 2" in r["resolution"] for r in final["plan"]["review_log"])


@pytest.mark.asyncio
async def test_orchestrator_stops_at_two_rounds_with_warnings() -> None:
    prompts = load_prompts()
    llm = _AlwaysReviseLLM()
    events = [e async for e in run_planning_pipeline(_sample_request(budget=5000.0, guests=500), llm, prompts)]

    final = [e for e in events if e["type"] == "final"][0]
    assert final["status"] == "approved_with_warnings"
    assert final["rounds"] == 2
    assert any(a.startswith("Warning (") for a in final["plan"]["assumptions"])


@pytest.mark.asyncio
async def test_orchestrator_emits_sanitized_errors() -> None:
    prompts = load_prompts()

    llm_err_events = [
        e async for e in run_planning_pipeline(_sample_request(), _FailingLLM(LLMError("LLM timeout")), prompts)
    ]
    assert llm_err_events[-1] == {"type": "error", "message": "LLM timeout"}

    unexpected_events = [
        e async for e in run_planning_pipeline(_sample_request(), _FailingLLM(RuntimeError("secret_key_123")), prompts)
    ]
    assert unexpected_events[-1]["type"] == "error"
    assert "secret_key_123" not in unexpected_events[-1]["message"]


@pytest.mark.asyncio
async def test_orchestrator_lru_cache_hit_and_eviction() -> None:
    prompts = load_prompts()
    llm = MockLLMClient()
    cache = PlanLRUCache(max_size=1)
    req1 = _sample_request(event_type="College Fest")
    req1_same = _sample_request(event_type="  college   fest ")
    req2 = _sample_request(event_type="Tech Summit")

    first_events = [e async for e in run_planning_pipeline(req1, llm, prompts, cache=cache)]
    second_events = [e async for e in run_planning_pipeline(req1_same, llm, prompts, cache=cache)]

    assert any("Cache hit" in e.get("message", "") for e in second_events if e["type"] == "agent")
    assert first_events[-1]["plan"] == second_events[-1]["plan"]

    dummy_plan = Plan.model_validate(first_events[-1]["plan"])
    cache.set(req2, (dummy_plan, "approved", 1))
    assert cache.get(req1) is None
    assert cache.get(req2) is not None
