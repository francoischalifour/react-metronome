import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { useMetronome } from '../src/index';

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

  const playing = status === 'playing';
  const starting = status === 'starting';

  function tap() {
    const now = performance.now();
    const previous = taps.current.at(-1);
    if (previous && now - previous > 2000) taps.current = [];
    taps.current = [...taps.current.slice(-4), now];
    const first = taps.current[0];
    if (first !== undefined && first < now) {
      setTempo(
        Math.min(
          300,
          Math.max(
            30,
            Math.round(((taps.current.length - 1) * 60000) / (now - first))
          )
        )
      );
    }
  }

  return (
    <main>
      <header>
        <h1>
          <svg aria-hidden="true" width="25" height="22" viewBox="0 0 25 22">
            <path
              stroke="currentColor"
              strokeWidth="4"
              d="M2 21V1m7 20V9m7 12V9m7 12V9"
            />
          </svg>
          React Metronome
        </h1>
        <a href="https://github.com/francoischalifour/react-metronome">
          GitHub ↗
        </a>
      </header>
      <section aria-label="Tempo">
        <button
          aria-label="Decrease tempo"
          disabled={tempo === 30}
          onClick={() => setTempo(tempo - 1)}
        >
          −
        </button>
        <div className="readout">
          {tempo}
          <small>BPM</small>
        </div>
        <button
          aria-label="Increase tempo"
          disabled={tempo === 300}
          onClick={() => setTempo(tempo + 1)}
        >
          +
        </button>
      </section>
      <input
        aria-label="Tempo in beats per minute"
        type="range"
        min="30"
        max="300"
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
            {[
              'Quarter notes',
              'Eighth notes',
              'Triplets',
              'Sixteenth notes',
            ].map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row actions">
        <button className="play" onClick={playing || starting ? stop : start}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16">
            <path
              d={playing || starting ? 'M1 1h14v14H1z' : 'M2 0L16 8L2 16Z'}
            />
          </svg>
          {starting ? 'Cancel' : playing ? 'Stop' : 'Play'}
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
