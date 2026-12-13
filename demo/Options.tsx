import { useState } from 'react';

import {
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
  const { beats, subdivision, sound, crossBeats, alternateBeats } = settings;
  const layers = crossBeats ? crossBeats + ':' + beats.length : 'off';
  return (
    <>
      <div className="practice-settings">
        <label className="menu">
          Feel
          <select
            className="key"
            value={typeof subdivision === 'number' ? 'straight' : subdivision}
            onChange={event => {
              const value = event.target.value;
              change({
                subdivision:
                  value === 'swing' || value === 'shuffle' ? value : 2,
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
        <label className="menu">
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
        <label className="menu">
          Alternate bar
          <select
            className="key"
            value={alternateBeats ?? 0}
            onChange={event => {
              const length = Number(event.target.value);
              change(
                length
                  ? { alternateBeats: length, crossBeats: undefined }
                  : { alternateBeats: undefined }
              );
            }}
          >
            <option value="0">Off</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} {i ? 'beats' : 'beat'}
              </option>
            ))}
          </select>
        </label>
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
      {typeof subdivision === 'string' && (
        <p>
          {subdivision === 'swing'
            ? 'Swing splits each beat 60/40.'
            : 'Shuffle uses the first and last triplet positions.'}
        </p>
      )}
      <p>
        {crossBeats
          ? `Hear ${crossBeats} evenly spaced high clicks against ${beats.length} beats. Both parts meet on beat one.`
          : alternateBeats
            ? `Alternate bars of ${beats.length} and ${alternateBeats} beats at the same pulse.`
            : 'Choose a second pulse across the bar or change the length of every other bar.'}
      </p>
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
