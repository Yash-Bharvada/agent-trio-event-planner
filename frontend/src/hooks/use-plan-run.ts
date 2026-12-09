import { useCallback, useEffect, useReducer, useRef } from 'react';
import { streamDemoPlan } from '@/lib/demo-stream';
import { streamPlan } from '@/lib/plan-stream';
import { createInitialRunState, runReducer } from '@/lib/run-state';
import type { PlanSource } from '@/lib/planner-source';
import type { Brief, ServerEvent } from '@/lib/types';

/**
 * Owns one planning run. Streaming state is a reducer, not a cached request, so it lives here
 * rather than in SWR; SWR caches responses, and a live event stream has no response to cache.
 */
export function usePlanRun(source: PlanSource) {
  const [state, dispatch] = useReducer(runReducer, undefined, createInitialRunState);
  const controllerRef = useRef<AbortController | null>(null);

  const start = useCallback(
    (brief: Brief) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      dispatch({ type: 'start' });

      const run = source === 'demo' ? streamDemoPlan : streamPlan;
      const forward = (event: ServerEvent) => {
        if (!controller.signal.aborted) dispatch({ type: 'event', event });
      };

      run(brief, controller.signal, forward).catch((error: unknown) => {
        if (controller.signal.aborted) return;
        dispatch({
          type: 'fail',
          message: error instanceof Error ? error.message : 'Something went wrong. Try again.',
        });
      });
    },
    [source],
  );

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: 'reset' });
  }, []);

  useEffect(() => () => controllerRef.current?.abort(), []);

  return { state, start, reset };
}
