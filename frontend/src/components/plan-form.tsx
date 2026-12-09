import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { MagneticButton } from './magnetic-button';
import { addDaysISO, formatCompactINR, todayISO } from '@/lib/format';
import { trackSpotlight } from '@/lib/spotlight';
import type { Brief } from '@/lib/types';
import { MAX_GUESTS, MAX_NOTES, validateBrief, type BriefErrors } from '@/lib/validation';
import { cn } from '@/lib/utils';

const EVENT_TYPES = ['College fest', 'Workshop', 'Birthday party', 'Other'] as const;

const FIELD_IDS: Record<keyof Brief, string> = {
  eventType: 'event-type',
  date: 'date',
  budget: 'budget',
  guests: 'guests',
  notes: 'notes',
};

/** Form inputs are strings until submit; numeric parsing happens in `toBrief`. */
interface Draft {
  eventType: string;
  date: string;
  budget: string;
  guests: string;
  notes: string;
}

const createDraft = (): Draft => ({
  eventType: 'College fest',
  date: addDaysISO(todayISO(), 14),
  budget: '800000',
  guests: '400',
  notes: 'Outdoor stage near the canteen. Two-day load-in.',
});

const toBrief = (draft: Draft): Brief => ({
  eventType: draft.eventType,
  date: draft.date,
  budget: Number(draft.budget),
  guests: Number(draft.guests),
  notes: draft.notes,
});

const INPUT_CLASS =
  'h-12 rounded-sm border-input bg-background/70 px-3.5 text-base text-foreground placeholder:text-muted-foreground';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-advocate">
      {message}
    </p>
  );
}

function describedBy(...ids: Array<string | false | undefined>): string | undefined {
  const joined = ids.filter(Boolean).join(' ');
  return joined === '' ? undefined : joined;
}

interface PlanFormProps {
  onSubmit: (brief: Brief) => void;
}

export function PlanForm({ onSubmit }: PlanFormProps) {
  const [draft, setDraft] = useState<Draft>(createDraft);
  const [errors, setErrors] = useState<BriefErrors>({});
  const [formMessage, setFormMessage] = useState('');

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const guestCount = Number(draft.guests);
  const sliderValue = Number.isFinite(guestCount) ? Math.min(MAX_GUESTS, Math.max(1, guestCount)) : 1;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const brief = toBrief(draft);
    const found = validateBrief(brief, todayISO());
    setErrors(found);

    const invalid = (Object.keys(found) as Array<keyof Brief>).filter((key) => found[key]);
    const [firstInvalid] = invalid;
    if (firstInvalid) {
      setFormMessage(`Fix ${invalid.length} ${invalid.length === 1 ? 'field' : 'fields'} to continue.`);
      document.getElementById(FIELD_IDS[firstInvalid])?.focus();
      return;
    }

    setFormMessage('');
    onSubmit(brief);
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onPointerMove={trackSpotlight}
      aria-labelledby="brief-heading"
      className="spotlight glass-panel grid gap-6 p-6 md:p-7"
    >
      <h2 id="brief-heading" tabIndex={-1} className="font-display text-4xl leading-tight outline-none">
        Brief the trio
      </h2>

      <FieldSet label="Event type" labelId="event-type-label">
        <ToggleGroup
          id="event-type"
          type="single"
          value={draft.eventType}
          onValueChange={(value) => {
            if (value) update('eventType', value);
          }}
          aria-labelledby="event-type-label"
          aria-describedby={describedBy(errors.eventType && 'event-type-error')}
          className="flex flex-wrap justify-start gap-2"
        >
          {EVENT_TYPES.map((type) => (
            <ToggleGroupItem
              key={type}
              value={type}
              className="h-11 rounded-full border border-border px-4 text-sm text-foreground hover:bg-muted data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:font-semibold data-[state=on]:text-primary-foreground"
            >
              {type}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <FieldError id="event-type-error" message={errors.eventType} />
      </FieldSet>

      <div className="grid gap-2.5">
        <label htmlFor="date" className="text-sm font-medium">
          Date
        </label>
        <Input
          id="date"
          type="date"
          min={todayISO()}
          value={draft.date}
          aria-invalid={Boolean(errors.date) || undefined}
          aria-describedby={describedBy(errors.date && 'date-error')}
          onChange={(event) => update('date', event.target.value)}
          className={INPUT_CLASS}
        />
        <FieldError id="date-error" message={errors.date} />
      </div>

      <div className="grid gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="budget" className="text-sm font-medium">
            Budget (₹)
          </label>
          <output id="budget-preview" htmlFor="budget" className="font-mono text-sm text-primary">
            {formatCompactINR(Number(draft.budget))}
          </output>
        </div>
        <Input
          id="budget"
          type="number"
          inputMode="numeric"
          min={1}
          step={1000}
          value={draft.budget}
          aria-invalid={Boolean(errors.budget) || undefined}
          aria-describedby={describedBy('budget-preview', errors.budget && 'budget-error')}
          onChange={(event) => update('budget', event.target.value)}
          className={cn(INPUT_CLASS, 'font-mono tabular-nums')}
        />
        <FieldError id="budget-error" message={errors.budget} />
      </div>

      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="guests" className="text-sm font-medium">
            Guests
          </label>
          <Input
            id="guests"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_GUESTS}
            step={1}
            value={draft.guests}
            aria-invalid={Boolean(errors.guests) || undefined}
            aria-describedby={describedBy(errors.guests && 'guests-error')}
            onChange={(event) => update('guests', event.target.value)}
            className={cn(INPUT_CLASS, 'h-10 w-32 text-right font-mono tabular-nums')}
          />
        </div>
        <Slider
          min={1}
          max={MAX_GUESTS}
          step={1}
          value={[sliderValue]}
          aria-label="Guests slider"
          onValueChange={([next]) => {
            if (next !== undefined) update('guests', String(next));
          }}
        />
        <FieldError id="guests-error" message={errors.guests} />
      </div>

      <div className="grid gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="notes" className="text-sm font-medium">
            Notes <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <span id="notes-count" className="font-mono text-xs text-muted-foreground">
            {draft.notes.length} / {MAX_NOTES}
          </span>
        </div>
        <textarea
          id="notes"
          rows={3}
          value={draft.notes}
          aria-invalid={Boolean(errors.notes) || undefined}
          aria-describedby={describedBy('notes-count', errors.notes && 'notes-error')}
          onChange={(event) => update('notes', event.target.value)}
          className="min-h-24 w-full resize-y rounded-sm border border-input bg-background/70 px-3.5 py-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-invalid:border-advocate"
        />
        <FieldError id="notes-error" message={errors.notes} />
      </div>

      <div className="grid gap-4">
        <p role="status" className="min-h-6 text-sm text-advocate">
          {formMessage}
        </p>
        <div className="justify-self-start">
          <MagneticButton>
            <Button type="submit" size="lg" className="h-13 rounded-full px-8 text-base font-semibold">
              Assemble the Trio
            </Button>
          </MagneticButton>
        </div>
      </div>
    </form>
  );
}

function FieldSet({ label, labelId, children }: { label: string; labelId: string; children: ReactNode }) {
  return (
    <div className="grid gap-2.5">
      <span id={labelId} className="text-sm font-medium">
        {label}
      </span>
      {children}
    </div>
  );
}
