export type PlanSource = 'demo' | 'api';

/** The app connects to the real /api/plan backend by default; pass `?planner=demo` for the scripted demo. */
export const PLANNER_SOURCE: PlanSource =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('planner') === 'demo'
    ? 'demo'
    : 'api';
