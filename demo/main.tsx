import { useMetronome } from '@francoischalifour/react-metronome';
import { StrictMode, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';

import { Display } from './Display';
import { Practice } from './Practice';
import { Subdivision, TimeSignature } from './RhythmSelect';
import { useSessions, meterSettings, editBeat } from './sessions';
import { Shortcuts } from './Shortcuts';
import { TempoControls, clampTempo } from './TempoControls';
import { Timer } from './Timer';
import { useTapTempo } from './useTapTempo';
import { useWebMCP } from './webmcp';

function App() {
  const session = useSessions();
  const { settings, change } = session;
  const {
    bpm,
    pattern,
    countInBars,
    durationBars,
    subdivision,
    swing,
    volume,
    practice,
    timeSignature,
    beatUnit,
    polyrhythm,
    sound,
    minutes,
  } = settings;
  const [message, setMessage] = useState('');
  const {
    status,
    error,
    beat,
    subBeat,
    start,
    stop,
    bpm: playingBpm,
    pattern: playingBeats,
    timeSignature: playingSignature,
    beatUnit: playingUnit,
    subdivision: playingSubdivision,
    isGap,
    bar: barNumber,
    countInRemaining,
  } = useMetronome({
    bpm,
    pattern,
    countInBars,
    durationBars,
    subdivision,
    swing,
    volume: volume / 100,
    timeSignature,
    beatUnit,
    polyrhythm,
    sound,
    practice,
  });
  const index =
    typeof timeSignature === 'string' || barNumber === 0
      ? 0
      : (barNumber - 1) % timeSignature.length;
  const expected =
    typeof timeSignature === 'string' ? timeSignature : timeSignature[index];
  const tempo = practice && 'stepBpm' in practice ? playingBpm : bpm;
  const active = status === 'playing' || status === 'starting';
  function toggle() {
    if (active) return stop();
    // iOS can silence ambient Web Audio even while the clock is running.
    const { audioSession } = navigator as Navigator & {
      audioSession?: { type: string };
    };
    if (audioSession) audioSession.type = 'playback';
    start();
  }
  const { tapping, tap } = useTapTempo(changeTempo);

  const elapsedRef = useRef(0);
  useWebMCP({
    session,
    toggle,
    stop,
    tap,
    elapsedRef,
    playback: {
      status,
      error: error?.message,
      bpm: playingBpm,
      bar: barNumber,
      countInRemaining,
      beat,
      subBeat,
      pattern: playingBeats,
      timeSignature: playingSignature,
      beatUnit: playingUnit,
      subdivision: playingSubdivision,
      isGap,
    },
  });

  // Keep the light below rapid flashing rates, even with one-beat bars.
  const downbeat =
    session.downbeatLight &&
    !isGap &&
    beat === 1 &&
    (playingBeats.length > 1 || playingBpm <= 180)
      ? barNumber
      : undefined;

  function changeTempo(value: number) {
    const next = clampTempo(value);
    change({ bpm: next });
    setMessage(`${next} beats per minute`);
  }

  function adjust(delta: number) {
    changeTempo(tempo + delta);
  }

  return (
    <>
      <main>
        <h1 className="sr-only">Metronome</h1>
        <Display
          beats={playingBeats}
          pending={
            expected !== playingSignature ||
            pattern[index]?.length !== playingBeats.length
          }
          countInRemaining={countInRemaining}
          clock={
            <Timer
              elapsedRef={elapsedRef}
              playing={status === 'playing' && !countInRemaining}
              minutes={minutes}
              stop={stop}
            />
          }
          isGap={isGap}
          onBeat={beat => change(editBeat(pattern, index, beat))}
          subdivision={playingSubdivision}
          beat={beat}
          subBeat={subBeat}
          status={status}
          tapping={tapping}
        />
        <output className="sr-only">{message}</output>
        <TempoControls
          bpm={tempo}
          beatUnit={playingUnit}
          downbeat={downbeat}
          adjust={adjust}
          onChange={value => {
            setMessage('');
            change({ bpm: value });
          }}
        />
        <div className="settings">
          <TimeSignature
            value={playingSignature}
            onChange={value => change(meterSettings(value))}
          />
          <Subdivision
            value={subdivision}
            onChange={value =>
              change({
                subdivision: value,
                swing: value % 2 ? undefined : swing,
              })
            }
          />
          <Practice {...session} />
          <label className="volume">
            Volume <span aria-hidden="true">{volume}%</span>
            <input
              type="range"
              value={volume}
              aria-valuetext={`${volume}%`}
              onChange={event => change({ volume: event.target.valueAsNumber })}
            />
          </label>
        </div>
        <div className="actions">
          <button
            className="key accent"
            aria-keyshortcuts={session.shortcuts ? 'Space' : undefined}
            onClick={toggle}
            onKeyDown={preventRepeat}
          >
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
          <button
            className="key tap"
            onPointerDown={event => {
              if (event.isPrimary && event.button === 0) tap();
            }}
            onKeyDown={event => {
              if (
                event.key === 'Enter' ||
                (!session.shortcuts && event.key === ' ')
              ) {
                event.preventDefault();
                if (!event.repeat) tap();
              }
            }}
            onClick={event => {
              // Assistive technology can activate a button without a press.
              if (event.detail === 0) tap();
            }}
          >
            Tap tempo
          </button>
        </div>
        {error && <p role="alert">{error.message}</p>}
      </main>
      <footer>
        <Shortcuts
          enabled={session.shortcuts}
          setEnabled={session.setShortcuts}
          toggle={toggle}
          stop={stop}
          tap={tap}
          adjust={adjust}
        />
        <a href="https://github.com/francoischalifour/metronome">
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

function preventRepeat(event: React.KeyboardEvent) {
  if (event.repeat && event.key === 'Enter') event.preventDefault();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      navigator.serviceWorker.register('/sw.js').catch(error => {
        console.warn('Offline playback unavailable', error);
      });
    },
    { once: true }
  );
}
