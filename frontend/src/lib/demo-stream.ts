import { formatINR } from './format';
import type { Brief, Plan, ServerEvent } from './types';

interface ScriptStep {
  wait: number;
  event: (brief: Brief) => ServerEvent;
}

const SCRIPT: ScriptStep[] = [
  {
    wait: 400,
    event: (brief) => ({
      type: 'message',
      speaker: 'system',
      round: 1,
      text: `Brief received: ${brief.eventType}, ${brief.guests} guests, ${formatINR(brief.budget)}. Waking the trio.`,
    }),
  },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'mastermind',
      round: 1,
      task: 'Zoning the venue',
      text: 'Five zones: gates, main stage, two workshop rooms, food court, after-party. Budget split 35 / 28 / 17 / 12 / 5 / 3.',
    }),
  },
  { wait: 900, event: () => ({ type: 'handoff', from: 'mastermind', to: 'workhorse' }) },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'workhorse',
      round: 1,
      task: 'Booking generators, tent and caterer',
      text: 'Two generators, a 900-seat tent and a caterer for 420 plates. Schedule locked from 09:00 to 18:00.',
    }),
  },
  { wait: 900, event: () => ({ type: 'handoff', from: 'workhorse', to: 'devils_advocate' }) },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'devils_advocate',
      round: 1,
      task: 'Stress-testing the plan',
      text: 'One generator covers 60% of peak load once the stage lighting rig is on. Sending it back.',
    }),
  },
  {
    wait: 500,
    event: () => ({
      type: 'rejected',
      agent: 'devils_advocate',
      round: 1,
      issue: 'Generator capacity covers 60% of peak load.',
    }),
  },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'workhorse',
      round: 2,
      task: 'Fixing generator load',
      text: 'Added a second generator with a 15% buffer and re-budgeted catering by 4%.',
    }),
  },
  {
    wait: 600,
    event: () => ({ type: 'resolved', round: 2, note: 'Second generator added with a 15% buffer.' }),
  },
  { wait: 600, event: () => ({ type: 'handoff', from: 'workhorse', to: 'devils_advocate' }) },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'devils_advocate',
      round: 2,
      task: 'Re-checking the fix',
      text: 'Load is covered. One open item: no rain plan for the outdoor stage. Approved with warnings.',
    }),
  },
  {
    wait: 900,
    event: () => ({
      type: 'message',
      speaker: 'mastermind',
      round: 2,
      task: 'Consolidating the plan',
      text: 'Assumptions recorded. Assembling the final plan.',
    }),
  },
  { wait: 800, event: (brief) => ({ type: 'final', plan: buildDemoPlan(brief) }) },
];

function buildDemoPlan(brief: Brief): Plan {
  return {
    event: { type: brief.eventType, date: brief.date, guests: brief.guests, budget: brief.budget },
    status: 'approved_with_warnings',
    assumptions: [
      `Guest count holds within ±10% of ${brief.guests}.`,
      'Two generators rented for two days, fuel on site.',
      'Outdoor stage depends on weather; the rain plan is still open.',
    ],
    schedule: [
      { start: '09:00', end: '10:00', title: 'Gates and check-in', owner: 'workhorse', notes: 'Badge printing and volunteer briefing' },
      { start: '10:00', end: '11:30', title: 'Opening ceremony', owner: 'mastermind', notes: 'Main stage, dignitary slot' },
      { start: '11:30', end: '13:00', title: 'Workshop block A', owner: 'workhorse', notes: 'Two parallel rooms' },
      { start: '13:00', end: '14:00', title: 'Lunch service', owner: 'workhorse', notes: 'Two counters, veg and non-veg split' },
      { start: '14:00', end: '17:00', title: 'Competitions and showcase', owner: 'mastermind', notes: 'Stage and courtyard' },
      { start: '17:00', end: '18:00', title: 'Prize ceremony and close', owner: 'mastermind', notes: 'Sound check owned by production' },
    ],
    budget: [
      { category: 'Venue', percent: 35 },
      { category: 'Catering', percent: 28 },
      { category: 'Production', percent: 17 },
      { category: 'Talent', percent: 12 },
      { category: 'Marketing', percent: 5 },
      { category: 'Contingency', percent: 3 },
    ],
    checklist: [
      { task: 'Confirm generator and fuel contract', due: 'T-14 days', priority: 'high' },
      { task: 'Lock fire NOC for the venue', due: 'T-21 days', priority: 'high' },
      { task: 'Share run-of-show with vendors', due: 'T-7 days', priority: 'high' },
      { task: 'Book shuttle buffer', due: 'T-10 days', priority: 'medium' },
      { task: `Print badges for ${brief.guests} guests`, due: 'T-3 days', priority: 'medium' },
      { task: 'Draft rain plan for outdoor stage', due: 'T-5 days', priority: 'medium' },
      { task: 'Order signage', due: 'T-5 days', priority: 'low' },
      { task: 'Send thank-you email', due: 'T+1 day', priority: 'low' },
    ],
    review_log: [
      { round: 1, agent: 'devils_advocate', issue: 'Generator capacity covers 60% of peak load.', resolution: 'Second generator added with a 15% buffer.', stamp: 'rejected' },
      { round: 2, agent: 'workhorse', issue: 'Catering budget drifted 4% after resizing.', resolution: 'Catering line re-budgeted.', stamp: 'fixed' },
      { round: 2, agent: 'devils_advocate', issue: 'No rain plan for the outdoor stage.', resolution: 'Left open as a visible warning.', stamp: 'open' },
    ],
  };
}

/** Plays the scripted run. Resolves after the final event or when the signal aborts. */
export function streamDemoPlan(
  brief: Brief,
  signal: AbortSignal,
  onEvent: (event: ServerEvent) => void,
): Promise<void> {
  return new Promise((resolve) => {
    let index = 0;
    let timerId = 0;

    const finish = () => {
      window.clearTimeout(timerId);
      resolve();
    };

    const scheduleNext = () => {
      const step = SCRIPT[index];
      if (!step || signal.aborted) {
        finish();
        return;
      }
      timerId = window.setTimeout(() => {
        if (signal.aborted) {
          finish();
          return;
        }
        const event = step.event(brief);
        index += 1;
        onEvent(event);
        scheduleNext();
      }, step.wait);
    };

    signal.addEventListener('abort', finish, { once: true });
    scheduleNext();
  });
}
