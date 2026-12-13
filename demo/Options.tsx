import { useState } from 'react';

import {
  meterSettings,
  durations,
  ratios,
  polyrhythm,
  type Settings,
  type useSessions,
} from './sessions';

export function RhythmOptions({
  settings,
  change,
  downbeatLight,
  setDownbeatLight,
}: ReturnType<typeof useSessions>) {
  const { beats, subdivision, sound, crossBeats, timeSignature, beatUnit } =
    settings;
  const swing =
    settings.swing ??
    (subdivision === 'swing' ? 0.6 : subdivision === 'shuffle' ? 2 / 3 : 0.5);
  const feel =
    swing === 0.5 ? 'straight' : swing === 2 / 3 ? 'shuffle' : 'swing';
  const signatures =
    typeof timeSignature === 'string' ? [timeSignature] : timeSignature;
  const compound = signatures.every(s => /^(6|9|12|15)\/8$/.test(s));
  const layers = crossBeats ? crossBeats + ':' + beats.length : 'off';
  return (
    <>
      <div className="practice-settings">
        <label className="menu">
          Feel
          <select
            className="key"
            value={feel}
            onChange={event => {
              const value = event.target.value;
              change({
                subdivision: subdivision === 4 ? 4 : 2,
                swing:
                  value === 'shuffle'
                    ? 2 / 3
                    : value === 'swing'
                      ? 0.6
                      : undefined,
              });
            }}
          >
            <option value="straight">Straight</option>
            <option value="swing">Swing</option>
            <option value="shuffle">Shuffle</option>
          </select>
        </label>
        <label className="menu">
          Sound
          <select
            className="key"
            value={sound}
            onChange={e =>
              change({ sound: e.target.value as Settings['sound'] })
            }
          >
            <option value="sine">Classic</option>
            <option value="wood">Wood</option>
            <option value="bell">Bell</option>
          </select>
        </label>
        <label className="menu layers">
          Polyrhythm
          <select
            className="key"
            value={layers}
            onChange={event => {
              change(polyrhythm(event.target.value));
            }}
          >
            <option value="off">Off</option>
            {ratios.map(ratio => (
              <option key={ratio}>{ratio}</option>
            ))}
          </select>
        </label>
        {compound && (
          <label className="menu">
            BPM counts
            <select
              className="key"
              value={beatUnit ?? 'dotted-quarter'}
              onChange={event =>
                change(
                  meterSettings(
                    timeSignature,
                    event.target.value === 'eighth' ? 'eighth' : undefined
                  )
                )
              }
            >
              <option value="dotted-quarter">Dotted quarter</option>
              <option value="eighth">Eighth</option>
            </select>
          </label>
        )}
      </div>
      {crossBeats && (
        <div aria-hidden="true" className="voices">
          {[crossBeats, beats.length].map((count, row) => (
            <div key={row}>
              {Array.from({ length: count }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          ))}
        </div>
      )}
      {feel === 'swing' && (
        <label className="target">
          Swing · {Math.round(swing * 100)} / {100 - Math.round(swing * 100)}
          <input
            aria-label="Swing percentage"
            type="range"
            min="51"
            max="75"
            value={Math.round(swing * 100)}
            onChange={event =>
              change({
                subdivision: subdivision === 4 ? 4 : 2,
                swing: event.target.valueAsNumber / 100,
              })
            }
          />
        </label>
      )}
      {feel === 'shuffle' && (
        <p>Shuffle divides each pair in an exact 2:1 ratio.</p>
      )}
      {crossBeats && (
        <p>
          Hear {crossBeats} evenly spaced high clicks against {beats.length}{' '}
          beats. Both parts meet on beat one.
        </p>
      )}
      <MeterSequence
        key={signatures.join(' ')}
        initial={signatures.join(' ')}
        change={change}
      />
      <label className="toggle">
        Downbeat light
        <input
          type="checkbox"
          role="switch"
          aria-checked={downbeatLight}
          checked={downbeatLight}
          onChange={event => setDownbeatLight(event.target.checked)}
        />
      </label>
    </>
  );
}

function MeterSequence({
  initial,
  change,
}: {
  initial: string;
  change: ReturnType<typeof useSessions>['change'];
}) {
  const [text, setText] = useState(initial);
  const values = text
    .trim()
    .replace(/\s*([+/])\s*/g, '$1')
    .split(/[,\s]+/);
  const signature = values.length === 1 ? values[0]! : values;
  let next: ReturnType<typeof meterSettings> | undefined;
  try {
    next = meterSettings(signature);
  } catch {
    // A partially typed signature must never change playback.
  }
  return (
    <>
      <form
        className="save"
        onSubmit={event => {
          event.preventDefault();
          if (next && values.join(' ') !== initial) change(next);
        }}
      >
        <label>
          Time signatures
          <input
            type="text"
            value={text}
            onChange={event => setText(event.target.value)}
            aria-invalid={!next}
            aria-describedby="meter-hint"
            spellCheck={false}
          />
        </label>
        <button
          className="key accent"
          disabled={!next || values.join(' ') === initial}
        >
          Apply
        </button>
      </form>
      <p id="meter-hint">
        Enter one meter or a loop like 4/4 4/4 3/4 5/4. Group accents with
        2+2+3/8 or 3+2+2/8.
      </p>
    </>
  );
}

export function Sessions({
  settings,
  change,
  presets,
  savePreset,
  removePreset,
  recall,
  stored,
}: ReturnType<typeof useSessions>) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const duplicate = presets.some(
    p => p.name.toLowerCase() === trimmed.toLowerCase()
  );
  return (
    <>
      <label className="menu durations">
        Practice timer
        <select
          className="key"
          value={settings.minutes}
          onChange={e => change({ minutes: Number(e.target.value) })}
        >
          <option value="0">Elapsed time</option>
          {durations.slice(1).map(n => (
            <option key={n} value={n}>
              {n} min
            </option>
          ))}
        </select>
      </label>
      <p>
        {settings.minutes
          ? 'Playback stops when time runs out. Each start resets the timer.'
          : 'Each start begins a new session.'}
      </p>
      <form
        className="save"
        onSubmit={event => {
          event.preventDefault();
          if (!trimmed || duplicate) return;
          savePreset(trimmed);
          setName('');
        }}
      >
        <label>
          Preset name
          <input
            type="text"
            maxLength={40}
            placeholder="Name this exercise"
            value={name}
            onChange={event => setName(event.target.value)}
          />
        </label>
        <button className="key accent" disabled={!trimmed || duplicate}>
          Save
        </button>
      </form>
      {duplicate && <p>Choose a different name.</p>}
      {!stored && (
        <p role="alert">
          Storage unavailable. Changes last only until you close this page.
        </p>
      )}
      {presets.map(p => (
        <div className="saved" key={p.name}>
          <button className="key" onClick={() => recall(p.settings)}>
            {p.name} <small>{p.settings.bpm} BPM</small>
          </button>
          <button
            aria-label={'Remove ' + p.name}
            onClick={() => removePreset(p.name)}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        </div>
      ))}
    </>
  );
}
