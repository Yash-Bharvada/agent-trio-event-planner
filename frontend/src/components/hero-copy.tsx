import { motion, useReducedMotion } from 'motion/react';
import { AGENT_STYLE } from '@/data/agents';
import { cn } from '@/lib/utils';

const HEADLINE = [
  { text: 'Three' },
  { text: 'minds.' },
  { text: 'One' },
  { text: 'flawless', accent: true },
  { text: 'event.' },
];

const LEGEND = [
  { agent: 'mastermind', label: 'Mastermind plans' },
  { agent: 'workhorse', label: 'Workhorse builds' },
  { agent: 'devils_advocate', label: 'Devil\'s Advocate attacks' },
] as const;

export function HeroCopy() {
  const reduced = useReducedMotion();

  return (
    <div className="max-w-xl">
      <p className="mono-label">Mission control · event core online</p>
      <h1 className="mt-3 mb-6 font-display text-[clamp(3.25rem,9vw,7.5rem)] leading-[0.92] tracking-[-0.025em]">
        {HEADLINE.map((word, index) => (
          <motion.span
            key={word.text}
            initial={reduced ? false : { opacity: 0, y: '0.45em' }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.15 + index * 0.09, ease: [0.2, 0.7, 0.1, 1] }}
            className={cn('inline-block pr-[0.22em]', 'accent' in word && 'text-primary italic')}
          >
            {word.text}
          </motion.span>
        ))}
      </h1>
      <p className="mb-6 max-w-[44ch] text-lg text-muted-foreground">
        Describe your event. Mastermind plans it, Workhorse builds it, and Devil&apos;s Advocate tries to break it before
        you see a single line item.
      </p>
      <ul className="flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground" aria-label="The three agents">
        {LEGEND.map((item) => (
          <li key={item.agent} className="flex items-center gap-2.5">
            <span aria-hidden="true" className={cn('shrink-0', AGENT_STYLE[item.agent].glyph)} />
            {item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
