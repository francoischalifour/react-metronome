import { useEffect, useRef, useState } from 'react';

// Allow some variation around the slowest dial setting (30 BPM).
const resetAfter = 2500;

/** Average the last five taps into a tempo. */
export function useTapTempo(onTempo: (tempo: number) => void) {
  const [tapping, setTapping] = useState(false);
  const taps = useRef<number[]>([]);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);

  function tap() {
    const now = performance.now();
    const previous = taps.current.at(-1);
    clearTimeout(timeout.current);
    if (previous === undefined || now - previous > resetAfter) {
      taps.current = [now];
      setTapping(true);
      timeout.current = setTimeout(() => setTapping(false), resetAfter);
      return;
    }
    setTapping(false);
    taps.current = [...taps.current.slice(-4), now];
    const first = taps.current[0];
    if (first !== undefined && first < now) {
      const average = (now - first) / (taps.current.length - 1);
      onTempo(Math.round(60000 / average));
    }
  }

  return { tapping, tap };
}
