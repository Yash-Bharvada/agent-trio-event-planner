import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface TypewriterProps {
  text: string;
  enabled: boolean;
}

/** Reveals text one character at a time while `enabled`; shows the full text otherwise or under reduced motion. */
export function Typewriter({ text, enabled }: TypewriterProps) {
  const reduced = useReducedMotion();
  const animate = enabled && !reduced;
  const [count, setCount] = useState(animate ? 0 : text.length);

  useEffect(() => {
    if (!animate) {
      setCount(text.length);
      return;
    }
    setCount(0);
    const intervalId = window.setInterval(() => {
      setCount((current) => {
        if (current >= text.length) {
          window.clearInterval(intervalId);
          return current;
        }
        return current + 1;
      });
    }, 14);
    return () => window.clearInterval(intervalId);
  }, [text, animate]);

  return <>{text.slice(0, count)}</>;
}
