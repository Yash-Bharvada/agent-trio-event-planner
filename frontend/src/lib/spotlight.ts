import type { PointerEvent } from 'react';

/** Moves the card's spotlight to the pointer. The visual lives in the `.spotlight` class. */
export function trackSpotlight(event: PointerEvent<HTMLElement>): void {
  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  element.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
  element.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
}
