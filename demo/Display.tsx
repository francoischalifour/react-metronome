import type { useMetronome } from '../src/index';

interface DisplayProps {
  beats: number;
  division: number;
  beat: number;
  subBeat: number;
  status: ReturnType<typeof useMetronome>['status'];
  accent: boolean;
  tapping: boolean;
}

export function Display({
  beats,
  division,
  beat,
  subBeat,
  status,
  accent,
  tapping,
}: DisplayProps) {
  return (
    <div className="display">
      <div className="info">
        <output className={tapping ? 'lit' : undefined}>
          {tapping ? 'Tap again' : status}
        </output>
        <span aria-live="off">
          Beat {beat || '–'} / {beats}
        </span>
      </div>
      <div className={accent ? 'meter accented' : 'meter'} aria-hidden="true">
        {Array.from({ length: beats }, (_, i) => (
          <div className="pulses" key={i}>
            {Array.from({ length: division }, (_, j) => (
              <i
                key={j}
                className={
                  beat === i + 1 && subBeat === j + 1 ? 'active' : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
