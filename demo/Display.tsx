import type { MetronomeSnapshot } from '@francoischalifour/react-metronome';
import { useEffect, useState } from 'react';

import { pulse } from './sessions';

function StartupStatus() {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 750);
    return () => clearTimeout(timer);
  }, []);
  return delayed ? 'Starting' : 'Playing';
}

interface DisplayProps {
  playback: MetronomeSnapshot;
  pending: boolean;
  tapping: boolean;
  clock: React.ReactNode;
  /** Drill progress, empty while stopped, or undefined with no drill on. */
  progress: string | undefined;
  onBeat: (index: number) => void;
}

export function Display({
  playback,
  pending,
  tapping,
  clock,
  progress,
  onBeat,
}: DisplayProps) {
  const {
    pattern: beats,
    subdivision,
    beat,
    subBeat,
    status,
    isGap,
    countInRemaining,
  } = playback;

  function label() {
    if (tapping) return 'Tap again';
    if (countInRemaining) return 'Count in · ' + countInRemaining;
    if (pending) return 'Next bar';
    if (isGap) return 'Silent bar';
    if (status === 'starting') return <StartupStatus />;
    return status;
  }

  return (
    <div className="display">
      <div className="info">
        <output className={tapping ? 'lit' : undefined}>{label()}</output>
        {clock}
        <span aria-live="off">
          {isGap || beat
            ? `Beat ${isGap ? '–' : beat} / ${beats.length}`
            : beats.length === 1
              ? '1 beat'
              : beats.length + ' beats'}
        </span>
      </div>
      <fieldset className="meter" aria-label="Beats">
        {beats.map((sound, i) => (
          <button
            type="button"
            className={`pulses ${pulse(sound)}`}
            key={i}
            aria-label={`Beat ${i + 1}, ${pulse(sound)}`}
            aria-disabled={pending || !!countInRemaining}
            onClick={() => {
              if (!pending && !countInRemaining) onBeat(i);
            }}
          >
            <span className={!isGap && beat === i + 1 ? 'cell lit' : 'cell'}>
              {Array.from({ length: subdivision }, (_, j) => (
                <i
                  key={j}
                  className={
                    !isGap && beat === i + 1 && subBeat === j + 1
                      ? 'active'
                      : undefined
                  }
                />
              ))}
              <b>{i + 1}</b>
            </span>
          </button>
        ))}
      </fieldset>
      {/* Reserve the line while stopped so starting a drill doesn't shift the dial. */}
      {progress !== undefined && (
        <p className="progress" aria-live="off" title={progress || undefined}>
          {progress}
        </p>
      )}
    </div>
  );
}
