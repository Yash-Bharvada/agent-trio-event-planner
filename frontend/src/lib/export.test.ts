import { describe, expect, it } from 'vitest';
import { planToJson, planToText } from './export';
import type { Plan } from './types';

describe('plan export helpers', () => {
  it('formats both agent owners and custom role strings without undefined', () => {
    const plan: Plan = {
      event: { type: 'College fest', date: '2026-12-23', guests: 200, budget: 50000 },
      status: 'approved',
      assumptions: ['Standard campus venue'],
      schedule: [
        { start: '09:00', end: '10:00', title: 'Check-in', owner: 'Ops Lead', notes: 'Main gate' },
        { start: '10:00', end: '11:00', title: 'Opening', owner: 'mastermind', notes: 'Hall' },
      ],
      budget: [{ category: 'Venue', percent: 100 }],
      checklist: [{ task: 'Book hall', due: '2026-12-10', priority: 'high' }],
      review_log: [],
    };

    const text = planToText(plan);
    expect(text).toContain('09:00-10:00  Check-in (Ops Lead)');
    expect(text).toContain('10:00-11:00  Opening (Mastermind)');
    expect(text).not.toContain('undefined');
    expect(JSON.parse(planToJson(plan))).toEqual(plan);
  });
});
