import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { MAX_ROUNDS, type AgentId } from '@/lib/types';
import type { RunState } from '@/lib/run-state';
import { SceneStage } from '@/scene/scene-stage';
import { AgentCards } from './agent-cards';
import { RejectCallout } from './reject-callout';
import { Transcript } from './transcript';

const STATUS_NOTE: Record<RunState['status'], string> = {
  idle: 'Brief the trio on the form to start a run.',
  running: 'The trio is working. Messages stream into the transcript.',
  done: 'The plan is verified. Open the result to review it.',
  error: 'The run stopped. Adjust the brief or check the connection, then try again.',
};

interface AgentRoomProps {
  state: RunState;
  active: boolean;
  onCancel: () => void;
  onOpenResult: () => void;
}

export function AgentRoom({ state, active, onCancel, onOpenResult }: AgentRoomProps) {
  const isIdle = state.status === 'idle';
  const percent = state.status === 'done' ? 100 : Math.round(((state.round - 0.5) / MAX_ROUNDS) * 100);
  const heading = isIdle ? 'No run yet' : `Round ${state.round} of ${MAX_ROUNDS}`;

  return (
    <div className="mx-auto grid max-w-6xl gap-5 px-5 pt-6 pb-20 md:px-14 md:pt-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mono-label">Agent room · {state.status === 'running' ? 'live' : state.status}</p>
          <h2 id="room-heading" tabIndex={-1} className="mt-2 font-display text-5xl leading-none outline-none md:text-6xl">
            {heading}
          </h2>
        </div>
        {!isIdle && (
          <Button variant="outline" onClick={onCancel}>
            {state.status === 'running' ? 'Cancel run' : 'Back to brief'}
          </Button>
        )}
      </header>

      {isIdle ? (
        <p className="text-muted-foreground">{STATUS_NOTE.idle}</p>
      ) : (
        <>
          <Progress value={percent} aria-label="Run progress" className="h-1.5 bg-muted" />

          <div
            aria-hidden="true"
            className="relative h-[clamp(240px,42vh,420px)] overflow-hidden rounded-lg border border-border md:h-[clamp(300px,46vh,460px)]"
          >
            <SceneStage
              paused={!active}
              className="pointer-events-none"
              activeAgent={state.activeAgent}
              locked={state.locked}
              handoff={state.handoff}
              glitchKey={state.glitchKey}
              burstKey={state.burstKey}
            />
          </div>

          {state.rejection && <RejectCallout rejection={state.rejection} warningNote={state.warningNote} />}

          <AgentCards cards={state.cards} />
          <Transcript entries={state.entries} running={state.status === 'running'} />

          {state.status === 'error' && state.error && (
            <p role="alert" className="rounded-md border border-advocate/60 bg-advocate/10 p-4 text-advocate">
              {state.error}
            </p>
          )}

          <footer className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground">{STATUS_NOTE[state.status]}</p>
            <Button onClick={onOpenResult} disabled={state.plan === null} size="lg">
              View result
            </Button>
          </footer>
        </>
      )}
    </div>
  );
}

export type { AgentId };
