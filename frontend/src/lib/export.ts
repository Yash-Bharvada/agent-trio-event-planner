import { allocateBudget, formatINR } from './format';
import { SPEAKER_NAME, type Plan } from './types';

export function planToText(plan: Plan): string {
  const rows = allocateBudget(plan.event.budget, plan.budget);
  return [
    `Agent Trio plan: ${plan.event.type}, ${plan.event.guests} guests, ${formatINR(plan.event.budget)}`,
    '',
    'Schedule',
    ...plan.schedule.map(
      (item) =>
        `${item.start}-${item.end}  ${item.title} (${(SPEAKER_NAME as Record<string, string>)[item.owner] ?? item.owner})`,
    ),
    '',
    'Budget',
    ...rows.map((row) => `${row.category}: ${formatINR(row.amount)} (${row.percent}%)`),
    '',
    'Assumptions and warnings',
    ...plan.assumptions.map((item) => `- ${item}`),
  ].join('\n');
}

export function planToJson(plan: Plan): string {
  return JSON.stringify(plan, null, 2);
}
