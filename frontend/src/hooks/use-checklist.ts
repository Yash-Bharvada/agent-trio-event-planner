import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'agent-trio:checklist';

function readCompletedIndexes(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((value): value is number => Number.isInteger(value)) : [];
  } catch {
    // Storage can be unavailable (private mode, blocked cookies); progress then lasts for this page view.
    return [];
  }
}

export function useChecklist() {
  const [completed, setCompleted] = useState<number[]>(readCompletedIndexes);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // Ignored for the same reason as the read above.
    }
  }, [completed]);

  const setItemDone = useCallback((index: number, done: boolean) => {
    setCompleted((previous) => {
      if (done) return previous.includes(index) ? previous : [...previous, index];
      return previous.filter((value) => value !== index);
    });
  }, []);

  return { completed, setItemDone };
}
