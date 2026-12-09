import { AGENT_STYLE } from '@/data/agents';
import { trackSpotlight } from '@/lib/spotlight';
import type { AgentCard, CardState } from '@/lib/run-state';
import { AGENT_IDS, SPEAKER_NAME, type AgentId } from '@/lib/types';
import { cn } from '@/lib/utils';

const STATE_LABEL: Record<CardState, string> = {
  idle: 'Idle',
  working: 'Working',
  done: 'Done',
  rejected: 'Sent back',
};

const STATE_TONE: Record<CardState, string> = {
  idle: 'border-border text-muted-foreground',
  working: 'border-primary text-foreground',
  done: 'border-border text-foreground',
  rejected: 'border-advocate text-advocate',
};

interface AgentCardsProps {
  cards: Record<AgentId, AgentCard>;
}

export function AgentCards({ cards }: AgentCardsProps) {
  return (
    <ul className="grid gap-3 md:grid-cols-3" aria-label="Agent status">
      {AGENT_IDS.map((id) => {
        const card = cards[id];
        const style = AGENT_STYLE[id];
        return (
          <li
            key={id}
            data-state={card.state}
            onPointerMove={trackSpotlight}
            className={cn(
              'spotlight glass-panel grid gap-3 p-5 transition-colors duration-500',
              card.state === 'working' && style.border,
            )}
          >
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className={cn('mt-1 shrink-0', style.glyph)} />
              <div>
                <h3 className="text-lg font-semibold">{SPEAKER_NAME[id]}</h3>
                <p className="text-sm text-muted-foreground">{style.personality}</p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[0.8125rem] leading-snug text-muted-foreground">{card.task}</p>
              <span
                className={cn(
                  'shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-xs tracking-wider uppercase',
                  STATE_TONE[card.state],
                )}
              >
                {STATE_LABEL[card.state]}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
