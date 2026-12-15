import { memo, useRef, useState } from 'react';

import { RhythmOptions, Sessions } from './Options';
import { PracticeTabs } from './PracticeTabs';
import {
  editBeat,
  pulse,
  type useSessions,
  patterns,
  bars,
  barCount,
  steps,
  patternSettings,
  minTempo,
  maxTempo,
} from './sessions';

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
    <label className="menu numbers">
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

export const Practice = memo(function Practice(
  session: ReturnType<typeof useSessions>
) {
  const { settings, change } = session;
  const { subdivision, bpm, practice: training } = settings;
  const [selectedBar, setSelectedBar] = useState(0);
  const row = selectedBar < settings.pattern.length ? selectedBar : 0;
  const beats = settings.pattern[row]!;
  function onTraining(
    practice:
      | NonNullable<typeof training>
      | { playBars?: never; stepBpm?: never; omitProbability?: number }
  ) {
    if (practice.playBars !== undefined || practice.stepBpm !== undefined)
      return change({ practice });
    const { omitProbability } = practice;
    change({ practice: omitProbability ? { omitProbability } : undefined });
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pattern = patterns.find(
    p =>
      p.timeSignature === settings.timeSignature &&
      p.beatUnit === settings.beatUnit &&
      p.subdivision === subdivision &&
      p.pattern[0]!.length === beats.length &&
      p.pattern[0]!.every((beat, i) => beat === beats[i])
  );
  const gap = training?.playBars ? training : undefined;
  const ramp = training?.stepBpm ? training : undefined;
  const random = training?.omitProbability;
  const { polyrhythm, timeSignature, swing } = settings;
  const modes = [
    {
      name: 'Gaps',
      description: 'The click drops out for a few bars. Keep time.',
      active: gap,
      toggle: () => {
        if (!gap)
          return onTraining({ ...training, playBars: 2, silentBars: 1 });
        const { playBars: _play, silentBars: _silent, ...rest } = gap;
        onTraining(rest);
      },
    },
    {
      name: 'Tempo',
      description: 'Speeds up step by step to your target.',
      active: ramp,
      toggle: () => {
        if (!ramp)
          return onTraining({
            ...training,
            everyBars: 4,
            stepBpm: 5,
            targetBpm:
              bpm === maxTempo ? bpm - 30 : Math.min(maxTempo, bpm + 30),
          });
        const {
          stepBpm: _step,
          everyBars: _every,
          targetBpm: _target,
          ...rest
        } = ramp;
        onTraining(rest);
      },
    },
    {
      name: 'Random',
      description: 'Skips clicks at random. Stay steady.',
      active: random,
      toggle: () =>
        onTraining({ ...training, omitProbability: random ? undefined : 0.25 }),
    },
  ];
  function summary() {
    const [first, second, ...more] = modes
      .filter(mode => mode.active)
      .map(mode => mode.name);
    if (more.length) return `${first} + ${more.length + 1} more`;
    if (second) return `${first} + ${second}`;
    if (first) return first;
    if (polyrhythm) return polyrhythm + ':' + beats.length;
    if (typeof timeSignature !== 'string')
      return barCount(timeSignature.length);
    if (swing === 2 / 3) return 'Shuffle';
    if (swing && swing > 0.5) return 'Swing';
    return undefined;
  }
  const mode = summary();
  const drills = (
    <>
      <fieldset>
        <legend>Modes</legend>
        <div className="modes">
          {modes.map(({ name, active, toggle }) => (
            <label key={name}>
              <input
                className="sr-only"
                type="checkbox"
                checked={!!active}
                onChange={toggle}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <ul className="mode-notes">
        {modes.map(({ name, description }) => (
          <li key={name}>
            <strong>{name}</strong> {description}
          </li>
        ))}
      </ul>
      {gap && (
        <div>
          <h3>Gaps</h3>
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
          {!ramp && <p>Keep time until the click returns.</p>}
        </div>
      )}
      {ramp && (
        <div>
          <h3>Tempo</h3>
          <div className="practice-settings">
            <Setting
              label="Step (BPM)"
              options={steps}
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
              min={minTempo}
              max={maxTempo}
              value={ramp.targetBpm}
              onChange={e =>
                onTraining({ ...ramp, targetBpm: e.target.valueAsNumber })
              }
            />
          </label>
          <p>
            {gap
              ? 'Silent bars count toward each tempo step.'
              : 'Stop to reset the tempo to ' + bpm + ' BPM.'}
          </p>
        </div>
      )}
      {random && (
        <div>
          <h3>Random</h3>
          <label className="target">
            Skip clicks · {Math.round(random * 100)}%
            <input
              type="range"
              min="5"
              max="95"
              step="5"
              aria-label="Skip clicks"
              value={Math.round(random * 100)}
              onChange={event =>
                onTraining({
                  ...training,
                  omitProbability: event.target.valueAsNumber / 100,
                })
              }
            />
          </label>
        </div>
      )}
    </>
  );
  return (
    <div className="practice">
      <span id="practice-label">Practice</span>
      <button
        aria-labelledby="practice-label practice-mode"
        className="key practice-trigger"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <span id="practice-mode" className={mode ? undefined : 'off'}>
          {mode ?? 'Off'}
        </span>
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
          <button className="key accent">Done</button>
        </form>
        <PracticeTabs>
          {drills}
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
                      change(patternSettings(p));
                      trigger.current?.focus({ preventScroll: true });
                    }}
                  >
                    {p.name}
                    <span className="preview" aria-hidden="true">
                      {p.pattern[0]!.map((beat, i) => (
                        <span key={i}>
                          <i className={pulse(beat)} />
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
            {typeof timeSignature !== 'string' && timeSignature.length > 1 && (
              <label className="menu">
                Edit bar
                <select
                  className="key"
                  value={row}
                  onChange={event =>
                    setSelectedBar(event.currentTarget.selectedIndex)
                  }
                >
                  {timeSignature.map((meter, i) => (
                    <option key={i} value={i}>
                      Bar {i + 1} · {meter}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <fieldset className="pads" aria-label="Beat pattern">
              {beats.map((beat, i) => (
                <button
                  key={i}
                  className={`key ${pulse(beat)}`}
                  aria-label={`Beat ${i + 1}, ${pulse(beat)}`}
                  onClick={() => change(editBeat(settings.pattern, row, i))}
                >
                  {i + 1}
                </button>
              ))}
            </fieldset>
            <p>Tap a beat to cycle through regular, accented and silent.</p>
          </>
          <RhythmOptions {...session} />
          <Sessions {...session} />
        </PracticeTabs>
      </dialog>
    </div>
  );
});
