from __future__ import annotations

import re

from backend.app.schemas import (
    BudgetItem,
    ChecklistItem,
    PlanRequest,
    ScheduleItem,
    ValidatorIssue,
)

_TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
_MIN_PER_GUEST_SANITY = 50.0
_BUDGET_SUM_TOLERANCE = 1.0
_PERCENT_SUM_TOLERANCE = 2.0


def _to_minutes(hhmm: str) -> int | None:
    """Convert a 24-hour HH:MM string to minutes since midnight, or None if invalid."""
    match = _TIME_RE.match(hhmm.strip())
    if not match:
        return None
    hours, minutes = int(match.group(1)), int(match.group(2))
    return hours * 60 + minutes


def _validate_budget(request: PlanRequest, budget: list[BudgetItem]) -> list[ValidatorIssue]:
    """Validate budget completeness, non-negativity, total sum, and percentage sum."""
    if not budget:
        return [
            ValidatorIssue(
                target="budget",
                severity="high",
                problem="Budget breakdown is empty.",
                fix_hint="Provide itemized budget categories summing to the total budget.",
            )
        ]

    issues: list[ValidatorIssue] = []
    negatives = [b.category for b in budget if b.amount < 0 or b.percent < 0]
    if negatives:
        issues.append(
            ValidatorIssue(
                target="budget",
                severity="high",
                problem=f"Negative amount or percent in categories: {', '.join(negatives)}.",
                fix_hint="Ensure all budget amounts and percentages are >= 0.",
            )
        )

    total_allocated = sum(b.amount for b in budget)
    diff = abs(total_allocated - request.budget)
    if diff > _BUDGET_SUM_TOLERANCE:
        issues.append(
            ValidatorIssue(
                target="budget",
                severity="high",
                problem=(
                    f"Budget sum ({total_allocated:.2f}) does not match requested "
                    f"total ({request.budget:.2f}); difference is {diff:.2f}."
                ),
                fix_hint=f"Adjust category amounts so they sum to {request.budget:.2f} (±1).",
            )
        )

    total_percent = sum(b.percent for b in budget)
    if abs(total_percent - 100.0) > _PERCENT_SUM_TOLERANCE:
        issues.append(
            ValidatorIssue(
                target="budget",
                severity="medium",
                problem=f"Budget percentages sum to {total_percent:.2f}% instead of 100%.",
                fix_hint="Recalculate category percent values so they sum to 100%.",
            )
        )

    return issues


def _validate_per_guest(request: PlanRequest) -> list[ValidatorIssue]:
    """Flag unrealistically low per-guest budgets for explicit scope trade-offs."""
    per_guest = request.budget / request.guests
    if per_guest >= _MIN_PER_GUEST_SANITY:
        return []
    return [
        ValidatorIssue(
            target="budget",
            severity="high",
            problem=(
                f"Per-guest budget is critically low ({per_guest:.2f} per guest for "
                f"{request.guests} guests on {request.budget:.2f} total)."
            ),
            fix_hint=(
                "Prioritize bare-minimum essentials (venue/permits, water/light snacks, "
                "volunteer ops) and explicitly state scope trade-offs in assumptions."
            ),
        )
    ]


def _validate_schedule(schedule: list[ScheduleItem]) -> list[ValidatorIssue]:
    """Validate schedule non-emptiness, HH:MM formatting, ordering, and non-overlap."""
    if not schedule:
        return [
            ValidatorIssue(
                target="schedule",
                severity="high",
                problem="Schedule is empty.",
                fix_hint="Provide a chronological event schedule with HH:MM start and end times.",
            )
        ]

    issues: list[ValidatorIssue] = []
    parsed_slots: list[tuple[int, int, str]] = []
    for idx, item in enumerate(schedule):
        start_min = _to_minutes(item.start)
        end_min = _to_minutes(item.end)
        if start_min is None or end_min is None:
            issues.append(
                ValidatorIssue(
                    target="schedule",
                    severity="high",
                    problem=(
                        f"Invalid HH:MM time in slot '{item.title}' (#{idx + 1}): "
                        f"start='{item.start}', end='{item.end}'."
                    ),
                    fix_hint="Use valid 24-hour HH:MM format (00:00 to 23:59).",
                )
            )
            continue
        if start_min >= end_min:
            issues.append(
                ValidatorIssue(
                    target="schedule",
                    severity="high",
                    problem=(
                        f"Schedule slot '{item.title}' has start ({item.start}) >= end ({item.end})."
                    ),
                    fix_hint="Ensure every schedule item has start strictly before end.",
                )
            )
            continue
        parsed_slots.append((start_min, end_min, item.title))

    parsed_slots.sort(key=lambda x: (x[0], x[1]))
    for i in range(1, len(parsed_slots)):
        prev_start, prev_end, prev_title = parsed_slots[i - 1]
        curr_start, curr_end, curr_title = parsed_slots[i]
        if curr_start < prev_end:
            issues.append(
                ValidatorIssue(
                    target="schedule",
                    severity="high",
                    problem=(
                        f"Schedule overlap between '{prev_title}' "
                        f"({prev_start // 60:02d}:{prev_start % 60:02d}-"
                        f"{prev_end // 60:02d}:{prev_end % 60:02d}) and '{curr_title}' "
                        f"({curr_start // 60:02d}:{curr_start % 60:02d}-"
                        f"{curr_end // 60:02d}:{curr_end % 60:02d})."
                    ),
                    fix_hint="Adjust start/end times so schedule slots do not overlap.",
                )
            )
    return issues


def _validate_checklist(checklist: list[ChecklistItem]) -> list[ValidatorIssue]:
    """Ensure the preparation checklist is non-empty."""
    if checklist:
        return []
    return [
        ValidatorIssue(
            target="checklist",
            severity="high",
            problem="Checklist is empty.",
            fix_hint="Include actionable preparation tasks with due dates and priorities.",
        )
    ]


def validate_plan(
    request: PlanRequest,
    schedule: list[ScheduleItem],
    budget: list[BudgetItem],
    checklist: list[ChecklistItem],
) -> list[ValidatorIssue]:
    """Run deterministic pure-Python checks on draft plan sections."""
    return [
        *_validate_budget(request, budget),
        *_validate_per_guest(request),
        *_validate_schedule(schedule),
        *_validate_checklist(checklist),
    ]
