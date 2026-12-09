import { describe, expect, it } from 'vitest';
import { createInitialRunState, runReducer, type RunState } from './run-state';
import type { Plan, ServerEvent } from './types';

const plan = { status: 'approved', event: { type: 'Workshop', date: '2026-12-20', guests: 10, budget: 1000 } } as Plan;

function run(events: ServerEvent[]): RunState {
  const started = runReducer(createInitialRunState(), { type: 'start' });
  return events.reduce((state, event) => runReducer(state, { type: 'event', event }), started);
}

describe('runReducer', () => {
  it('marks the speaking agent as working and settles the previous speaker', () => {
    const state = run([
      { type: 'message', speaker: 'mastermind', round: 1, task: 'Zoning', text: 'Zones planned.' },
      { type: 'message', speaker: 'workhorse', round: 1, task: 'Booking', text: 'Vendors booked.' },
    ]);
    expect(state.cards.mastermind.state).toBe('done');
    expect(state.cards.workhorse).toEqual({ state: 'working', task: 'Booking' });
    expect(state.activeAgent).toBe('workhorse');
  });

  it('marks a rejection and routes a red alert handoff to Workhorse', () => {
    const state = run([{ type: 'rejected', agent: 'devils_advocate', round: 1, issue: 'Load too high.' }]);
    expect(state.cards.devils_advocate.state).toBe('rejected');
    expect(state.rejection).toEqual({ agent: 'devils_advocate', round: 1, issue: 'Load too high.', resolution: null });
    expect(state.handoff).toMatchObject({ from: 'devils_advocate', to: 'workhorse', tone: 'alert' });
    expect(state.glitchKey).toBe(1);
  });

  it('records the resolution and clears the advocate card once resolved', () => {
    const state = run([
      { type: 'rejected', agent: 'devils_advocate', round: 1, issue: 'Load too high.' },
      { type: 'resolved', round: 2, note: 'Added a generator.' },
    ]);
    expect(state.rejection?.resolution).toBe('Added a generator.');
    expect(state.cards.devils_advocate.state).toBe('done');
  });

  it('records a warning note without marking an unresolved rejection as resolved', () => {
    const state = run([
      { type: 'rejected', agent: 'devils_advocate', round: 1, issue: 'Tight budget.' },
      { type: 'warning', round: 2, note: 'Max 2 rounds reached with 1 remaining warning(s).' },
    ]);
    expect(state.rejection?.resolution).toBeNull();
    expect(state.warningNote).toBe('Max 2 rounds reached with 1 remaining warning(s).');
    expect(state.cards.devils_advocate.state).toBe('done');
  });

  it('locks the plan and fires the burst on the final event', () => {
    const state = run([{ type: 'final', plan }]);
    expect(state.status).toBe('done');
    expect(state.plan).toBe(plan);
    expect(state.locked).toBe(true);
    expect(state.burstKey).toBe(1);
  });

  it('ignores events that arrive when no run is in progress', () => {
    const idle = createInitialRunState();
    const state = runReducer(idle, { type: 'event', event: { type: 'final', plan } });
    expect(state).toBe(idle);
  });

  it('records errors without a plan', () => {
    const state = run([{ type: 'error', message: 'Planner unavailable.' }]);
    expect(state.status).toBe('error');
    expect(state.error).toBe('Planner unavailable.');
    expect(state.plan).toBeNull();
  });
});
