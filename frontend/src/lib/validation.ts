import type { Brief } from './types';

export type BriefErrors = Partial<Record<keyof Brief, string>>;

export const MAX_BUDGET = 10_000_000;
export const MAX_GUESTS = 5000;
export const MAX_NOTES = 300;

/** Validates on the server contract's ranges. `today` is an ISO date so comparisons stay lexical. */
export function validateBrief(brief: Brief, today: string): BriefErrors {
  const errors: BriefErrors = {};

  const trimmedEventType = brief.eventType.trim();
  if (!trimmedEventType) errors.eventType = 'Pick an event type to continue.';
  else if (trimmedEventType.length < 2 || trimmedEventType.length > 60) {
    errors.eventType = 'Event type must be between 2 and 60 characters.';
  }

  if (!brief.date) errors.date = 'Choose a date for the event.';
  else if (brief.date < today) errors.date = 'The date must be today or later.';

  if (!Number.isFinite(brief.budget) || brief.budget <= 0 || brief.budget > MAX_BUDGET) {
    errors.budget = 'Enter an amount from ₹1 to ₹1 crore.';
  }

  if (!Number.isInteger(brief.guests) || brief.guests < 1 || brief.guests > MAX_GUESTS) {
    errors.guests = `Guests must be a whole number from 1 to ${MAX_GUESTS.toLocaleString('en-IN')}.`;
  }

  if (brief.notes.length > MAX_NOTES) errors.notes = `Keep notes under ${MAX_NOTES} characters.`;

  return errors;
}
