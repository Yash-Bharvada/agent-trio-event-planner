import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'motion/react';

interface CountUpProps {
  to: number;
  format: (value: number) => string;
}

export function CountUp({ to, format }: CountUpProps) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(reduced ? to : 0);

  useEffect(() => {
    if (reduced) {
      setValue(to);
      return;
    }
    const controls = animate(0, to, {
      duration: 0.9,
      ease: [0.2, 0.7, 0.1, 1],
      onUpdate: (latest) => setValue(Math.round(latest)),
    });
    return () => controls.stop();
  }, [to, reduced]);

  return <>{format(value)}</>;
}
