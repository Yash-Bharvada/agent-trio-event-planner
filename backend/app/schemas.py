from __future__ import annotations

import datetime as dt
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x1f\x7f]")


def _sanitize_text(value: str) -> str:
    cleaned = _CONTROL_CHAR_RE.sub(" ", value)
    return re.sub(r"\s+", " ", cleaned).strip()


class PlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_type: str = Field(..., min_length=2, max_length=60)
    date: dt.date
    budget: float = Field(..., gt=0, le=10_000_000)
    guests: int = Field(..., ge=1, le=5000)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("event_type", mode="before")
    @classmethod
    def clean_event_type(cls, v: object) -> object:
        if isinstance(v, str):
            return _sanitize_text(v)
        return v

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, v: object) -> object:
        if v is None:
            return None
        if isinstance(v, str):
            cleaned = _sanitize_text(v)
            return cleaned or None
        return v

    @field_validator("date")
    @classmethod
    def date_not_in_past(cls, v: dt.date) -> dt.date:
        if v < dt.date.today():
            raise ValueError("date must not be in the past")
        return v


class ScheduleItem(BaseModel):
    start: str
    end: str
    title: str
    owner: str
    notes: str = ""


class BudgetItem(BaseModel):
    category: str
    amount: float
    percent: float


class ChecklistItem(BaseModel):
    task: str
    due: str
    priority: Literal["high", "medium", "low"]


class ReviewLogItem(BaseModel):
    round: int
    agent: str
    issue: str
    resolution: str


class Plan(BaseModel):
    schedule: list[ScheduleItem]
    budget: list[BudgetItem]
    checklist: list[ChecklistItem]
    assumptions: list[str]
    review_log: list[ReviewLogItem]


class MastermindStep(BaseModel):
    id: str
    task: Literal["schedule", "budget", "checklist"]
    instructions: str
    constraints: list[str] = Field(default_factory=list)


class MastermindOutput(BaseModel):
    steps: list[MastermindStep]


class ValidatorIssue(BaseModel):
    target: Literal["schedule", "budget", "checklist", "assumptions"]
    severity: Literal["high", "medium", "low"]
    problem: str
    fix_hint: str


class DevilsAdvocateOutput(BaseModel):
    verdict: Literal["approve", "revise"]
    issues: list[ValidatorIssue] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
