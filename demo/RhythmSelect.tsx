import { memo } from 'react';

const settings = {
  beats: {
    label: 'Beats per bar',
    options: Array.from({ length: 12 }, (_, i) => String(i + 1)),
  },
  subdivision: {
    label: 'Subdivision',
    options: ['Quarter notes', 'Eighth notes', 'Triplets', 'Sixteenth notes'],
  },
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
  const { label, options } = settings[setting];
  return (
    <label className={`menu ${setting}`}>
      {label}
      {setting === 'beats' && (
        <span className="beat-count" aria-hidden="true">
          {options.slice(0, value).map(beat => (
            <i key={beat} />
          ))}
        </span>
      )}
      <select
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      >
        {options.map((name, index) => (
          <option key={name} value={index + 1}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
});
