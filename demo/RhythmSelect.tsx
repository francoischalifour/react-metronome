import { memo } from 'react';

const subdivisions = [1, 2, 3, 4] as const;
type Clicks = (typeof subdivisions)[number];

export const Subdivision = memo(function Subdivision({
  value,
  onChange,
}: {
  value: Clicks;
  onChange: (value: Clicks) => void;
}) {
  return (
    <label className="menu subdivision">
      Clicks
      <span className="count" aria-hidden="true">
        {Array.from({ length: value }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <select
        aria-label="Clicks per beat"
        className="key"
        value={value}
        onChange={event => {
          const clicks = subdivisions[event.currentTarget.selectedIndex];
          if (clicks) onChange(clicks);
        }}
      >
        {subdivisions.map(clicks => (
          <option key={clicks}>{clicks}</option>
        ))}
      </select>
    </label>
  );
});

const signatures = [
  ...Array.from({ length: 12 }, (_, i) => i + 1 + '/4'),
  '2/2',
  '3/8',
  '5/8',
  '6/8',
  '7/8',
  '9/8',
  '12/8',
];

export const TimeSignature = memo(function TimeSignature({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [groups, unit] = value.split('/');
  const written =
    groups!.split('+').reduce((n, g) => n + Number(g), 0) + '/' + unit;
  return (
    <label className="menu beats">
      Meter
      <select
        aria-label="Time signature"
        className="key"
        value={written}
        onChange={event => onChange(event.target.value)}
      >
        {!signatures.includes(written) && <option>{written}</option>}
        {signatures.map(signature => (
          <option key={signature}>{signature}</option>
        ))}
      </select>
    </label>
  );
});
