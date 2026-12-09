from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parents[2]
PROMPTS_DIR = BASE_DIR / "prompts"


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    gemini_model: str
    allowed_origins: list[str]
    mock_llm: bool
    port: int
    llm_timeout_seconds: float = 30.0
    max_llm_retries: int = 3
    cache_max_size: int = 64


def get_settings() -> Settings:
    raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
    origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
    if not origins:
        origins = ["*"]
    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        allowed_origins=origins,
        mock_llm=os.getenv("MOCK_LLM", "0").strip().lower() in {"1", "true", "yes"},
        port=int(os.getenv("PORT", "8080")),
    )


@lru_cache(maxsize=1)
def load_prompts() -> dict[str, str]:
    """Load agent system prompts from prompts/*.md at startup."""
    names = ("mastermind", "workhorse", "devils_advocate")
    prompts: dict[str, str] = {}
    for name in names:
        path = PROMPTS_DIR / f"{name}.md"
        if not path.is_file():
            raise FileNotFoundError(f"Required prompt file missing: {path}")
        prompts[name] = path.read_text(encoding="utf-8").strip()
    return prompts
