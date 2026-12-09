from __future__ import annotations

import datetime as dt
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_CONTROL_CHAR_RE = re.compile(r"[\x00-\x1f\x7f]")

TaskName = Literal["schedule", "budget", "checklist"]
IssueTarget = Literal["schedule", "budget", "checklist", "assumptions"]
SeverityLevel = Literal["high", "medium", "low"]


def _sanitize_text(value: str) -> str:
    """Strip ASCII control characters and collapse runs of whitespace."""
    cleaned = _CONTROL_CHAR_RE.sub(" ", value)
    return re.sub(r"\s+", " ", cleaned).strip()


class PlanRequest(BaseModel):
    """Validated user input payload for POST /api/plan."""

    model_config = ConfigDict(extra="forbid")

    event_type: str = Field(..., min_length=2, max_length=60)
    date: dt.date
    budget: float = Field(..., gt=0, le=10_000_000, allow_inf_nan=False)
    guests: int = Field(..., ge=1, le=5000)
    notes: str | None = Field(default=None, max_length=300)

    @field_validator("event_type", mode="before")
    @classmethod
    def clean_event_type(cls, v: object) -> object:
        """Sanitize control characters from event_type prior to length checks."""
        if isinstance(v, str):
            return _sanitize_text(v)
        return v

    @field_validator("notes", mode="before")
    @classmethod
    def clean_notes(cls, v: object) -> object:
        """Sanitize control characters from optional notes, normalizing blanks to None."""
        if v is None:
            return None
        if isinstance(v, str):
            cleaned = _sanitize_text(v)
            return cleaned or None
        return v

    @field_validator("date")
    @classmethod
    def date_not_in_past(cls, v: dt.date) -> dt.date:
        """Reject event dates earlier than today."""
        if v < dt.date.today():
            raise ValueError("date must not be in the past")
        return v


class ScheduleItem(BaseModel):
    """Single chronological event-day schedule slot."""

    start: str
    end: str
    title: str = Field(..., min_length=1, max_length=150)
    owner: str = Field(..., min_length=1, max_length=100)
    notes: str = Field(default="", max_length=300)


class BudgetItem(BaseModel):
    """Single itemized budget category line."""

    category: str = Field(..., min_length=1, max_length=120)
    amount: float
    percent: float


class ChecklistItem(BaseModel):
    """Actionable preparation task with target due date and priority."""

    task: str = Field(..., min_length=1, max_length=250)
    due: str = Field(..., min_length=1, max_length=40)
    priority: Literal["high", "medium", "low"]


class ReviewLogItem(BaseModel):
    """Audit entry recording an issue flagged during review and its outcome."""

    round: int
    agent: str
    issue: str
    resolution: str


class Plan(BaseModel):
    """Complete verified event plan returned in the final SSE payload."""

    schedule: list[ScheduleItem]
    budget: list[BudgetItem]
    checklist: list[ChecklistItem]
    assumptions: list[str]
    review_log: list[ReviewLogItem]


class MastermindStep(BaseModel):
    """Single task assignment produced by Mastermind for Workhorse."""

    id: str
    task: TaskName
    instructions: str
    constraints: list[str] = Field(default_factory=list)


class MastermindOutput(BaseModel):
    """Structured task breakdown returned by Mastermind."""

    steps: list[MastermindStep]


class ValidatorIssue(BaseModel):
    """Actionable defect raised by deterministic validators or Devil's Advocate."""

    target: IssueTarget
    severity: SeverityLevel
    problem: str
    fix_hint: str


class DevilsAdvocateOutput(BaseModel):
    """Adversarial review verdict, issues, and operational assumptions."""

    verdict: Literal["approve", "revise"]
    issues: list[ValidatorIssue] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
