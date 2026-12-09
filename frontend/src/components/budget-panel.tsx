import { useRef } from 'react';
import { useInView, useReducedMotion } from 'motion/react';
import { SEGMENT_COLORS } from '@/data/agents';
import { formatCompactINR, formatINR, type BudgetAmount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CountUp } from './count-up';
import { Panel } from './panel';

const RING_RADIUS = 15.9155;

interface BudgetPanelProps {
  rows: BudgetAmount[];
  total: number;
  guests: number;
  className?: string;
}

export function BudgetPanel({ rows, total, guests, className }: BudgetPanelProps) {
  const sum = rows.reduce((accumulated, row) => accumulated + row.amount, 0);
  const verified = sum === total;
  const perGuest = Math.round(total / guests);

  return (
    <Panel id="budget-title" kicker="Money" title="Budget" className={className}>
      <div className="grid items-center gap-6 sm:grid-cols-[auto_minmax(0,1fr)]">
        <Donut rows={rows} total={total} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
          <caption className="sr-only">Budget by category, share and amount</caption>
          <thead>
            <tr className="font-mono text-xs tracking-[0.12em] text-muted-foreground uppercase">
              <th scope="col" className="py-2 text-left font-normal">Category</th>
              <th scope="col" className="py-2 text-right font-normal">Share</th>
              <th scope="col" className="py-2 text-right font-normal">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.category} className="border-t border-border">
                <th scope="row" className="py-2.5 text-left font-normal">
                  <span
                    aria-hidden="true"
                    className="mr-2.5 inline-block size-2.5 rounded-sm align-middle"
                    style={{ background: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}
                  />
                  {row.category}
                </th>
                <td className="py-2.5 text-right font-mono tabular-nums">{row.percent}%</td>
                <td className="py-2.5 text-right font-mono tabular-nums">{formatINR(row.amount)}</td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>

      <p className="mt-5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>Total verified</span>
        <span
          className={cn(
            'rounded-full border px-3 py-1 font-mono text-[0.8125rem]',
            verified ? 'border-workhorse text-workhorse' : 'border-advocate text-advocate',
          )}
        >
          {verified ? `Sum matches ${formatINR(total)}` : 'Sum does not match budget'}
        </span>
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        Per guest:{' '}
        <strong className="font-mono font-medium text-foreground">
          <CountUp to={perGuest} format={formatINR} />
        </strong>
      </p>
    </Panel>
  );
}

function Donut({ rows, total }: { rows: BudgetAmount[]; total: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const reduced = useReducedMotion();

  const segments = rows.reduce<Array<{ row: BudgetAmount; start: number }>>((accumulated, row) => {
    const previous = accumulated[accumulated.length - 1];
    const start = previous ? previous.start + previous.row.percent : 0;
    return [...accumulated, { row, start }];
  }, []);

  return (
    <div ref={ref} className="relative mx-auto size-56 shrink-0">
      <svg viewBox="0 0 36 36" role="img" aria-labelledby="donut-title donut-desc" className="size-full">
        <title id="donut-title">Budget split by category</title>
        <desc id="donut-desc">{rows.map((row) => `${row.category} ${row.percent}%`).join(', ')}</desc>
        <circle cx="18" cy="18" r={RING_RADIUS} fill="none" strokeWidth={3.2} className="stroke-hairline" />
        {segments.map(({ row, start }, index) => (
          <circle
            key={row.category}
            cx="18"
            cy="18"
            r={RING_RADIUS}
            fill="none"
            strokeWidth={3.2}
            pathLength={100}
            style={{
              stroke: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
              strokeDasharray: inView || reduced ? `${row.percent} ${100 - row.percent}` : '0 100',
              strokeDashoffset: 25 - start,
              transition: reduced ? 'none' : `stroke-dasharray 1.1s cubic-bezier(0.2, 0.7, 0.2, 1) ${index * 90}ms`,
            }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="mono-label">Budget</p>
        <p className="font-display text-4xl leading-none">
          <CountUp to={total} format={formatCompactINR} />
        </p>
      </div>
    </div>
  );
}
