import { memo, useRef } from 'react';

import type { MetronomeOptions, useMetronome } from '../src/index';

export type Pattern = ReturnType<typeof useMetronome>['beats'];
export type Training = MetronomeOptions['practice'];

export function bar(length: number): Pattern {
  return Array.from({ length }, (_, i) => (i === 0 ? 'accent' : 'regular'));
}

export function cycle(pattern: Pattern, index: number): Pattern {
  return pattern.map((beat, i) =>
    i !== index
      ? beat
      : beat === 'regular'
        ? 'accent'
        : beat === 'accent'
          ? 'silent'
          : 'regular'
  );
}

const patterns: {
  name: string;
  beats: Pattern;
  subdivision: number;
  unit?: 'eighth' | 'dotted quarter';
}[] = [
  { name: 'Straight four', beats: bar(4), subdivision: 1 },
  {
    name: 'Jazz · 2 and 4',
    beats: ['silent', 'regular', 'silent', 'regular'],
    subdivision: 1,
  },
  {
    name: 'Beat one only',
    beats: ['accent', 'silent', 'silent', 'silent'],
    subdivision: 1,
  },
  {
    unit: 'dotted quarter',
    name: '6/8 · in two',
    beats: bar(2),
    subdivision: 3,
  },
  {
    unit: 'eighth',
    name: '7/8 · 2 + 2 + 3',
    beats: [
      'accent',
      'regular',
      'accent',
      'regular',
      'accent',
      'regular',
      'regular',
    ],
    subdivision: 1,
  },
  {
    unit: 'eighth',
    name: '7/8 · 3 + 2 + 2',
    beats: [
      'accent',
      'regular',
      'regular',
      'accent',
      'regular',
      'accent',
      'regular',
    ],
    subdivision: 1,
  },
];

interface PracticeProps {
  beats: Pattern;
  subdivision: number;
  training: Training;
  bpm: number;
  onBeats: (beats: Pattern) => void;
  onSubdivision: (value: number) => void;
  onTraining: (training: Training) => void;
}

function Setting({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: number;
  options: readonly number[];
  onChange: (value: number) => void;
}) {
  return (
    <label className="menu">
      {label}
      <select
        className="key"
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      >
        {options.map(n => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </label>
  );
}

const bars = [1, 2, 3, 4, 6, 8, 12, 16];

export const Practice = memo(function Practice({
  beats,
  subdivision,
  training,
  bpm,
  onBeats,
  onSubdivision,
  onTraining,
}: PracticeProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preset = patterns.findIndex(
    p =>
      p.subdivision === subdivision &&
      p.beats.length === beats.length &&
      p.beats.every((beat, i) => beat === beats[i])
  );
  const pattern = patterns[preset];
  const gap = training && 'playBars' in training ? training : undefined;
  const ramp = training && 'stepBpm' in training ? training : undefined;
  const mode = gap ? 'Gaps' : ramp ? 'Tempo' : 'Steady';
  return (
    <div className="practice">
      <button
        className="key practice-trigger"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        Practice <span>{mode}</span>
      </button>
      <dialog ref={dialog} aria-labelledby="practice-title">
        <form method="dialog">
          <h2 id="practice-title">Practice</h2>
          <button className="key play">Done</button>
        </form>
        <label className="menu">
          Pattern
          <select
            className="key"
            value={preset}
            onChange={e => {
              const pattern = patterns[Number(e.target.value)];
              if (pattern) {
                onBeats(pattern.beats);
                onSubdivision(pattern.subdivision);
              }
            }}
          >
            <option value={-1} disabled>
              Custom
            </option>
            {patterns.map((p, i) => (
              <option key={p.name} value={i}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="pads" aria-label="Beat pattern">
          {beats.map((beat, i) => (
            <button
              key={i}
              className={`key ${beat}`}
              aria-label={`Beat ${i + 1}, ${beat}`}
              onClick={() => onBeats(cycle(beats, i))}
            >
              {i + 1}
            </button>
          ))}
        </fieldset>
        <p>
          {pattern?.unit === 'eighth'
            ? 'Set BPM in eighth notes. '
            : pattern?.unit === 'dotted quarter'
              ? 'Set BPM in dotted quarters. '
              : ''}
          Tap a beat to cycle through regular, accented and silent.
        </p>
        <fieldset>
          <legend>Training</legend>
          <div className="modes">
            {['Steady', 'Gaps', 'Tempo'].map(name => (
              <label key={name}>
                <input
                  className="sr-only"
                  type="radio"
                  name="training"
                  checked={mode === name}
                  onChange={() =>
                    onTraining(
                      name === 'Gaps'
                        ? { playBars: 2, silentBars: 1 }
                        : name === 'Tempo'
                          ? {
                              everyBars: 4,
                              stepBpm: 5,
                              targetBpm:
                                bpm === 300 ? 270 : Math.min(300, bpm + 30),
                            }
                          : undefined
                    )
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        {gap && (
          <>
            <div className="practice-settings">
              <Setting
                label="Play bars"
                options={bars}
                value={gap.playBars}
                onChange={playBars => onTraining({ ...gap, playBars })}
              />
              <Setting
                label="Silent bars"
                options={bars}
                value={gap.silentBars}
                onChange={silentBars => onTraining({ ...gap, silentBars })}
              />
            </div>
            <p>
              Keep time through the silence. Land with the click when it
              returns.
            </p>
          </>
        )}
        {ramp && (
          <>
            <div className="practice-settings">
              <Setting
                label="Step (BPM)"
                options={[1, 2, 3, 4, 5, 8, 10, 15, 20]}
                value={ramp.stepBpm}
                onChange={stepBpm => onTraining({ ...ramp, stepBpm })}
              />
              <Setting
                label="Every (bars)"
                options={bars}
                value={ramp.everyBars}
                onChange={everyBars => onTraining({ ...ramp, everyBars })}
              />
            </div>
            <label className="target">
              Target · {ramp.targetBpm} BPM
              <input
                aria-label="Target BPM"
                type="range"
                min="30"
                max="300"
                value={ramp.targetBpm}
                onChange={e =>
                  onTraining({ ...ramp, targetBpm: e.target.valueAsNumber })
                }
              />
            </label>
            <p>Start at {bpm} BPM and step toward the target. Stop to reset.</p>
          </>
        )}
      </dialog>
    </div>
  );
});
