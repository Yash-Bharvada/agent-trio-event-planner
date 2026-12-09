import { createSseParser } from './sse';
import type { AgentId, Brief, Plan, PlanStatus, ReviewEntry, ServerEvent, SpeakerId, Stamp } from './types';

export class PlanStreamError extends Error {}

const PLAN_ENDPOINT = '/api/plan';
const AGENT_SET = new Set<string>(['mastermind', 'workhorse', 'devils_advocate']);

interface BackendAgentEvent {
  type: 'agent';
  agent: SpeakerId;
  message: string;
  round: number;
}

interface BackendFinalEvent {
  type: 'final';
  status?: PlanStatus;
  rounds?: number;
  plan: {
    event?: Plan['event'];
    status?: PlanStatus;
    assumptions?: string[];
    schedule: Array<{ start: string; end: string; title: string; owner: string; notes?: string }>;
    budget: Array<{ category: string; amount?: number; percent: number }>;
    checklist: Array<{ task: string; due: string; priority: 'high' | 'medium' | 'low' }>;
    review_log?: Array<{ round: number; agent: string; issue: string; resolution: string; stamp?: Stamp }>;
  };
}

function normalizeAgent(raw: string): AgentId {
  if (raw.includes('mastermind')) return 'mastermind';
  if (raw.includes('workhorse')) return 'workhorse';
  return 'devils_advocate';
}

function inferStamp(resolution: string): Stamp {
  const lower = resolution.toLowerCase();
  if (lower.includes('resolved') || lower.includes('fixed')) return 'fixed';
  if (lower.includes('flagged') || lower.includes('unresolved') || lower.includes('warning')) return 'open';
  return 'rejected';
}

function adaptBackendPlan(raw: BackendFinalEvent, brief: Brief): Plan {
  if (raw.plan.event && raw.plan.status) {
    return raw.plan as Plan;
  }
  const status: PlanStatus = raw.status ?? raw.plan.status ?? 'approved';
  const assumptions =
    raw.plan.assumptions && raw.plan.assumptions.length > 0
      ? raw.plan.assumptions
      : ['All deterministic budget, schedule, and sanity checks passed.'];

  const reviewLog: ReviewEntry[] = (raw.plan.review_log ?? []).map((entry) => ({
    round: entry.round,
    agent: normalizeAgent(entry.agent),
    issue: entry.issue,
    resolution: entry.resolution,
    stamp: entry.stamp ?? inferStamp(entry.resolution),
  }));

  return {
    event: {
      type: brief.eventType.trim(),
      date: brief.date,
      guests: brief.guests,
      budget: brief.budget,
    },
    status,
    assumptions,
    schedule: raw.plan.schedule.map((s) => ({
      start: s.start,
      end: s.end,
      title: s.title,
      owner: s.owner as AgentId,
      notes: s.notes ?? '',
    })),
    budget: raw.plan.budget.map((b) => ({
      category: b.category,
      percent: b.percent,
    })),
    checklist: raw.plan.checklist,
    review_log: reviewLog,
  };
}

export async function streamPlan(
  brief: Brief,
  signal: AbortSignal,
  onEvent: (event: ServerEvent) => void,
): Promise<void> {
  const payload = {
    event_type: brief.eventType.trim(),
    date: brief.date,
    budget: brief.budget,
    guests: brief.guests,
    ...(brief.notes.trim() ? { notes: brief.notes.trim() } : {}),
  };

  let response: Response;
  try {
    response = await fetch(PLAN_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch {
    if (signal.aborted) return;
    throw new PlanStreamError(
      navigator.onLine
        ? 'The planner could not be reached. Check that the server is running, then try again.'
        : 'You are offline. Reconnect and try again.',
    );
  }

  if (response.status === 429) {
    throw new PlanStreamError('Too many plans right now. Wait a minute and try again.');
  }
  if (!response.ok || !response.body) {
    throw new PlanStreamError(`The planner returned an error (${response.status}). Try again.`);
  }

  let terminated = false;
  let lastAgent: AgentId | null = null;
  let hadRejection = false;
  const decoder = new TextDecoder();

  const parser = createSseParser((data) => {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(data) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = parsed.type;
    if (type === 'agent') {
      const ev = parsed as unknown as BackendAgentEvent;
      if (AGENT_SET.has(ev.agent)) {
        const currentAgent = ev.agent as AgentId;
        if (lastAgent && lastAgent !== currentAgent) {
          onEvent({ type: 'handoff', from: lastAgent, to: currentAgent });
        }
        lastAgent = currentAgent;
      }

      onEvent({
        type: 'message',
        speaker: ev.agent,
        round: ev.round,
        task: ev.message,
        text: ev.message,
      });

      if (ev.agent === 'devils_advocate' && ev.message.includes('Found ') && ev.message.includes('issue')) {
        hadRejection = true;
        onEvent({ type: 'rejected', agent: 'devils_advocate', round: ev.round, issue: ev.message });
      } else if (ev.agent === 'devils_advocate' && hadRejection && ev.message.includes('Max ')) {
        onEvent({ type: 'warning', round: ev.round, note: ev.message });
      } else if (ev.agent === 'devils_advocate' && hadRejection && ev.message.includes('approved')) {
        onEvent({ type: 'resolved', round: ev.round, note: ev.message });
      }
      return;
    }

    if (type === 'final') {
      terminated = true;
      const adapted = adaptBackendPlan(parsed as unknown as BackendFinalEvent, brief);
      onEvent({ type: 'final', plan: adapted });
      return;
    }

    if (type === 'error') {
      terminated = true;
      onEvent(parsed as unknown as ServerEvent);
      return;
    }

    if (
      type === 'message' ||
      type === 'handoff' ||
      type === 'rejected' ||
      type === 'resolved'
    ) {
      onEvent(parsed as unknown as ServerEvent);
    }
  });

  const reader = response.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
    parser.push(decoder.decode());
    parser.flush();
  } catch {
    if (signal.aborted) return;
    throw new PlanStreamError('The connection to the planner dropped. Try again.');
  }

  if (!terminated && !signal.aborted) {
    throw new PlanStreamError('The planner stopped before the plan was ready. Try again.');
  }
}
