interface DisplayProps {
  beats: number;
  division: number;
  beat: number;
  subBeat: number;
  status: string;
}

export function Display({
  beats,
  division,
  beat,
  subBeat,
  status,
}: DisplayProps) {
  return (
    <div className="display">
      <div className="info">
        <output>{status}</output>
        <span aria-live="off">
          Beat {beat || '–'} / {beats}
        </span>
      </div>
      <div className="meter" aria-hidden="true">
        {Array.from({ length: beats }, (_, i) => (
          <div className="pulses" key={i}>
            {Array.from({ length: division }, (_, j) => (
              <i
                key={j}
                className={beat === i + 1 && subBeat === j + 1 ? 'active' : ''}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
