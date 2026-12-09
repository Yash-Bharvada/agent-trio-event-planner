import { cn } from '@/lib/utils';
import { SPEAKER_NAME, type ReviewEntry, type Stamp } from '@/lib/types';
import { Panel } from './panel';

const STAMP: Record<Stamp, { label: string; tone: string }> = {
  rejected: { label: 'REJECTED', tone: 'text-advocate' },
  fixed: { label: 'FIXED', tone: 'text-workhorse' },
  open: { label: 'OPEN', tone: 'text-mastermind' },
};

interface ReviewDossierProps {
  entries: ReviewEntry[];
  className?: string;
}

export function ReviewDossier({ entries, className }: ReviewDossierProps) {
  return (
    <Panel id="dossier-title" kicker="Case file · review log" title="Devil's Advocate, round by round" className={className}>
      {entries.length === 0 ? (
        <p className="rounded-md border border-border bg-background/60 p-4 text-sm text-muted-foreground">
          Approved on the first pass — zero issues flagged by Devil&apos;s Advocate or deterministic validators.
        </p>
      ) : (
        <ol className="grid max-h-[34rem] gap-3 overflow-y-auto pr-2">
          {entries.map((entry, index) => (
            <li
              key={`${entry.round}-${entry.agent}-${index}`}
              className="relative grid gap-1.5 rounded-md border border-border bg-background/60 p-4 pr-28"
            >
              <span
                className={cn(
                  'absolute top-4 right-4 -rotate-4 rounded-md border-[1.5px] border-current px-2 py-0.5 font-mono text-xs tracking-[0.16em]',
                  STAMP[entry.stamp].tone,
                )}
              >
                {STAMP[entry.stamp].label}
              </span>
              <p className="mono-label">
                Round {entry.round} · {(SPEAKER_NAME as Record<string, string>)[entry.agent] ?? entry.agent}
              </p>
              <p className="text-base">{entry.issue}</p>
              <p className="text-sm text-muted-foreground">→ {entry.resolution}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
