import { cn } from '@/lib/utils';
import type { PlanStatus } from '@/lib/types';

const STATUS_COPY: Record<PlanStatus, { label: string; border: string; accent: string }> = {
  approved: { label: 'Approved', border: 'border-workhorse', accent: 'text-workhorse' },
  approved_with_warnings: { label: 'Approved with warnings', border: 'border-mastermind', accent: 'text-mastermind' },
  rejected: { label: 'Not approved', border: 'border-advocate', accent: 'text-advocate' },
};

interface StatusBannerProps {
  status: PlanStatus;
  assumptions: string[];
}

export function StatusBanner({ status, assumptions }: StatusBannerProps) {
  const copy = STATUS_COPY[status];

  return (
    <section aria-labelledby="status-title" className={cn('glass-panel p-5', copy.border)}>
      <p className="mono-label">Status</p>
      <h3 id="status-title" className={cn('mt-1 font-display text-3xl leading-tight', copy.accent)}>
        {copy.label}
      </h3>
      <p className="mono-label mt-4">Assumptions and warnings</p>
      <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
        {assumptions.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
