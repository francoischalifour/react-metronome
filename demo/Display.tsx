import type { useMetronome } from '@francoischalifour/react-metronome';

import { pulse, type Pattern } from './sessions';

interface DisplayProps {
  beats: Pattern;
  subdivision: number;
  beat: number;
  subBeat: number;
  status: ReturnType<typeof useMetronome>['status'];
  isGap: boolean;
  pending: boolean;
  tapping: boolean;
  clock: React.ReactNode;
  countInRemaining: number;
  onBeat: (index: number) => void;
}

export function Display({
  beats,
  subdivision,
  beat,
  subBeat,
  status,
  isGap,
  pending,
  tapping,
  clock,
  countInRemaining,
  onBeat,
}: DisplayProps) {
  return (
    <div className="display">
      <div className="info">
        <output className={tapping ? 'lit' : undefined}>
          {tapping
            ? 'Tap again'
            : countInRemaining
              ? 'Count in · ' + countInRemaining
              : pending
                ? 'Next bar'
                : isGap
                  ? 'Silent bar'
                  : status}
        </output>
        {clock}
        <span aria-live="off">
          Beat {isGap ? '–' : beat || '–'} / {beats.length}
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
          </button>
        ))}
      </fieldset>
    </div>
  );
}
