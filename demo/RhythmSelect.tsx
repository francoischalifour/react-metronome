import { memo } from 'react';

const settings = {
  beats: { short: 'Beats', label: 'Beats per bar', max: 12 },
  subdivision: { short: 'Clicks', label: 'Clicks per beat', max: 4 },
};

interface RhythmSelectProps {
  setting: keyof typeof settings;
  value: number;
  onChange: (value: number) => void;
}

export const RhythmSelect = memo(function RhythmSelect({
  setting,
  value,
  onChange,
}: RhythmSelectProps) {
  const { short, label, max } = settings[setting];
  return (
    <label className={`menu ${setting}`}>
      {short}
      <span className="count" aria-hidden="true">
        {Array.from({ length: value }, (_, index) => (
          <i key={index} />
        ))}
      </span>
      <select
        aria-label={label}
        title={label}
        className="key"
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      >
        {Array.from({ length: max }, (_, index) => (
          <option key={index}>{index + 1}</option>
        ))}
      </select>
    </label>
  );
});
