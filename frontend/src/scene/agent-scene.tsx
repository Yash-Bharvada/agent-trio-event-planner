import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { Handoff } from '@/lib/run-state';
import type { AgentId } from '@/lib/types';
import { AgentSceneGraph, type SceneInput } from './agent-scene-graph';

export interface AgentSceneProps {
  paused: boolean;
  activeAgent: AgentId | null;
  locked: boolean;
  handoff: Handoff | null;
  glitchKey: number;
  burstKey: number;
}

const AMBIENT_PARTICLES_DESKTOP = 520;
const AMBIENT_PARTICLES_MOBILE = 180;

/** Default export so the three.js bundle loads lazily, after the first paint. */
export default function AgentScene({ paused, activeAgent, locked, handoff, glitchKey, burstKey }: AgentSceneProps) {
  const [graph] = useState(
    () =>
      new AgentSceneGraph(
        window.matchMedia('(max-width: 640px)').matches ? AMBIENT_PARTICLES_MOBILE : AMBIENT_PARTICLES_DESKTOP,
      ),
  );

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      graph.pointerTarget.x = (event.clientX / window.innerWidth) * 2 - 1;
      graph.pointerTarget.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', handlePointer, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointer);
  }, [graph]);

  return (
    <Canvas
      frameloop={paused ? 'never' : 'always'}
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 7.5], fov: 42 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
    >
      <SceneLoop graph={graph} activeAgent={activeAgent} locked={locked} handoff={handoff} glitchKey={glitchKey} burstKey={burstKey} />
    </Canvas>
  );
}

interface SceneLoopProps {
  graph: AgentSceneGraph;
  activeAgent: AgentId | null;
  locked: boolean;
  handoff: Handoff | null;
  glitchKey: number;
  burstKey: number;
}

function SceneLoop({ graph, activeAgent, locked, handoff, glitchKey, burstKey }: SceneLoopProps) {
  const input = useRef<SceneInput>({ activeAgent, locked });

  useEffect(() => {
    input.current = { activeAgent, locked };
  }, [activeAgent, locked]);

  useEffect(() => {
    if (handoff) graph.sendPacket(handoff);
  }, [graph, handoff]);

  useEffect(() => {
    if (glitchKey > 0) graph.glitch();
  }, [graph, glitchKey]);

  useEffect(() => {
    if (burstKey > 0) graph.burst();
  }, [graph, burstKey]);

  useFrame((_, deltaSeconds) => {
    graph.update(Math.min(deltaSeconds, 0.05), input.current);
  });

  return <primitive object={graph.root} />;
}
