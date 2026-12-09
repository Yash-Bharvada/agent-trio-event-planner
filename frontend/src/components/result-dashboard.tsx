import { allocateBudget, formatCompactINR, formatEventDate, formatINR } from '@/lib/format';
import type { Plan } from '@/lib/types';
import { BudgetPanel } from './budget-panel';
import { ChecklistPanel } from './checklist-panel';
import { ResultActions } from './result-actions';
import { ReviewDossier } from './review-dossier';
import { SchedulePanel } from './schedule-panel';
import { StatusBanner, StatusPill } from './status-banner';

interface ResultDashboardProps {
  plan: Plan | null;
  onPlanAgain: () => void;
}

export function ResultDashboard({ plan, onPlanAgain }: ResultDashboardProps) {
  if (!plan) {
    return (
      <div className="mx-auto max-w-7xl px-5 py-20 md:px-14">
        <p className="text-muted-foreground">No plan yet. Brief the trio to generate one.</p>
      </div>
    );
  }

  const budgetRows = allocateBudget(plan.event.budget, plan.budget);
  const perGuest = Math.round(plan.event.budget / Math.max(plan.event.guests, 1));

  const kpis = [
    { label: 'Total budget', value: formatCompactINR(plan.event.budget) },
    { label: 'Per guest', value: formatINR(perGuest) },
    { label: 'Schedule slots', value: String(plan.schedule.length) },
    { label: 'Checklist tasks', value: String(plan.checklist.length) },
    { label: 'Review entries', value: String(plan.review_log.length) },
  ];

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-5 pt-8 pb-20 md:px-14">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="mono-label">
            {plan.event.type} · {plan.event.guests} guests · {formatEventDate(plan.event.date)}
          </p>
          <h2
            id="result-heading"
            tabIndex={-1}
            className="mt-2 font-display text-5xl leading-[0.95] tracking-[-0.02em] outline-none md:text-7xl"
          >
            Your event, <em className="text-primary">verified.</em>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={plan.status} />
        </div>
      </header>

      <section aria-label="Plan summary metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-lg border border-border bg-card/70 px-4 py-3">
            <p className="mono-label text-[0.7rem]">{kpi.label}</p>
            <p className="mt-1 font-display text-2xl leading-none text-foreground">{kpi.value}</p>
          </div>
        ))}
      </section>

      <StatusBanner status={plan.status} assumptions={plan.assumptions} />

      <div className="grid items-start gap-5 md:grid-cols-12">
        <SchedulePanel className="md:col-span-5" schedule={plan.schedule} />
        <BudgetPanel
          className="md:col-span-7"
          rows={budgetRows}
          total={plan.event.budget}
          guests={plan.event.guests}
        />
        <ChecklistPanel className="md:col-span-5" items={plan.checklist} />
        <ReviewDossier className="md:col-span-7" entries={plan.review_log} />
        <ResultActions className="no-print md:col-span-12" plan={plan} onPlanAgain={onPlanAgain} />
      </div>
    </div>
  );
}
