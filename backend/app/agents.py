from __future__ import annotations

import json
from collections.abc import Sequence
from typing import Any

from pydantic import BaseModel

from backend.app.llm import LLMClient
from backend.app.schemas import (
    BudgetItem,
    ChecklistItem,
    DevilsAdvocateOutput,
    MastermindOutput,
    MastermindStep,
    PlanRequest,
    ScheduleItem,
    TaskName,
    ValidatorIssue,
)

_REQUIRED_TASKS: tuple[TaskName, ...] = ("schedule", "budget", "checklist")


class _ScheduleSection(BaseModel):
    schedule: list[ScheduleItem]


class _BudgetSection(BaseModel):
    budget: list[BudgetItem]


class _ChecklistSection(BaseModel):
    checklist: list[ChecklistItem]


def _wrap_user_data(request: PlanRequest) -> str:
    """Wrap untrusted user form fields in <user_data> delimiters for prompt-injection defense."""
    payload = {
        "event_type": request.event_type,
        "date": request.date.isoformat(),
        "budget": request.budget,
        "guests": request.guests,
        "notes": request.notes or "",
    }
    return f"<user_data>\n{json.dumps(payload, ensure_ascii=False)}\n</user_data>"


async def run_mastermind(
    llm: LLMClient,
    system_prompt: str,
    request: PlanRequest,
    failing_tasks: Sequence[TaskName] | None = None,
    issues: list[ValidatorIssue] | None = None,
) -> list[MastermindStep]:
    """Run Mastermind to decompose the event or re-assign only failing tasks."""
    user_data = _wrap_user_data(request)
    if failing_tasks:
        issues_json = json.dumps([i.model_dump() for i in (issues or [])], ensure_ascii=False)
        user_prompt = (
            f"Revision round. Re-assign ONLY these failing_tasks: {json.dumps(list(failing_tasks))}.\n"
            f"Issues to fix:\n{issues_json}\n\n"
            f"Event data:\n{user_data}"
        )
    else:
        user_prompt = (
            "Initial planning round. Break down the event into schedule, budget, and checklist.\n\n"
            f"Event data:\n{user_data}"
        )

    raw = await llm.generate_json(system_prompt, user_prompt, schema=MastermindOutput)
    output = MastermindOutput.model_validate(raw)

    if failing_tasks:
        allowed = set(failing_tasks)
        steps = [s for s in output.steps if s.task in allowed]
        present = {s.task for s in steps}
        for task in failing_tasks:
            if task not in present:
                steps.append(
                    MastermindStep(
                        id=f"rev_{task}",
                        task=task,
                        instructions=f"Fix all reported issues for {task}.",
                        constraints=[],
                    )
                )
        return steps

    by_task = {s.task: s for s in output.steps}
    result: list[MastermindStep] = []
    for idx, task in enumerate(_REQUIRED_TASKS, start=1):
        if task in by_task:
            result.append(by_task[task])
        else:
            result.append(
                MastermindStep(
                    id=f"step_{idx}",
                    task=task,
                    instructions=f"Create practical {task} for this event.",
                    constraints=[],
                )
            )
    return result


async def run_workhorse_step(
    llm: LLMClient,
    system_prompt: str,
    request: PlanRequest,
    step: MastermindStep,
    issues: list[ValidatorIssue] | None = None,
) -> tuple[TaskName, list[Any]]:
    """Execute one Workhorse task (schedule, budget, or checklist) and validate its output."""
    user_data = _wrap_user_data(request)
    relevant_issues = [i.model_dump() for i in (issues or []) if i.target == step.task]
    issue_block = (
        f"\nIssues to fix:\n{json.dumps(relevant_issues, ensure_ascii=False)}\n"
        if relevant_issues
        else ""
    )
    user_prompt = (
        f"Assigned task: {step.task}\n"
        f"Step ID: {step.id}\n"
        f"Instructions: {step.instructions}\n"
        f"Constraints: {json.dumps(step.constraints, ensure_ascii=False)}\n"
        f"{issue_block}\n"
        f"Event data:\n{user_data}"
    )

    if step.task == "schedule":
        raw = await llm.generate_json(system_prompt, user_prompt, schema=_ScheduleSection)
        return "schedule", _ScheduleSection.model_validate(raw).schedule
    if step.task == "budget":
        raw = await llm.generate_json(system_prompt, user_prompt, schema=_BudgetSection)
        return "budget", _BudgetSection.model_validate(raw).budget
    raw = await llm.generate_json(system_prompt, user_prompt, schema=_ChecklistSection)
    return "checklist", _ChecklistSection.model_validate(raw).checklist


async def run_devils_advocate(
    llm: LLMClient,
    system_prompt: str,
    request: PlanRequest,
    schedule: list[ScheduleItem],
    budget: list[BudgetItem],
    checklist: list[ChecklistItem],
    validator_issues: list[ValidatorIssue],
) -> DevilsAdvocateOutput:
    """Run Devil's Advocate to audit the draft plan and deterministic validator findings."""
    user_data = _wrap_user_data(request)
    draft = {
        "schedule": [s.model_dump() for s in schedule],
        "budget": [b.model_dump() for b in budget],
        "checklist": [c.model_dump() for c in checklist],
    }
    val_issues = [v.model_dump() for v in validator_issues]
    user_prompt = (
        f"Event data:\n{user_data}\n\n"
        f"Draft plan:\n{json.dumps(draft, ensure_ascii=False)}\n\n"
        f"Deterministic validator issues:\n{json.dumps(val_issues, ensure_ascii=False)}"
    )
    raw = await llm.generate_json(system_prompt, user_prompt, schema=DevilsAdvocateOutput)
    return DevilsAdvocateOutput.model_validate(raw)
