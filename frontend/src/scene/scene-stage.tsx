import { lazy, Suspense, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useDeferredMount } from '@/hooks/use-deferred-mount';
import { canRenderWebGL, isLowPowerDevice } from '@/lib/support';
import type { Handoff } from '@/lib/run-state';
import type { AgentId } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SceneFallback } from './scene-fallback';

const AgentScene = lazy(() => import('./agent-scene'));

interface SceneStageProps {
  paused: boolean;
  className?: string;
  activeAgent?: AgentId | null;
  locked?: boolean;
  handoff?: Handoff | null;
  glitchKey?: number;
  burstKey?: number;
}

/** Chooses the three.js scene or the static CSS fallback (no WebGL, low-power device, reduced motion). */
export function SceneStage({
  paused,
  className,
  activeAgent = null,
  locked = false,
  handoff = null,
  glitchKey = 0,
  burstKey = 0,
}: SceneStageProps) {
  const reduced = useReducedMotion();
  const deferredReady = useDeferredMount();
  const [webgl] = useState(() => canRenderWebGL() && !isLowPowerDevice());
  const use3D = webgl && deferredReady && !reduced;

  return (
    <div className={cn('relative size-full', className)}>
      {use3D ? (
        <Suspense fallback={<SceneFallback />}>
          <AgentScene
            paused={paused}
            activeAgent={activeAgent}
            locked={locked}
            handoff={handoff}
            glitchKey={glitchKey}
            burstKey={burstKey}
          />
        </Suspense>
      ) : (
        <SceneFallback />
      )}
    </div>
  );
}
