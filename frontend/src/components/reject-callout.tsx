import type { Rejection } from '@/lib/run-state';
import { cn } from '@/lib/utils';

interface RejectCalloutProps {
  rejection: Rejection;
}

export function RejectCallout({ rejection }: RejectCalloutProps) {
  const resolved = rejection.resolution !== null;

  return (
    <section
      role="status"
      aria-labelledby="reject-title"
      className={cn(
        'grid gap-1.5 rounded-lg border p-4',
        resolved ? 'border-workhorse/60 bg-workhorse/10' : 'border-advocate/60 bg-advocate/10',
      )}
    >
      <h3 id="reject-title" className={cn('mono-label', resolved ? 'text-workhorse' : 'text-advocate')}>
        {resolved ? `Resolved in round ${rejection.round + 1}` : "Devil's Advocate rejected"}
      </h3>
      <p className="text-foreground">{rejection.issue}</p>
      {resolved && <p className="text-muted-foreground">Fix: {rejection.resolution}</p>}
    </section>
  );
}
