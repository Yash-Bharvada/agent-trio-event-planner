import type { BudgetLine } from './types';

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const formatINR = (value: number): string => rupees.format(value);

const trimDecimal = (value: number): string => String(Number(value.toFixed(2)));

export function formatCompactINR(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  if (value >= 1e7) return `₹${trimDecimal(value / 1e7)} crore`;
  if (value >= 1e5) return `₹${trimDecimal(value / 1e5)} lakh`;
  return formatINR(value);
}

export interface BudgetAmount extends BudgetLine {
  amount: number;
}

/** Splits the total by percentage. The last line takes the remainder so the amounts always sum to the total. */
export function allocateBudget(total: number, lines: BudgetLine[]): BudgetAmount[] {
  let allocated = 0;
  return lines.map((line, index) => {
    const isLast = index === lines.length - 1;
    const amount = isLast ? total - allocated : Math.round((total * line.percent) / 100);
    allocated += amount;
    return { ...line, amount };
  });
}

const toISODate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const todayISO = (now: Date = new Date()): string => toISODate(now);

export function addDaysISO(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function formatEventDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}
