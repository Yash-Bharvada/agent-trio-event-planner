from __future__ import annotations

import asyncio
from types import SimpleNamespace
from typing import Any

import pytest
from pydantic import BaseModel

from backend.app.config import Settings
from backend.app.llm import GeminiLLMClient, LLMError, _parse_and_validate, _strip_json_fences


class _SampleSchema(BaseModel):
    ok: bool


def test_strip_json_fences_and_parse_and_validate() -> None:
    raw = '```json\n{"ok": true}\n```'
    assert _strip_json_fences(raw) == '{"ok": true}'
    assert _parse_and_validate(raw, _SampleSchema) == {"ok": True}

    with pytest.raises(ValueError, match="top-level JSON object"):
        _parse_and_validate("[1, 2, 3]", None)


def test_gemini_client_requires_api_key() -> None:
    settings = Settings(
        gemini_api_key="",
        gemini_model="gemini-2.5-flash",
        allowed_origins=["*"],
        mock_llm=False,
        port=8080,
    )
    with pytest.raises(LLMError, match="GEMINI_API_KEY"):
        GeminiLLMClient(settings)


@pytest.mark.asyncio
async def test_gemini_client_json_repair_retry_succeeds() -> None:
    settings = Settings(
        gemini_api_key="dummy-key",
        gemini_model="gemini-2.5-flash",
        allowed_origins=["*"],
        mock_llm=False,
        port=8080,
        llm_timeout_seconds=5.0,
        max_llm_retries=1,
    )
    client = GeminiLLMClient(settings)
    responses = iter(["{not valid json", '{"ok": true}'])

    async def fake_generate_content(**_: Any) -> Any:
        return SimpleNamespace(text=next(responses))

    client._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=fake_generate_content)))  # type: ignore[assignment]
    result = await client.generate_json("sys", "usr", schema=_SampleSchema)
    assert result == {"ok": True}


@pytest.mark.asyncio
async def test_gemini_client_timeout_raises_sanitized_llm_error(monkeypatch: pytest.MonkeyPatch) -> None:
    settings = Settings(
        gemini_api_key="super-secret-key",
        gemini_model="gemini-2.5-flash",
        allowed_origins=["*"],
        mock_llm=False,
        port=8080,
        llm_timeout_seconds=0.01,
        max_llm_retries=1,
    )
    client = GeminiLLMClient(settings)

    async def slow_sleep(_: float) -> None:
        return None

    async def stalled_call(**_: Any) -> Any:
        await asyncio.Event().wait()
        return SimpleNamespace(text='{"ok": true}')

    monkeypatch.setattr(asyncio, "sleep", slow_sleep)
    client._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=stalled_call)))  # type: ignore[assignment]

    with pytest.raises(LLMError) as exc_info:
        await client.generate_json("sys", "usr", schema=_SampleSchema)
    assert "super-secret-key" not in str(exc_info.value)
