from __future__ import annotations

import datetime as dt

from backend.app.schemas import BudgetItem, ChecklistItem, PlanRequest, ScheduleItem
from backend.app.validators import validate_plan


def _future_date() -> dt.date:
    return dt.date.today() + dt.timedelta(days=30)


def _base_request(budget: float = 20000.0, guests: int = 100) -> PlanRequest:
    return PlanRequest(
        event_type="Tech Conference",
        date=_future_date(),
        budget=budget,
        guests=guests,
    )


def _valid_schedule() -> list[ScheduleItem]:
    return [
        ScheduleItem(start="09:00", end="10:00", title="Registration", owner="Ops"),
        ScheduleItem(start="10:00", end="12:00", title="Keynote", owner="Host"),
    ]


def _valid_budget(total: float = 20000.0) -> list[BudgetItem]:
    return [
        BudgetItem(category="Venue", amount=total * 0.6, percent=60.0),
        BudgetItem(category="Catering", amount=total * 0.4, percent=40.0),
    ]


def _valid_checklist() -> list[ChecklistItem]:
    return [
        ChecklistItem(task="Confirm venue", due="2026-12-01", priority="high"),
    ]


def test_valid_plan_has_no_issues() -> None:
    issues = validate_plan(
        _base_request(),
        _valid_schedule(),
        _valid_budget(),
        _valid_checklist(),
    )
    assert issues == []


def test_empty_budget_and_empty_schedule_flagged() -> None:
    issues = validate_plan(_base_request(), [], [], _valid_checklist())
    assert any(i.target == "budget" and "empty" in i.problem.lower() for i in issues)
    assert any(i.target == "schedule" and "empty" in i.problem.lower() for i in issues)


def test_budget_sum_tolerance_and_mismatch() -> None:
    within_tolerance = [
        BudgetItem(category="Venue", amount=12000.5, percent=60.0),
        BudgetItem(category="Catering", amount=8000.0, percent=40.0),
    ]
    assert validate_plan(_base_request(budget=20000.0), _valid_schedule(), within_tolerance, _valid_checklist()) == []

    bad_budget = [
        BudgetItem(category="Venue", amount=10000.0, percent=50.0),
        BudgetItem(category="Catering", amount=5000.0, percent=50.0),
    ]
    issues = validate_plan(_base_request(budget=20000.0), _valid_schedule(), bad_budget, _valid_checklist())
    assert any(i.target == "budget" and "does not match" in i.problem for i in issues)


def test_budget_percent_sum_mismatch_flagged() -> None:
    bad_percent = [
        BudgetItem(category="Venue", amount=12000.0, percent=40.0),
        BudgetItem(category="Catering", amount=8000.0, percent=40.0),
    ]
    issues = validate_plan(_base_request(budget=20000.0), _valid_schedule(), bad_percent, _valid_checklist())
    assert any(i.target == "budget" and "100%" in i.problem for i in issues)


def test_negative_budget_flagged() -> None:
    bad_budget = [
        BudgetItem(category="Venue", amount=21000.0, percent=105.0),
        BudgetItem(category="Discount", amount=-1000.0, percent=-5.0),
    ]
    issues = validate_plan(_base_request(budget=20000.0), _valid_schedule(), bad_budget, _valid_checklist())
    assert any(i.target == "budget" and "Negative" in i.problem for i in issues)


def test_schedule_overlap_and_boundary_times() -> None:
    boundary_ok = [
        ScheduleItem(start="00:00", end="12:00", title="Morning", owner="Ops"),
        ScheduleItem(start="12:00", end="23:59", title="Afternoon", owner="Host"),
    ]
    assert validate_plan(_base_request(), boundary_ok, _valid_budget(), _valid_checklist()) == []

    overlapping = [
        ScheduleItem(start="09:00", end="10:30", title="Registration", owner="Ops"),
        ScheduleItem(start="10:00", end="12:00", title="Keynote", owner="Host"),
    ]
    issues = validate_plan(_base_request(), overlapping, _valid_budget(), _valid_checklist())
    assert any(i.target == "schedule" and "overlap" in i.problem.lower() for i in issues)


def test_bad_times_and_start_after_end_flagged() -> None:
    bad_schedule = [
        ScheduleItem(start="24:00", end="25:00", title="Bad Format", owner="Ops"),
        ScheduleItem(start="14:00", end="13:00", title="Reversed", owner="Host"),
    ]
    issues = validate_plan(_base_request(), bad_schedule, _valid_budget(), _valid_checklist())
    schedule_problems = [i.problem for i in issues if i.target == "schedule"]
    assert any("Invalid HH:MM" in p for p in schedule_problems)
    assert any("start (14:00) >= end (13:00)" in p for p in schedule_problems)


def test_empty_checklist_and_per_guest_boundary() -> None:
    ok_issues = validate_plan(
        _base_request(budget=5000.0, guests=100),
        _valid_schedule(),
        _valid_budget(5000.0),
        _valid_checklist(),
    )
    assert ok_issues == []

    issues = validate_plan(
        _base_request(budget=5000.0, guests=500),
        _valid_schedule(),
        _valid_budget(5000.0),
        [],
    )
    assert any(i.target == "checklist" for i in issues)
    assert any(i.target == "budget" and "Per-guest" in i.problem for i in issues)
