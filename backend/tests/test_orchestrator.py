from __future__ import annotations

import datetime as dt
from typing import Any

import pytest

from backend.app.config import load_prompts
from backend.app.llm import MockLLMClient
from backend.app.orchestrator import PlanLRUCache, run_planning_pipeline
from backend.app.schemas import PlanRequest


def _sample_request(budget: float = 50000.0, guests: int = 200) -> PlanRequest:
    return PlanRequest(
        event_type="College Fest",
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
async def test_orchestrator_triggers_revision_and_resolves() -> None:
    prompts = load_prompts()
    llm = MockLLMClient(trigger_revision_once=True)
    events = [e async for e in run_planning_pipeline(_sample_request(), llm, prompts)]

    final = [e for e in events if e["type"] == "final"][0]
    assert final["status"] == "approved"
    assert final["rounds"] == 2
    assert len(final["plan"]["review_log"]) >= 1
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
async def test_orchestrator_lru_cache_hit() -> None:
    prompts = load_prompts()
    llm = MockLLMClient()
    cache = PlanLRUCache(max_size=8)
    req = _sample_request()

    first_events = [e async for e in run_planning_pipeline(req, llm, prompts, cache=cache)]
    second_events = [e async for e in run_planning_pipeline(req, llm, prompts, cache=cache)]

    assert any("Cache hit" in e.get("message", "") for e in second_events if e["type"] == "agent")
    assert first_events[-1]["plan"] == second_events[-1]["plan"]
