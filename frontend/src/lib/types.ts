export const AGENT_IDS = ['mastermind', 'workhorse', 'devils_advocate'] as const;
export type AgentId = (typeof AGENT_IDS)[number];
export type SpeakerId = AgentId | 'system';

export const SPEAKER_NAME: Record<SpeakerId, string> = {
  mastermind: 'Mastermind',
  workhorse: 'Workhorse',
  devils_advocate: "Devil's Advocate",
  system: 'System',
};

export const MAX_ROUNDS = 2;

export interface Brief {
  eventType: string;
  date: string;
  budget: number;
  guests: number;
  notes: string;
}

export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Stamp = 'rejected' | 'fixed' | 'open';
export type PlanStatus = 'approved' | 'approved_with_warnings' | 'rejected';

export interface ScheduleItem {
  start: string;
  end: string;
  title: string;
  owner: AgentId;
  notes: string;
}

export interface BudgetLine {
  category: string;
  percent: number;
}

export interface ChecklistItem {
  task: string;
  due: string;
  priority: Priority;
}

export interface ReviewEntry {
  round: number;
  agent: AgentId;
  issue: string;
  resolution: string;
  stamp: Stamp;
}

export interface Plan {
  event: { type: string; date: string; guests: number; budget: number };
  status: PlanStatus;
  assumptions: string[];
  schedule: ScheduleItem[];
  budget: BudgetLine[];
  checklist: ChecklistItem[];
  review_log: ReviewEntry[];
}

/**
 * Events streamed from the planner, one JSON object per SSE `data:` line.
 * The demo source emits the same shapes, so the UI never branches on the source.
 */
export type ServerEvent =
  | { type: 'message'; speaker: SpeakerId; round: number; task?: string; text: string }
  | { type: 'handoff'; from: AgentId; to: AgentId }
  | { type: 'rejected'; agent: AgentId; round: number; issue: string }
  | { type: 'resolved'; round: number; note: string }
  | { type: 'warning'; round: number; note: string }
  | { type: 'final'; plan: Plan }
  | { type: 'error'; message: string };
