import { memo, useRef } from 'react';

import { RhythmOptions, Sessions } from './Options';
import { PracticeTabs } from './PracticeTabs';
import { cycle, type Pattern, type useSessions, bar } from './sessions';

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

function navigatePatterns(event: React.KeyboardEvent<HTMLButtonElement>) {
  const buttons = event.currentTarget
    .closest('fieldset')
    ?.querySelectorAll('button');
  if (!buttons) return;
  const index = Array.from(buttons).indexOf(event.currentTarget);
  const keys: Record<string, number> = {
    ArrowDown: index + 1,
    ArrowUp: index - 1,
    Home: 0,
    End: buttons.length - 1,
  };
  const next = keys[event.key];
  if (next === undefined) return;
  event.preventDefault();
  buttons[(next + buttons.length) % buttons.length]?.focus();
}

const bars = [1, 2, 3, 4, 6, 8, 12, 16];

export const Practice = memo(function Practice(
  session: ReturnType<typeof useSessions>
) {
  const { settings, change } = session;
  const { beats, subdivision, bpm, practice: training } = settings;
  function onTraining(practice: typeof training) {
    change({ practice });
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pattern = patterns.find(
    p =>
      p.subdivision === subdivision &&
      p.beats.length === beats.length &&
      p.beats.every((beat, i) => beat === beats[i])
  );
  const gap = training && 'playBars' in training ? training : undefined;
  const ramp = training && 'stepBpm' in training ? training : undefined;
  const random =
    training && 'omitProbability' in training ? training : undefined;
  const { crossBeats, alternateBeats } = settings;
  const mode = random ? 'Random' : gap ? 'Gaps' : ramp ? 'Tempo' : 'Steady';
  function summary() {
    if (training) return mode;
    if (crossBeats) return crossBeats + ':' + beats.length;
    if (alternateBeats) return beats.length + ' + ' + alternateBeats;
    if (subdivision === 'swing') return 'Swing';
    if (subdivision === 'shuffle') return 'Shuffle';
    return mode;
  }
  return (
    <div className="practice">
      <span id="practice-label">Practice</span>
      <button
        aria-labelledby="practice-label practice-mode"
        className="key practice-trigger"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span id="practice-mode">{summary()}</span>
        <svg
          aria-hidden="true"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M6 3l5 5-5 5" />
        </svg>
      </button>
      <dialog ref={dialog} aria-labelledby="practice-title">
        <form method="dialog">
          <h2 id="practice-title">Practice</h2>
          <button className="key play">Done</button>
        </form>
        <PracticeTabs>
          <>
            <div className="pattern">
              <span id="pattern-label">Pattern</span>
              <button
                ref={trigger}
                className="key menu"
                popoverTarget="patterns"
                aria-labelledby="pattern-label pattern-name"
              >
                <span id="pattern-name">{pattern?.name ?? 'Custom'}</span>
              </button>
              <fieldset
                aria-label="Patterns"
                id="patterns"
                popover="auto"
                onToggle={event => {
                  if (
                    event.newState === 'open' &&
                    trigger.current?.matches(':focus-visible')
                  ) {
                    const panel = event.currentTarget;
                    (
                      panel.querySelector<HTMLButtonElement>(
                        '[aria-pressed=true]'
                      ) ?? panel.querySelector('button')
                    )?.focus();
                  }
                }}
              >
                {patterns.map(p => (
                  <button
                    key={p.name}
                    onKeyDown={navigatePatterns}
                    aria-pressed={p === pattern}
                    popoverTarget="patterns"
                    popoverTargetAction="hide"
                    onClick={() => {
                      change({
                        beats: p.beats,
                        subdivision: p.subdivision,
                        crossBeats: undefined,
                        alternateBeats: undefined,
                      });
                      trigger.current?.focus({ preventScroll: true });
                    }}
                  >
                    {p.name}
                    <span className="preview" aria-hidden="true">
                      {p.beats.map((beat, i) => (
                        <span key={i}>
                          <i className={beat} />
                          {Array.from({ length: p.subdivision - 1 }, (_, j) => (
                            <i key={j} className="sub" />
                          ))}
                        </span>
                      ))}
                    </span>
                  </button>
                ))}
              </fieldset>
            </div>
            <fieldset className="pads" aria-label="Beat pattern">
              {beats.map((beat, i) => (
                <button
                  key={i}
                  className={`key ${beat}`}
                  aria-label={`Beat ${i + 1}, ${beat}`}
                  onClick={() => change({ beats: cycle(beats, i) })}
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
                {['Steady', 'Gaps', 'Tempo', 'Random'].map(name => (
                  <label key={name}>
                    <input
                      className="sr-only"
                      type="radio"
                      name="training"
                      checked={mode === name}
                      onChange={() =>
                        onTraining(
                          name === 'Random'
                            ? { omitProbability: 0.25 }
                            : name === 'Gaps'
                              ? { playBars: 2, silentBars: 1 }
                              : name === 'Tempo'
                                ? {
                                    everyBars: 4,
                                    stepBpm: 5,
                                    targetBpm:
                                      bpm === 300
                                        ? 270
                                        : Math.min(300, bpm + 30),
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
            {random && (
              <label className="target">
                Skip clicks · {Math.round(random.omitProbability * 100)}%
                <input
                  type="range"
                  min="5"
                  max="95"
                  step="5"
                  aria-label="Skip clicks"
                  value={Math.round(random.omitProbability * 100)}
                  onChange={event =>
                    onTraining({
                      omitProbability: event.target.valueAsNumber / 100,
                    })
                  }
                />
              </label>
            )}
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
                <p>
                  Start at {bpm} BPM and step toward the target. Stop to reset.
                </p>
              </>
            )}
          </>
          <RhythmOptions settings={settings} change={change} />
          <Sessions {...session} />
        </PracticeTabs>
      </dialog>
    </div>
  );
});
