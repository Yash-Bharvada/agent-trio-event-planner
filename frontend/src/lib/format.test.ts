import { describe, expect, it } from 'vitest';
import { addDaysISO, allocateBudget, formatCompactINR, formatINR } from './format';

describe('formatINR', () => {
  it('uses Indian digit grouping', () => {
    expect(formatINR(800000)).toBe('₹8,00,000');
  });
});

describe('formatCompactINR', () => {
  it('abbreviates lakh and crore amounts', () => {
    expect(formatCompactINR(800000)).toBe('₹8 lakh');
    expect(formatCompactINR(10000000)).toBe('₹1 crore');
    expect(formatCompactINR(250000)).toBe('₹2.5 lakh');
  });

  it('returns an empty string for missing or non-positive input', () => {
    expect(formatCompactINR(0)).toBe('');
    expect(formatCompactINR(Number.NaN)).toBe('');
  });
});

describe('allocateBudget', () => {
  it('splits the sample budget into the expected amounts', () => {
    const rows = allocateBudget(800000, [
      { category: 'Venue', percent: 35 },
      { category: 'Catering', percent: 28 },
      { category: 'Production', percent: 17 },
      { category: 'Talent', percent: 12 },
      { category: 'Marketing', percent: 5 },
      { category: 'Contingency', percent: 3 },
    ]);
    expect(rows.map((row) => row.amount)).toEqual([280000, 224000, 136000, 96000, 40000, 24000]);
  });

  it('always sums to the total, even when percentages round unevenly', () => {
    const total = 123457;
    const rows = allocateBudget(total, [
      { category: 'a', percent: 33 },
      { category: 'b', percent: 33 },
      { category: 'c', percent: 34 },
    ]);
    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBe(total);
  });
});

describe('addDaysISO', () => {
  it('crosses month and year boundaries', () => {
    expect(addDaysISO('2026-12-25', 10)).toBe('2027-01-04');
  });
});
