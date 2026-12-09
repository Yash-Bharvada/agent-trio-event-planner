import { Panel } from './panel';
import { SPEAKER_NAME, type ScheduleItem } from '@/lib/types';

interface SchedulePanelProps {
  schedule: ScheduleItem[];
  className?: string;
}

export function SchedulePanel({ schedule, className }: SchedulePanelProps) {
  return (
    <Panel id="schedule-title" kicker="Run of show" title="Schedule" className={className}>
      <div className="max-h-[34rem] overflow-y-auto pr-2 pl-3">
        <ol className="grid gap-5 border-l border-border pl-7">
          {schedule.map((item, index) => (
            <li key={`${item.start}-${item.title}`} className="relative">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-[1.9rem] size-3 rounded-full border-2 border-primary bg-background"
              />
              <p className="mono-label">
                {item.start} – {item.end} · {String(index + 1).padStart(2, '0')}
              </p>
              <h4 className="mt-1 text-lg font-semibold">{item.title}</h4>
              <p className="text-sm text-muted-foreground">
                {item.notes ? `${item.notes} · ` : ''}
                <span className="font-mono text-xs text-foreground">
                  {(SPEAKER_NAME as Record<string, string>)[item.owner] ?? item.owner}
                </span>
              </p>
            </li>
          ))}
        </ol>
      </div>
    </Panel>
  );
}
