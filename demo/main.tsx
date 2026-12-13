import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { useMetronome } from '../src/index';

const minTempo = 30;
const maxTempo = 300;
const subdivisions = [
  'Quarter notes',
  'Eighth notes',
  'Triplets',
  'Sixteenth notes',
];

function App() {
  const [tempo, setTempo] = useState(120);
  const [beats, setBeats] = useState(4);
  const [division, setDivision] = useState(1);
  const taps = useRef<number[]>([]);
  const { status, error, beat, subBeat, start, stop } = useMetronome({
    tempo,
    beatsPerMeasure: beats,
    subdivision: division,
  });

  const active = status === 'playing' || status === 'starting';

  function tap() {
    const now = performance.now();
    const previous = taps.current.at(-1);
    if (previous !== undefined && now - previous > 2000) taps.current = [];
    taps.current = [...taps.current.slice(-4), now];
    const first = taps.current[0];
    if (first !== undefined && first < now) {
      const average = (now - first) / (taps.current.length - 1);
      setTempo(
        Math.min(maxTempo, Math.max(minTempo, Math.round(60000 / average)))
      );
    }
  }

  return (
    <main>
      <header>
        <h1>
          <svg aria-hidden="true" width="21" height="18" viewBox="0 0 25 22">
            <path
              stroke="currentColor"
              strokeWidth="4"
              d="M2 21V1m7 20V9m7 12V9m7 12V9"
            />
          </svg>
          React Metronome
        </h1>
        <a href="https://github.com/francoischalifour/react-metronome">
          GitHub
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16">
            <path
              d="M3 13 13 3M4 3h9v9"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            />
          </svg>
        </a>
      </header>
      <section aria-label="Tempo">
        <button
          aria-label="Decrease tempo"
          disabled={tempo === minTempo}
          onClick={() => setTempo(tempo - 1)}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
            <path d="M3 12h18" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
        <output className="readout" aria-label="Current BPM">
          {tempo}
        </output>
        <button
          aria-label="Increase tempo"
          disabled={tempo === maxTempo}
          onClick={() => setTempo(tempo + 1)}
        >
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24">
            <path d="M3 12h18M12 3v18" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
        <small>BPM</small>
      </section>
      <input
        aria-label="Tempo in beats per minute"
        type="range"
        style={{
          backgroundSize: `${(100 * (tempo - minTempo)) / (maxTempo - minTempo)}% 4px, 100% 4px`,
        }}
        min={minTempo}
        max={maxTempo}
        value={tempo}
        onChange={event => setTempo(event.target.valueAsNumber)}
      />
      <div className="meter" aria-hidden="true">
        {Array.from({ length: beats }, (_, i) => (
          <div key={i}>
            <div className="pulses">
              {Array.from({ length: division }, (_, j) => (
                <i
                  key={j}
                  className={
                    beat === i + 1 && subBeat === j + 1 ? 'active' : ''
                  }
                />
              ))}
            </div>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="row">
        <label>
          Beats per bar
          <select
            value={beats}
            onChange={e => setBeats(Number(e.target.value))}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>
        </label>
        <label>
          Subdivision
          <select
            value={division}
            onChange={e => setDivision(Number(e.target.value))}
          >
            {subdivisions.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row actions">
        <button className="play" onClick={active ? stop : start}>
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="currentColor"
          >
            <path d={active ? 'M1 1h14v14H1z' : 'M2 0L16 8L2 16Z'} />
          </svg>
          {status === 'starting' ? 'Cancel' : active ? 'Stop' : 'Play'}
        </button>
        <button onClick={tap}>Tap tempo</button>
      </div>
      {error && <p role="alert">{error.message}</p>}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
