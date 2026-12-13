import type { useMetronome } from '../src/index';

interface DisplayProps {
  beatsPerBar: number;
  subdivision: number;
  beat: number;
  subBeat: number;
  status: ReturnType<typeof useMetronome>['status'];
  accent: boolean;
  tapping: boolean;
}

export function Display({
  beatsPerBar,
  subdivision,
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
          Beat {beat || '–'} / {beatsPerBar}
        </span>
      </div>
      <div className={accent ? 'meter accented' : 'meter'} aria-hidden="true">
        {Array.from({ length: beatsPerBar }, (_, i) => (
          <div className="pulses" key={i}>
            {Array.from({ length: subdivision }, (_, j) => (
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
