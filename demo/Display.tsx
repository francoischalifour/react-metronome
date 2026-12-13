import { memo } from 'react';

// Seven segments, clockwise from the top, with the center bar last.
const digits = [
  'abcdef',
  'bc',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
];
const segments = {
  a: 'M7 0H53L45 8H15Z',
  b: 'M55 2V46L51 50L47 46V10Z',
  c: 'M55 54V98L47 90V54L51 50Z',
  d: 'M7 100H53L45 92H15Z',
  e: 'M5 54V98L13 90V54L9 50Z',
  f: 'M5 2V46L9 50L13 46V10Z',
  g: 'M11 50L15 46H45L49 50L45 54H15Z',
};

const Digits = memo(function Digits({ tempo }: { tempo: number }) {
  return (
    <svg className="digits" viewBox="0 0 180 100" aria-hidden="true">
      {String(tempo)
        .padStart(3)
        .split('')
        .map((digit, i) => (
          <g key={i} transform={`translate(${i * 60})`}>
            {Object.entries(segments).map(([name, path]) => (
              <path
                key={name}
                d={path}
                fill={
                  digit !== ' ' && digits[Number(digit)]?.includes(name)
                    ? 'currentColor'
                    : '#303030'
                }
              />
            ))}
          </g>
        ))}
    </svg>
  );
});

interface DisplayProps {
  tempo: number;
  beats: number;
  division: number;
  beat: number;
  subBeat: number;
  status: string;
}

export function Display({
  tempo,
  beats,
  division,
  beat,
  subBeat,
  status,
}: DisplayProps) {
  return (
    <div className="display">
      <div className="screen">
        <Digits tempo={tempo} />
        <span className="bpm">
          <span className="sr-only">{tempo} </span>BPM
        </span>
        <div className="info">
          <output>{status}</output>
          <span aria-live="off">
            Beat {beat || '–'} / {beats}
          </span>
        </div>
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
