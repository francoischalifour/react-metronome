import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type RefObject,
} from 'react';

function clock(seconds: number) {
  return (
    Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0') +
    ':' +
    (seconds % 60).toString().padStart(2, '0')
  );
}

export function Timer({
  playing,
  minutes,
  stop,
  elapsedRef,
}: {
  playing: boolean;
  minutes: number;
  stop: () => void;
  elapsedRef: RefObject<number>;
}) {
  const [{ elapsed, complete }, setClock] = useState({
    elapsed: 0,
    complete: false,
  });
  useImperativeHandle(elapsedRef, () => elapsed, [elapsed]);
  const started = useRef(0);
  useEffect(() => {
    if (playing) {
      started.current = performance.now();
    }
  }, [playing]);
  useEffect(() => {
    if (!playing) return;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const ms = performance.now() - started.current;
      const seconds = Math.floor(ms / 1000);
      if (minutes && seconds >= minutes * 60) {
        setClock({ elapsed: minutes * 60, complete: true });
        stop();
        return;
      }
      setClock({ elapsed: seconds, complete: false });
      timer = setTimeout(tick, 1000 - (ms % 1000));
    }
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [playing, minutes, stop]);
  const remaining = minutes > 0 && (playing || !elapsed);
  return (
    <time
      role="timer"
      aria-label={remaining ? 'Remaining time' : 'Elapsed time'}
    >
      {complete ? 'Done · ' : ''}
      {clock(remaining ? Math.max(0, minutes * 60 - elapsed) : elapsed)}
    </time>
  );
}
