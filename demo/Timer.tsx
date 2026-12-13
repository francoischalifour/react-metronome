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
  const [elapsed, setElapsed] = useState(0);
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
        setElapsed(minutes * 60);
        stop();
        return;
      }
      setElapsed(seconds);
      timer = setTimeout(tick, 1000 - (ms % 1000));
    }
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [playing, minutes, stop]);
  const complete = !playing && minutes > 0 && elapsed === minutes * 60;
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
