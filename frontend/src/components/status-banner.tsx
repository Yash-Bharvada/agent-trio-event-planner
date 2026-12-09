import { cn } from '@/lib/utils';
import type { PlanStatus } from '@/lib/types';

const STATUS_COPY: Record<PlanStatus, { label: string; border: string; accent: string; badgeBg: string }> = {
  approved: {
    label: 'Approved',
    border: 'border-workhorse/50',
    accent: 'text-workhorse',
    badgeBg: 'bg-workhorse/10 border-workhorse/40',
  },
  approved_with_warnings: {
    label: 'Approved with warnings',
    border: 'border-mastermind/50',
    accent: 'text-mastermind',
    badgeBg: 'bg-mastermind/10 border-mastermind/40',
  },
  rejected: {
    label: 'Not approved',
    border: 'border-advocate/50',
    accent: 'text-advocate',
    badgeBg: 'bg-advocate/10 border-advocate/40',
  },
};

export function StatusPill({ status }: { status: PlanStatus }) {
  const copy = STATUS_COPY[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-xs uppercase tracking-[0.14em]',
        copy.badgeBg,
        copy.accent,
      )}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-current" />
      {copy.label}
    </span>
  );
}

interface StatusBannerProps {
  status: PlanStatus;
  assumptions: string[];
}

export function StatusBanner({ status, assumptions }: StatusBannerProps) {
  const copy = STATUS_COPY[status];
  const warnings = assumptions.filter((a) => a.toLowerCase().startsWith('warning'));
  const notes = assumptions.filter((a) => !a.toLowerCase().startsWith('warning'));

  return (
    <section aria-labelledby="status-title" className={cn('glass-panel p-5 md:p-6', copy.border)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="mono-label">Verification notes</p>
          <h3 id="status-title" className={cn('mt-1 font-display text-2xl leading-tight', copy.accent)}>
            {copy.label} · {warnings.length} warning{warnings.length === 1 ? '' : 's'}, {notes.length} assumption
            {notes.length === 1 ? '' : 's'}
          </h3>
        </div>
        <StatusPill status={status} />
      </div>

      <div className="mt-4 grid max-h-56 gap-4 overflow-y-auto pr-2 md:grid-cols-2">
        {notes.length > 0 && (
          <div>
            <p className="mono-label mb-2">Assumptions</p>
            <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
              {notes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        {warnings.length > 0 && (
          <div>
            <p className="mono-label mb-2 text-mastermind">Warnings</p>
            <ul className="grid list-disc gap-1.5 pl-5 text-sm text-foreground/90">
              {warnings.map((item) => (
                <li key={item}>{item.replace(/^Warning\s*(\([^)]+\))?:\s*/i, '$1 ')}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
