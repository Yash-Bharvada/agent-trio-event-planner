import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { planToJson, planToText } from '@/lib/export';
import type { Plan } from '@/lib/types';
import { cn } from '@/lib/utils';

interface ResultActionsProps {
  plan: Plan;
  onPlanAgain: () => void;
  className?: string;
}

export function ResultActions({ plan, onPlanAgain, className }: ResultActionsProps) {
  const [message, setMessage] = useState('');

  const copyAsText = async () => {
    try {
      await navigator.clipboard.writeText(planToText(plan));
      setMessage('Plan copied as text.');
    } catch {
      setMessage('Copy is blocked in this browser. Select the plan text manually.');
    }
  };

  const downloadJson = () => {
    const url = URL.createObjectURL(new Blob([planToJson(plan)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agent-trio-plan.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setMessage('Plan JSON downloaded.');
  };

  return (
    <section
      aria-labelledby="actions-title"
      className={cn('glass-panel flex flex-wrap items-center justify-between gap-4 p-5', className)}
    >
      <h3 id="actions-title" className="sr-only">
        Export and next steps
      </h3>
      <div className="flex flex-wrap gap-3">
        <Button onClick={copyAsText}>Copy as text</Button>
        <Button variant="outline" onClick={downloadJson}>
          Download JSON
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          Print
        </Button>
        <Button variant="ghost" onClick={onPlanAgain}>
          Plan another event
        </Button>
      </div>
      <p role="status" className="min-h-5 text-sm text-muted-foreground">
        {message}
      </p>
    </section>
  );
}
