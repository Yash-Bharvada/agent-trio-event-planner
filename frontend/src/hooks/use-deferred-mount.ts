import { useEffect, useState } from 'react';

/** Flips to true after the first paint so heavy work (WebGL, three.js) never blocks the initial render. */
export function useDeferredMount(delayMs = 250): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timerId = window.setTimeout(() => setReady(true), delayMs);
    return () => window.clearTimeout(timerId);
  }, [delayMs]);

  return ready;
}
