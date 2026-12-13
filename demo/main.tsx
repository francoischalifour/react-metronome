import { StrictMode, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { useMetronome } from '../src/index';
import { Display } from './Display';
import { Shortcuts } from './Shortcuts';

const minTempo = 30;
const maxTempo = 300;
const degreesPerBpm = 270 / (maxTempo - minTempo);
const subdivisions = [
  'Quarter notes',
  'Eighth notes',
  'Triplets',
  'Sixteenth notes',
];

function clampTempo(value: number) {
  return Math.min(maxTempo, Math.max(minTempo, value));
}

function App() {
  const [tempo, setTempo] = useState(120);
  const [beats, setBeats] = useState(4);
  const [division, setDivision] = useState(1);
  const [volume, setVolume] = useState(70);
  const [accent, setAccent] = useState(true);
  const [message, setMessage] = useState('');
  const taps = useRef<number[]>([]);
  const { status, error, beat, subBeat, start, stop } = useMetronome({
    tempo,
    beatsPerMeasure: beats,
    subdivision: division,
    volume: volume / 100,
    accent,
  });
  const active = status === 'playing' || status === 'starting';
  const toggle = active ? stop : start;

  function changeTempo(value: number) {
    const next = clampTempo(value);
    setTempo(next);
    setMessage(`${next} beats per minute`);
  }

  function adjust(delta: number) {
    changeTempo(tempo + delta);
  }

  function tap() {
    const now = performance.now();
    const previous = taps.current.at(-1);
    if (previous === undefined || now - previous > 2000) {
      taps.current = [now];
      setMessage('Tap again to set tempo');
      return;
    }
    taps.current = [...taps.current.slice(-4), now];
    const first = taps.current[0];
    if (first !== undefined && first < now) {
      const average = (now - first) / (taps.current.length - 1);
      changeTempo(Math.round(60000 / average));
    }
  }

  return (
    <>
      <main>
        <h1 className="sr-only">React Metronome</h1>
        <Display
          beats={beats}
          division={division}
          beat={beat}
          subBeat={subBeat}
          status={status}
        />
        <output className="sr-only">{message}</output>
        <section aria-label="Tempo">
          <button
            aria-label="Decrease tempo"
            aria-disabled={tempo === minTempo}
            onClick={() => adjust(-1)}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
              <path d="M3 12h18" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
          <TempoDial
            tempo={tempo}
            onChange={value => {
              setMessage('');
              setTempo(value);
            }}
          />
          <button
            aria-label="Increase tempo"
            aria-disabled={tempo === maxTempo}
            onClick={() => adjust(1)}
          >
            <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
              <path
                d="M3 12h18M12 3v18"
                stroke="currentColor"
                strokeWidth="2"
              />
            </svg>
          </button>
        </section>
        <div className="settings">
          <label className="menu">
            Beats per bar
            <select
              className="beats"
              value={beats}
              onChange={e => setBeats(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label className="menu subdivision">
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
          <button
            className="accent"
            role="switch"
            aria-checked={accent}
            onClick={() => setAccent(!accent)}
            onKeyDown={preventRepeat}
          >
            Accent beat 1<span aria-hidden="true">{accent ? 'On' : 'Off'}</span>
          </button>
          <label className="volume">
            Volume <span aria-hidden="true">{volume}%</span>
            <input
              type="range"
              value={volume}
              aria-valuetext={`${volume}%`}
              onChange={event => setVolume(event.target.valueAsNumber)}
            />
          </label>
        </div>
        <div className="actions">
          <button className="play" onClick={toggle} onKeyDown={preventRepeat}>
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="currentColor"
            >
              <path d={active ? 'M1 1h14v14H1z' : 'M2 0L16 8L2 16Z'} />
            </svg>
            {status === 'starting' ? 'Cancel' : active ? 'Stop' : 'Play'}
          </button>
          <button onClick={tap} onKeyDown={preventRepeat}>
            <svg
              aria-hidden="true"
              width="22"
              height="18"
              viewBox="0 0 22 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M0 10h5l3-7 5 12 3-7h6" />
            </svg>
            Tap tempo
          </button>
        </div>
        {error && <p role="alert">{error.message}</p>}
      </main>
      <footer>
        <Shortcuts toggle={toggle} stop={stop} tap={tap} adjust={adjust} />
        <a href="https://github.com/francoischalifour/react-metronome">
          {/* GitHub mark from Primer Octicons (MIT) */}
          <svg
            aria-hidden="true"
            fill="currentColor"
            width="16"
            height="16"
            viewBox="0 0 16 16"
          >
            <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
          </svg>
          GitHub
        </a>
      </footer>
    </>
  );
}

function TempoDial({
  tempo,
  onChange,
}: {
  tempo: number;
  onChange: (value: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<((x: number, y: number) => number) | null>(null);
  const angle = (tempo - minTempo) * degreesPerBpm - 135;

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.preventDefault();
    input.current?.focus({ preventScroll: true });
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const rect = target.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const { clientX, clientY } = event;

    // Scrub the readout in a straight line or turn the outer ring.
    if (Math.hypot(clientX - cx, clientY - cy) < rect.width * 0.3) {
      drag.current = (x, y) => tempo + x - clientX + clientY - y;
      return;
    }
    let previous: number | undefined = Math.atan2(clientY - cy, clientX - cx);
    let value = tempo;
    drag.current = (x, y) => {
      // Angle is unstable near the center. Resume on the other side without a jump.
      if (Math.hypot(x - cx, y - cy) < rect.width * 0.15) {
        previous = undefined;
        return value;
      }
      const current = Math.atan2(y - cy, x - cx);
      const delta = current - (previous ?? current);
      // Take the short arc across the atan2 discontinuity.
      const radians = Math.atan2(Math.sin(delta), Math.cos(delta));
      previous = current;
      value = clampTempo(value + (radians * 180) / Math.PI / degreesPerBpm);
      return value;
    };
  }

  return (
    <div
      className="dial"
      onPointerDown={startDrag}
      onLostPointerCapture={event => {
        if (event.isPrimary) drag.current = null;
      }}
      onPointerMove={event => {
        if (
          !event.isPrimary ||
          !drag.current ||
          !event.currentTarget.hasPointerCapture(event.pointerId)
        )
          return;
        onChange(
          clampTempo(Math.round(drag.current(event.clientX, event.clientY)))
        );
      }}
    >
      <div className="knob" aria-hidden="true">
        <i style={{ transform: `rotate(${angle}deg)` }} />
        <strong>{tempo}</strong>
        <span>BPM</span>
      </div>
      <input
        ref={input}
        aria-label="Tempo in beats per minute"
        type="range"
        min={minTempo}
        max={maxTempo}
        value={tempo}
        aria-valuetext={`${tempo} BPM`}
        onChange={event => onChange(event.target.valueAsNumber)}
      />
    </div>
  );
}

function preventRepeat(event: React.KeyboardEvent) {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
