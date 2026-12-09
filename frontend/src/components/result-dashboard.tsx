import { allocateBudget, formatEventDate } from '@/lib/format';
import type { Plan } from '@/lib/types';
import { BudgetPanel } from './budget-panel';
import { ChecklistPanel } from './checklist-panel';
import { ResultActions } from './result-actions';
import { ReviewDossier } from './review-dossier';
import { SchedulePanel } from './schedule-panel';
import { StatusBanner } from './status-banner';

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

  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-5 pt-8 pb-24 md:px-14">
      <header className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] md:items-end">
        <div>
          <p className="mono-label">
            {plan.event.type} · {plan.event.guests} guests · {formatEventDate(plan.event.date)}
          </p>
          <h2
            id="result-heading"
            tabIndex={-1}
            className="mt-3 font-display text-6xl leading-[0.95] tracking-[-0.02em] outline-none md:text-8xl"
          >
            Your event, <em className="text-primary">verified.</em>
          </h2>
        </div>
        <StatusBanner status={plan.status} assumptions={plan.assumptions} />
      </header>

      <div className="grid gap-4 md:grid-cols-12">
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
