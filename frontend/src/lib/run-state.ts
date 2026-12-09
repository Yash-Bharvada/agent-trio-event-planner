import { AGENT_IDS, type AgentId, type Plan, type ServerEvent, type SpeakerId } from './types';

export type RunStatus = 'idle' | 'running' | 'done' | 'error';
export type CardState = 'idle' | 'working' | 'done' | 'rejected';

export interface TranscriptEntry {
  id: number;
  speaker: SpeakerId;
  round: number;
  text: string;
}

export interface Rejection {
  agent: AgentId;
  round: number;
  issue: string;
  resolution: string | null;
}

export interface Handoff {
  id: number;
  from: AgentId;
  to: AgentId;
  tone: 'standard' | 'alert';
}

export interface AgentCard {
  state: CardState;
  task: string;
}

export interface RunState {
  status: RunStatus;
  round: number;
  entries: TranscriptEntry[];
  cards: Record<AgentId, AgentCard>;
  activeAgent: AgentId | null;
  rejection: Rejection | null;
  warningNote: string | null;
  handoff: Handoff | null;
  glitchKey: number;
  burstKey: number;
  locked: boolean;
  plan: Plan | null;
  error: string | null;
  sequence: number;
}

export type RunAction =
  | { type: 'start' }
  | { type: 'event'; event: ServerEvent }
  | { type: 'fail'; message: string }
  | { type: 'reset' };

const IDLE_TASK = 'Waiting for the brief';

export function createInitialRunState(): RunState {
  const cards = Object.fromEntries(
    AGENT_IDS.map((id) => [id, { state: 'idle', task: IDLE_TASK } satisfies AgentCard]),
  ) as Record<AgentId, AgentCard>;

  return {
    status: 'idle',
    round: 1,
    entries: [],
    cards,
    activeAgent: null,
    rejection: null,
    warningNote: null,
    handoff: null,
    glitchKey: 0,
    burstKey: 0,
    locked: false,
    plan: null,
    error: null,
    sequence: 0,
  };
}

function settleCards(cards: Record<AgentId, AgentCard>, except: AgentId | null): Record<AgentId, AgentCard> {
  const next = { ...cards };
  for (const id of AGENT_IDS) {
    if (id !== except && next[id].state === 'working') next[id] = { ...next[id], state: 'done' };
  }
  return next;
}

function applyEvent(state: RunState, event: ServerEvent): RunState {
  if (state.status !== 'running') return state;
  const sequence = state.sequence + 1;

  switch (event.type) {
    case 'message': {
      const entry = { id: sequence, speaker: event.speaker, round: event.round, text: event.text };
      const base = {
        ...state,
        sequence,
        round: Math.max(state.round, event.round),
        entries: [...state.entries, entry],
      };
      if (event.speaker === 'system') return base;

      const speaker = event.speaker;
      return {
        ...base,
        activeAgent: speaker,
        cards: {
          ...settleCards(state.cards, speaker),
          [speaker]: { state: 'working', task: event.task ?? state.cards[speaker].task },
        },
      };
    }

    case 'handoff':
      return {
        ...state,
        sequence,
        activeAgent: null,
        cards: settleCards(state.cards, null),
        handoff: { id: sequence, from: event.from, to: event.to, tone: 'standard' },
      };

    case 'rejected':
      return {
        ...state,
        sequence,
        round: Math.max(state.round, event.round),
        activeAgent: null,
        rejection: { agent: event.agent, round: event.round, issue: event.issue, resolution: null },
        cards: { ...state.cards, [event.agent]: { ...state.cards[event.agent], state: 'rejected' } },
        handoff: { id: sequence, from: event.agent, to: 'workhorse', tone: 'alert' },
        glitchKey: state.glitchKey + 1,
      };

    case 'resolved': {
      if (!state.rejection) return { ...state, sequence };
      const agent = state.rejection.agent;
      return {
        ...state,
        sequence,
        warningNote: null,
        rejection: { ...state.rejection, resolution: event.note },
        cards: { ...state.cards, [agent]: { ...state.cards[agent], state: 'done' } },
      };
    }

    case 'warning': {
      const agent = state.rejection?.agent ?? 'devils_advocate';
      return {
        ...state,
        sequence,
        warningNote: event.note,
        cards: { ...state.cards, [agent]: { ...state.cards[agent], state: 'done' } },
      };
    }

    case 'final':
      return {
        ...state,
        sequence,
        status: 'done',
        plan: event.plan,
        locked: true,
        activeAgent: null,
        handoff: null,
        cards: settleCards(state.cards, null),
        burstKey: state.burstKey + 1,
      };

    case 'error':
      return { ...state, sequence, status: 'error', error: event.message, activeAgent: null };
  }
}

export function runReducer(state: RunState, action: RunAction): RunState {
  switch (action.type) {
    case 'start':
      return { ...createInitialRunState(), status: 'running' };
    case 'event':
      return applyEvent(state, action.event);
    case 'fail':
      return { ...state, status: 'error', error: action.message, activeAgent: null };
    case 'reset':
      return createInitialRunState();
  }
}
