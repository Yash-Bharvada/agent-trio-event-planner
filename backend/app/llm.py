from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any, Protocol, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError

from backend.app.config import Settings

logger = logging.getLogger(__name__)
T = TypeVar("T", bound=BaseModel)


class LLMError(Exception):
    """Sanitized LLM failure that never exposes secrets or stack traces."""


def _strip_json_fences(raw: str) -> str:
    """Remove optional ```json markdown fences around raw LLM JSON output."""
    text = raw.strip()
    match = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, flags=re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return text


def _parse_and_validate(raw_text: str, schema: type[T] | None) -> dict[str, Any]:
    """Parse JSON object string and optionally validate against a Pydantic model."""
    cleaned = _strip_json_fences(raw_text)
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Expected top-level JSON object")
    if schema is not None:
        validated = schema.model_validate(data)
        return validated.model_dump()
    return data


class LLMClient(Protocol):
    """Protocol implemented by live Gemini and mock test LLM clients."""

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[T] | None = None,
    ) -> dict[str, Any]:
        """Generate and validate a JSON object response."""
        ...


class GeminiLLMClient:
    """Async Google GenAI JSON-mode client with timeout, backoff, and JSON-repair retry."""

    def __init__(self, settings: Settings) -> None:
        if not settings.gemini_api_key:
            raise LLMError("GEMINI_API_KEY is not configured.")
        self._client = genai.Client(api_key=settings.gemini_api_key)
        self._model = settings.gemini_model
        self._timeout = settings.llm_timeout_seconds
        self._max_retries = settings.max_llm_retries

    async def _call_model(self, system_prompt: str, user_prompt: str) -> str:
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            temperature=0.3,
        )
        response = await asyncio.wait_for(
            self._client.aio.models.generate_content(
                model=self._model,
                contents=user_prompt,
                config=config,
            ),
            timeout=self._timeout,
        )
        text = getattr(response, "text", None)
        if not text:
            raise LLMError("Empty response from LLM.")
        return text

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[T] | None = None,
    ) -> dict[str, Any]:
        """Call Gemini in JSON mode with one JSON-repair attempt and exponential backoff."""
        last_err: Exception | None = None

        for attempt in range(self._max_retries + 1):
            try:
                last_raw = await self._call_model(system_prompt, user_prompt)
                try:
                    return _parse_and_validate(last_raw, schema)
                except (json.JSONDecodeError, ValidationError, ValueError) as parse_err:
                    repair_prompt = (
                        "The previous output was invalid JSON or did not match the required schema.\n"
                        f"Error: {str(parse_err)[:300]}\n"
                        f"Broken output:\n{last_raw[:3000]}\n\n"
                        "Return ONLY valid corrected JSON matching the schema."
                    )
                    repaired = await self._call_model(system_prompt, repair_prompt)
                    return _parse_and_validate(repaired, schema)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                last_err = exc
                err_str = str(exc)
                is_rate_limit = "429" in err_str or "RESOURCE_EXHAUSTED" in err_str
                logger.warning(
                    "LLM call attempt %d failed (%s, rate_limit=%s)",
                    attempt + 1,
                    type(exc).__name__,
                    is_rate_limit,
                )
                if attempt < self._max_retries:
                    base = 2.0 if is_rate_limit else 0.5
                    await asyncio.sleep(base * (2**attempt))

        raise LLMError(f"LLM generation failed after retries ({type(last_err).__name__}).")


class MockLLMClient:
    """Deterministic mock client used strictly for automated tests (MOCK_LLM=1)."""

    def __init__(self, trigger_revision_once: bool = False) -> None:
        self._trigger_revision_once = trigger_revision_once
        self._da_calls = 0

    async def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        schema: type[T] | None = None,
    ) -> dict[str, Any]:
        """Return deterministic schema-valid JSON responses for each agent prompt."""
        if "You are **Mastermind**" in system_prompt:
            if "failing_tasks" in user_prompt and "budget" in user_prompt:
                return {
                    "steps": [
                        {
                            "id": "rev_budget",
                            "task": "budget",
                            "instructions": "Fix budget issues",
                            "constraints": ["Sum must equal total"],
                        }
                    ]
                }
            return {
                "steps": [
                    {
                        "id": "step_1",
                        "task": "schedule",
                        "instructions": "Build event schedule",
                        "constraints": ["HH:MM", "start < end"],
                    },
                    {
                        "id": "step_2",
                        "task": "budget",
                        "instructions": "Build event budget",
                        "constraints": ["Sum equals total"],
                    },
                    {
                        "id": "step_3",
                        "task": "checklist",
                        "instructions": "Build prep checklist",
                        "constraints": ["Non-empty"],
                    },
                ]
            }

        if "You are **Workhorse**" in system_prompt:
            if '"task": "schedule"' in user_prompt or "Assigned task: schedule" in user_prompt:
                return {
                    "schedule": [
                        {
                            "start": "09:00",
                            "end": "10:00",
                            "title": "Registration & Welcome",
                            "owner": "Ops Lead",
                            "notes": "Check-in desk",
                        },
                        {
                            "start": "10:00",
                            "end": "12:00",
                            "title": "Main Session",
                            "owner": "Program Lead",
                            "notes": "Keynote and activities",
                        },
                    ]
                }
            if '"task": "budget"' in user_prompt or "Assigned task: budget" in user_prompt:
                m = re.search(r'"budget":\s*([0-9]+(?:\.[0-9]+)?)', user_prompt)
                total = float(m.group(1)) if m else 10000.0
                v = round(total * 0.5, 2)
                c = round(total * 0.3, 2)
                o = round(total - v - c, 2)
                return {
                    "budget": [
                        {"category": "Venue", "amount": v, "percent": 50.0},
                        {"category": "Catering", "amount": c, "percent": 30.0},
                        {"category": "Operations & Contingency", "amount": o, "percent": 20.0},
                    ]
                }
            return {
                "checklist": [
                    {"task": "Book venue and confirm permits", "due": "2026-12-01", "priority": "high"},
                    {"task": "Confirm catering headcount", "due": "2026-12-10", "priority": "medium"},
                ]
            }

        self._da_calls += 1
        if self._trigger_revision_once and self._da_calls == 1:
            return {
                "verdict": "revise",
                "issues": [
                    {
                        "target": "budget",
                        "severity": "medium",
                        "problem": "Contingency line item needs clearer allocation.",
                        "fix_hint": "Separate AV/Logistics from Contingency.",
                    }
                ],
                "assumptions": ["Initial draft requires minor budget refinement."],
            }
        return {
            "verdict": "approve",
            "issues": [],
            "assumptions": ["Standard venue & vendor availability assumed."],
        }


def create_llm_client(settings: Settings) -> LLMClient:
    """Instantiate the configured LLM client (MockLLMClient when MOCK_LLM=1)."""
    if settings.mock_llm:
        return MockLLMClient()
    return GeminiLLMClient(settings)
