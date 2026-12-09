import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanStreamError, streamPlan } from './plan-stream';
import type { Brief, ServerEvent } from './types';

const BRIEF: Brief = {
  eventType: '  College fest ',
  date: '2026-12-23',
  budget: 50000,
  guests: 200,
  notes: '',
};

function sseBody(events: unknown[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const payload = events.map((ev) => `data: ${JSON.stringify(ev)}\n\n`).join('');
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      controller.close();
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('streamPlan', () => {
  it('sends snake_case event_type and adapts agent, warning, and final events', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        sseBody([
          { type: 'agent', agent: 'mastermind', message: 'Planning tasks.', round: 1 },
          { type: 'agent', agent: 'workhorse', message: 'Executing tasks.', round: 1 },
          { type: 'agent', agent: 'devils_advocate', message: 'Found 1 issue(s); sending budget back.', round: 1 },
          { type: 'agent', agent: 'devils_advocate', message: 'Max 2 rounds reached with 1 remaining warning(s).', round: 2 },
          {
            type: 'final',
            status: 'approved_with_warnings',
            rounds: 2,
            plan: {
              schedule: [{ start: '09:00', end: '10:00', title: 'Check-in', owner: 'Ops Lead', notes: 'Gate' }],
              budget: [{ category: 'Venue', amount: 50000, percent: 100 }],
              checklist: [{ task: 'Confirm hall', due: '2026-12-10', priority: 'high' }],
              assumptions: ['Warning (budget): Tight catering.'],
              review_log: [
                {
                  round: 1,
                  agent: 'validator+devils_advocate',
                  issue: '[budget/high] Tight catering.',
                  resolution: 'Flagged as warning after max 2 rounds',
                },
              ],
            },
          },
        ]),
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const emitted: ServerEvent[] = [];
    await streamPlan(BRIEF, new AbortController().signal, (ev) => emitted.push(ev));

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      event_type: 'College fest',
      date: '2026-12-23',
      budget: 50000,
      guests: 200,
    });

    expect(emitted.some((e) => e.type === 'handoff' && e.from === 'mastermind' && e.to === 'workhorse')).toBe(true);
    expect(emitted.some((e) => e.type === 'rejected' && e.agent === 'devils_advocate')).toBe(true);
    expect(emitted.some((e) => e.type === 'warning')).toBe(true);

    const final = emitted.find((e) => e.type === 'final');
    expect(final?.type).toBe('final');
    if (final?.type === 'final') {
      expect(final.plan.status).toBe('approved_with_warnings');
      expect(final.plan.schedule[0]?.owner).toBe('Ops Lead');
      expect(final.plan.review_log[0]?.stamp).toBe('open');
    }
  });

  it('throws a friendly PlanStreamError on 429 and truncated streams', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429 })));
    await expect(streamPlan(BRIEF, new AbortController().signal, () => {})).rejects.toThrow(PlanStreamError);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(sseBody([{ type: 'agent', agent: 'mastermind', message: 'Hi', round: 1 }]), { status: 200 })),
    );
    await expect(streamPlan(BRIEF, new AbortController().signal, () => {})).rejects.toThrow(/stopped before/i);
  });
});
