import type { Rejection } from '@/lib/run-state';
import { cn } from '@/lib/utils';

interface RejectCalloutProps {
  rejection: Rejection;
  warningNote?: string | null;
}

export function RejectCallout({ rejection, warningNote }: RejectCalloutProps) {
  const resolved = rejection.resolution !== null;
  const hasWarning = !resolved && Boolean(warningNote);

  const toneBorder = resolved
    ? 'border-workhorse/60 bg-workhorse/10'
    : hasWarning
      ? 'border-mastermind/60 bg-mastermind/10'
      : 'border-advocate/60 bg-advocate/10';

  const toneLabel = resolved
    ? 'text-workhorse'
    : hasWarning
      ? 'text-mastermind'
      : 'text-advocate';

  const title = resolved
    ? `Resolved in round ${rejection.round + 1}`
    : hasWarning
      ? 'Max rounds reached — warnings attached'
      : "Devil's Advocate requested revision";

  return (
    <section role="status" aria-labelledby="reject-title" className={cn('grid gap-1.5 rounded-lg border p-4', toneBorder)}>
      <h3 id="reject-title" className={cn('mono-label', toneLabel)}>
        {title}
      </h3>
      <p className="text-foreground">{rejection.issue}</p>
      {resolved && <p className="text-sm text-muted-foreground">Fix: {rejection.resolution}</p>}
      {hasWarning && <p className="text-sm text-muted-foreground">Note: {warningNote}</p>}
    </section>
  );
}
