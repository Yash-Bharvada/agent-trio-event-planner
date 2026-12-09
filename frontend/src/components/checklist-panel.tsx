import { Checkbox } from '@/components/ui/checkbox';
import { useChecklist } from '@/hooks/use-checklist';
import { PRIORITIES, type ChecklistItem } from '@/lib/types';
import { Panel } from './panel';

const RING_RADIUS = 15.9155;

interface ChecklistPanelProps {
  items: ChecklistItem[];
  className?: string;
}

export function ChecklistPanel({ items, className }: ChecklistPanelProps) {
  const { completed, setItemDone } = useChecklist();
  const doneCount = items.filter((_, index) => completed.includes(index)).length;
  const percent = items.length === 0 ? 0 : Math.round((doneCount / items.length) * 100);

  return (
    <Panel id="checklist-title" kicker="Before the day" title="Checklist" className={className}>
      <div className="mb-6 flex items-center gap-5">
        <svg viewBox="0 0 36 36" aria-hidden="true" className="size-20 shrink-0 -rotate-90">
          <circle cx="18" cy="18" r={RING_RADIUS} fill="none" strokeWidth={3.2} className="stroke-hairline" />
          <circle
            cx="18"
            cy="18"
            r={RING_RADIUS}
            fill="none"
            strokeWidth={3.2}
            strokeLinecap="round"
            pathLength={100}
            className="stroke-workhorse transition-[stroke-dasharray] duration-500"
            style={{ strokeDasharray: `${percent} ${100 - percent}` }}
          />
        </svg>
        <p className="text-base" aria-live="polite">
          {doneCount} of {items.length} done
        </p>
      </div>

      <div className="grid gap-5">
        {PRIORITIES.map((priority) => {
          const groupItems = items
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => item.priority === priority);
          if (groupItems.length === 0) return null;
          return (
            <section key={priority} aria-labelledby={`priority-${priority}`}>
              <h4 id={`priority-${priority}`} className="mono-label">
                {priority} priority
              </h4>
              <ul className="mt-2 grid gap-1">
                {groupItems.map(({ item, index }) => (
                  <li key={item.task} className="flex items-center gap-3 rounded-sm px-1 py-1.5 hover:bg-foreground/[0.03]">
                    <Checkbox
                      id={`check-${index}`}
                      checked={completed.includes(index)}
                      onCheckedChange={(checked) => setItemDone(index, checked === true)}
                      className="size-5 border-border data-[state=checked]:border-workhorse data-[state=checked]:bg-workhorse data-[state=checked]:text-background"
                    />
                    <label htmlFor={`check-${index}`} className="flex-1 cursor-pointer text-[0.95rem]">
                      {item.task}
                    </label>
                    <span className="font-mono text-xs text-muted-foreground">{item.due}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Panel>
  );
}
