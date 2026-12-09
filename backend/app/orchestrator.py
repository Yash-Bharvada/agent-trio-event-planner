from __future__ import annotations

import asyncio
import json
from collections import OrderedDict
from collections.abc import AsyncIterator
from typing import Any

from backend.app.agents import run_devils_advocate, run_mastermind, run_workhorse_step
from backend.app.llm import LLMClient, LLMError
from backend.app.schemas import (
    BudgetItem,
    ChecklistItem,
    Plan,
    PlanRequest,
    ReviewLogItem,
    ScheduleItem,
    ValidatorIssue,
)
from backend.app.validators import validate_plan

MAX_ROUNDS = 2


class PlanLRUCache:
    """Thread/async-safe in-memory LRU cache for identical PlanRequest payloads."""

    def __init__(self, max_size: int = 64) -> None:
        self._max_size = max_size
        self._store: OrderedDict[str, tuple[Plan, str, int]] = OrderedDict()

    @staticmethod
    def _make_key(request: PlanRequest) -> str:
        return json.dumps(
            {
                "event_type": request.event_type.lower(),
                "date": request.date.isoformat(),
                "budget": round(request.budget, 2),
                "guests": request.guests,
                "notes": (request.notes or "").lower(),
            },
            sort_keys=True,
        )

    def get(self, request: PlanRequest) -> tuple[Plan, str, int] | None:
        key = self._make_key(request)
        if key not in self._store:
            return None
        self._store.move_to_end(key)
        return self._store[key]

    def set(self, request: PlanRequest, value: tuple[Plan, str, int]) -> None:
        key = self._make_key(request)
        self._store[key] = value
        self._store.move_to_end(key)
        if len(self._store) > self._max_size:
            self._store.popitem(last=False)


def _agent_event(agent: str, message: str, round_num: int) -> dict[str, Any]:
    return {"type": "agent", "agent": agent, "message": message, "round": round_num}


def _dedupe_issues(issues: list[ValidatorIssue]) -> list[ValidatorIssue]:
    seen: set[tuple[str, str]] = set()
    unique: list[ValidatorIssue] = []
    for issue in issues:
        key = (issue.target, issue.problem)
        if key not in seen:
            seen.add(key)
            unique.append(issue)
    return unique


async def run_planning_pipeline(
    request: PlanRequest,
    llm: LLMClient,
    prompts: dict[str, str],
    cache: PlanLRUCache | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Execute the Mastermind -> Workhorse -> Validators -> Devil's Advocate pipeline, yielding SSE events."""
    if cache is not None:
        cached = cache.get(request)
        if cached is not None:
            plan, status, rounds = cached
            yield _agent_event("system", "Cache hit: returning verified plan.", rounds)
            yield {
                "type": "final",
                "plan": plan.model_dump(),
                "status": status,
                "rounds": rounds,
            }
            return

    schedule: list[ScheduleItem] = []
    budget: list[BudgetItem] = []
    checklist: list[ChecklistItem] = []
    assumptions: list[str] = []
    review_log: list[ReviewLogItem] = []

    failing_tasks: list[str] | None = None
    pending_issues: list[ValidatorIssue] = []
    final_status = "approved"
    rounds_executed = 0

    try:
        for round_num in range(1, MAX_ROUNDS + 1):
            rounds_executed = round_num

            # 1. Mastermind
            if round_num == 1:
                yield _agent_event(
                    "mastermind",
                    f"Breaking down {request.event_type} ({request.guests} guests) into schedule, budget, and checklist.",
                    round_num,
                )
            else:
                yield _agent_event(
                    "mastermind",
                    f"Re-assigning failing tasks ({', '.join(failing_tasks or [])}) with {len(pending_issues)} issue(s).",
                    round_num,
                )

            steps = await run_mastermind(
                llm,
                prompts["mastermind"],
                request,
                failing_tasks=failing_tasks,
                issues=pending_issues,
            )

            # 2. Workhorse (parallel)
            task_names = [s.task for s in steps]
            yield _agent_event(
                "workhorse",
                f"Executing {len(steps)} task(s) in parallel: {', '.join(task_names)}.",
                round_num,
            )

            results = await asyncio.gather(
                *(
                    run_workhorse_step(
                        llm,
                        prompts["workhorse"],
                        request,
                        step,
                        issues=pending_issues if round_num > 1 else None,
                    )
                    for step in steps
                )
            )
            for section_name, section_items in results:
                if section_name == "schedule":
                    schedule = section_items
                elif section_name == "budget":
                    budget = section_items
                elif section_name == "checklist":
                    checklist = section_items

            # 3. Deterministic Python validators
            yield _agent_event(
                "system",
                "Running deterministic budget, schedule, and sanity validators.",
                round_num,
            )
            val_issues = validate_plan(request, schedule, budget, checklist)

            # 4. Devil's Advocate
            yield _agent_event(
                "devils_advocate",
                "Auditing draft plan for risks, overspending, clashes, and missing essentials.",
                round_num,
            )
            da_output = await run_devils_advocate(
                llm,
                prompts["devils_advocate"],
                request,
                schedule,
                budget,
                checklist,
                val_issues,
            )
            assumptions = list(dict.fromkeys(da_output.assumptions))

            combined_issues = _dedupe_issues(val_issues + da_output.issues)
            needs_revision = da_output.verdict == "revise" or len(combined_issues) > 0

            if not needs_revision:
                # If round 2 resolved round 1 issues, mark them resolved
                for entry in review_log:
                    if entry.resolution == "Pending revision":
                        entry.resolution = f"Resolved in round {round_num}"
                final_status = "approved"
                yield _agent_event(
                    "devils_advocate",
                    f"Plan approved in round {round_num}.",
                    round_num,
                )
                break

            # Issues remain
            if round_num < MAX_ROUNDS:
                for iss in combined_issues:
                    review_log.append(
                        ReviewLogItem(
                            round=round_num,
                            agent="validator+devils_advocate",
                            issue=f"[{iss.target}/{iss.severity}] {iss.problem}",
                            resolution="Pending revision",
                        )
                    )
                targets = sorted(
                    {i.target for i in combined_issues if i.target in {"schedule", "budget", "checklist"}}
                )
                failing_tasks = targets if targets else ["schedule", "budget", "checklist"]
                pending_issues = combined_issues
                yield _agent_event(
                    "devils_advocate",
                    f"Found {len(combined_issues)} issue(s); sending {', '.join(failing_tasks)} back for revision.",
                    round_num,
                )
            else:
                # Max rounds reached with remaining issues
                remaining_problems = {f"[{i.target}/{i.severity}] {i.problem}" for i in combined_issues}
                for entry in review_log:
                    if entry.resolution == "Pending revision":
                        if entry.issue in remaining_problems:
                            entry.resolution = "Unresolved after max 2 rounds (flagged in assumptions)"
                        else:
                            entry.resolution = f"Resolved in round {round_num}"
                for iss in combined_issues:
                    issue_text = f"[{iss.target}/{iss.severity}] {iss.problem}"
                    if not any(e.round == round_num and e.issue == issue_text for e in review_log):
                        review_log.append(
                            ReviewLogItem(
                                round=round_num,
                                agent="validator+devils_advocate",
                                issue=issue_text,
                                resolution="Flagged as warning after max 2 rounds",
                            )
                        )
                    warning_note = f"Warning ({iss.target}): {iss.problem}"
                    if warning_note not in assumptions:
                        assumptions.append(warning_note)

                final_status = "approved_with_warnings"
                yield _agent_event(
                    "devils_advocate",
                    f"Max {MAX_ROUNDS} rounds reached with {len(combined_issues)} remaining warning(s).",
                    round_num,
                )

        plan = Plan(
            schedule=schedule,
            budget=budget,
            checklist=checklist,
            assumptions=assumptions,
            review_log=review_log,
        )
        if cache is not None:
            cache.set(request, (plan, final_status, rounds_executed))

        yield {
            "type": "final",
            "plan": plan.model_dump(),
            "status": final_status,
            "rounds": rounds_executed,
        }
    except LLMError as exc:
        yield {"type": "error", "message": str(exc)}
    except Exception:
        yield {"type": "error", "message": "An unexpected error occurred while generating the event plan."}
