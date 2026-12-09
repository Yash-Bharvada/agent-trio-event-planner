import { motion, useReducedMotion } from 'motion/react';
import { AGENT_IDS } from '@/lib/types';
import { AGENT_STYLE } from '@/data/agents';
import { cn } from '@/lib/utils';

const ORBIT_SECONDS = { mastermind: 26, workhorse: 34, devils_advocate: 20 } as const;
const ORBIT_SIZE = { mastermind: 'size-[72%]', workhorse: 'size-[52%]', devils_advocate: 'size-[86%]' } as const;
const ORBIT_START = { mastermind: 0, workhorse: 120, devils_advocate: 240 } as const;

/** CSS-only stand-in for the 3D scene. Purely decorative, so it is hidden from assistive technology. */
export function SceneFallback({ className }: { className?: string }) {
  const reduced = useReducedMotion();

  return (
    <div aria-hidden="true" className={cn('relative grid size-full place-items-center overflow-hidden', className)}>
      <div className="size-[34%] rounded-full border border-primary/40 bg-primary/5" />
      {AGENT_IDS.map((id) => (
        <motion.div
          key={id}
          initial={{ rotate: ORBIT_START[id] }}
          animate={reduced ? undefined : { rotate: ORBIT_START[id] + 360 }}
          transition={{ duration: ORBIT_SECONDS[id], repeat: Infinity, ease: 'linear' }}
          className={cn('absolute inset-0 m-auto', ORBIT_SIZE[id])}
        >
          <span className={cn('absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2', AGENT_STYLE[id].glyph)} />
        </motion.div>
      ))}
    </div>
  );
}
