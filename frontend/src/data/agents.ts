import type { AgentId, SpeakerId } from '@/lib/types';

interface AgentStyle {
  personality: string;
  text: string;
  border: string;
  glyph: string;
}

/** Each agent has its own shape as well as color, so meaning never depends on hue alone. */
export const AGENT_STYLE: Record<AgentId, AgentStyle> = {
  mastermind: {
    personality: 'Plans zones, budget and run-of-show.',
    text: 'text-mastermind',
    border: 'border-mastermind',
    glyph: 'size-5 rounded-full border-[3px] border-mastermind bg-background',
  },
  workhorse: {
    personality: 'Books vendors and makes it real.',
    text: 'text-workhorse',
    border: 'border-workhorse',
    glyph: 'size-5 rounded-full bg-workhorse',
  },
  devils_advocate: {
    personality: 'Attacks every assumption until it holds.',
    text: 'text-advocate',
    border: 'border-advocate',
    glyph: 'size-5 bg-advocate [clip-path:polygon(50%_0%,90%_25%,100%_65%,70%_100%,30%_100%,0%_65%,10%_25%)]',
  },
};

export const SPEAKER_TEXT: Record<SpeakerId, string> = {
  mastermind: 'text-mastermind',
  workhorse: 'text-workhorse',
  devils_advocate: 'text-advocate',
  system: 'text-muted-foreground',
};

/** Tints of the palette for the budget donut and legend swatches. */
export const SEGMENT_COLORS = [
  'oklch(0.82 0.15 75)',
  'oklch(0.85 0.12 170)',
  'oklch(0.7 0.19 35)',
  'oklch(0.76 0.015 80)',
  'oklch(0.56 0.02 70)',
  'oklch(0.4 0.02 70)',
] as const;
