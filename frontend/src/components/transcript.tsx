import { useEffect, useRef } from 'react';
import { SPEAKER_TEXT } from '@/data/agents';
import { trackSpotlight } from '@/lib/spotlight';
import type { TranscriptEntry } from '@/lib/run-state';
import { SPEAKER_NAME } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Typewriter } from './typewriter';

interface TranscriptProps {
  entries: TranscriptEntry[];
  running: boolean;
}

export function Transcript({ entries, running }: TranscriptProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const latest = entries[entries.length - 1];

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [entries.length]);

  return (
    <section
      aria-labelledby="transcript-title"
      onPointerMove={trackSpotlight}
      className="spotlight glass-panel p-5"
    >
      <h3 id="transcript-title" className="mono-label">
        Transcript
      </h3>
      <ol
        ref={listRef}
        role="log"
        aria-live="off"
        aria-label="Agent transcript"
        className="mt-3 max-h-64 overflow-y-auto font-mono text-[0.8125rem] leading-relaxed"
      >
        {entries.map((entry, index) => (
          <li
            key={entry.id}
            className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b border-dashed border-border py-2 last:border-b-0"
          >
            <span className={cn('font-medium tracking-wide', SPEAKER_TEXT[entry.speaker])}>
              {SPEAKER_NAME[entry.speaker]}
            </span>
            <span className="text-foreground">
              <Typewriter text={entry.text} enabled={running && index === entries.length - 1} />
            </span>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {latest ? `${SPEAKER_NAME[latest.speaker]}: ${latest.text}` : ''}
      </p>
    </section>
  );
}
