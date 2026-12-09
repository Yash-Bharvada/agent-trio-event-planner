import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { trackSpotlight } from '@/lib/spotlight';
import { cn } from '@/lib/utils';

interface PanelProps {
  id: string;
  kicker: string;
  title: string;
  className?: string;
  children: ReactNode;
}

export function Panel({ id, kicker, title, className, children }: PanelProps) {
  const reduced = useReducedMotion();

  return (
    <motion.section
      aria-labelledby={id}
      onPointerMove={trackSpotlight}
      initial={reduced ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.7, ease: [0.2, 0.7, 0.2, 1] }}
      className={cn('spotlight glass-panel p-6 md:p-7', className)}
    >
      <p className="mono-label">{kicker}</p>
      <h3 id={id} className="mt-2 mb-5 font-display text-4xl leading-tight md:text-5xl">
        {title}
      </h3>
      {children}
    </motion.section>
  );
}
