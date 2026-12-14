import { useEffect, useRef, useState } from 'react';

// Allow some variation around the slowest dial setting (30 BPM).
const resetAfter = 2500;
// The button shows its feedback this long after the last tap.
const labelFor = 2000;

/** Average the last five taps into a tempo. onTempo returns the applied tempo. */
export function useTapTempo(onTempo: (tempo: number) => number) {
  // 'first' after one tap, then the applied tempo, until the label resets.
  const [feedback, setFeedback] = useState<'first' | number>();
  const taps = useRef<number[]>([]);
  const timeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timeout.current), []);

  function tap() {
    const now = performance.now();
    const previous = taps.current.at(-1);
    clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setFeedback(undefined), labelFor);
    if (previous === undefined || now - previous > resetAfter) {
      taps.current = [now];
      setFeedback('first');
      return;
    }
    taps.current = [...taps.current.slice(-4), now];
    const first = taps.current[0];
    if (first !== undefined && first < now) {
      const average = (now - first) / (taps.current.length - 1);
      setFeedback(onTempo(Math.round(60000 / average)));
    }
  }

  return {
    tapping: feedback === 'first',
    label:
      feedback === undefined
        ? 'Tap tempo'
        : feedback === 'first'
          ? 'Tap again'
          : 'Tap · ' + feedback,
    tap,
  };
}
