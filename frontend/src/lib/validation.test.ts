import { describe, expect, it } from 'vitest';
import type { Brief } from './types';
import { validateBrief } from './validation';

const valid: Brief = {
  eventType: 'College fest',
  date: '2026-12-20',
  budget: 800000,
  guests: 400,
  notes: '',
};
const TODAY = '2026-12-09';

describe('validateBrief', () => {
  it('accepts a complete brief', () => {
    expect(validateBrief(valid, TODAY)).toEqual({});
  });

  it('rejects a date in the past', () => {
    expect(validateBrief({ ...valid, date: '2026-12-01' }, TODAY).date).toBeDefined();
  });

  it('rejects budgets outside ₹1 to ₹1 crore', () => {
    expect(validateBrief({ ...valid, budget: 0 }, TODAY).budget).toBeDefined();
    expect(validateBrief({ ...valid, budget: 10000001 }, TODAY).budget).toBeDefined();
    expect(validateBrief({ ...valid, budget: Number.NaN }, TODAY).budget).toBeDefined();
  });

  it('requires whole-number guest counts within range', () => {
    expect(validateBrief({ ...valid, guests: 0 }, TODAY).guests).toBeDefined();
    expect(validateBrief({ ...valid, guests: 5001 }, TODAY).guests).toBeDefined();
    expect(validateBrief({ ...valid, guests: 12.5 }, TODAY).guests).toBeDefined();
  });

  it('limits notes to 300 characters', () => {
    expect(validateBrief({ ...valid, notes: 'x'.repeat(301) }, TODAY).notes).toBeDefined();
    expect(validateBrief({ ...valid, notes: 'x'.repeat(300) }, TODAY)).toEqual({});
  });

  it('requires an event type', () => {
    expect(validateBrief({ ...valid, eventType: '' }, TODAY).eventType).toBeDefined();
  });
});
