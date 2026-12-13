import { useState } from 'react';

import { bar, type Change, type Settings, type useSessions } from './sessions';

export function RhythmOptions({
  settings,
  change,
}: {
  settings: Settings;
  change: Change;
}) {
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
              const value = event.target.value;
              if (value === 'off') change({ crossBeats: undefined });
              else {
                const [cross, base] = value.split(':');
                change({
                  beats: bar(Number(base)),
                  subdivision: 1,
                  crossBeats: Number(cross),
                  alternateBeats: undefined,
                });
              }
            }}
          >
            <option value="off">Off</option>
            {['3:2', '4:3', '2:3', '3:4', '5:4'].map(ratio => (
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
    </>
  );
}

export function Sessions({
  settings,
  change,
  presets,
  setPresets,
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
      <label className="menu">
        Practice timer
        <select
          className="key"
          value={settings.minutes}
          onChange={e => change({ minutes: Number(e.target.value) })}
        >
          <option value="0">Elapsed time</option>
          {[1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120].map(n => (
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
          setPresets([...presets, { name: trimmed, settings }]);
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
        <button className="key" disabled={!trimmed || duplicate}>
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
            onClick={() => setPresets(presets.filter(item => item !== p))}
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}
