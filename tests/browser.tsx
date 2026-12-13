import {
  useMetronome,
  type MetronomeOptions,
} from '@francoischalifour/react-metronome';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';

const root = createRoot(
  document.body.appendChild(document.createElement('main'))
);
const events: string[] = [];

function App(options: MetronomeOptions) {
  const { status, beat, subBeat, error, start, stop } = useMetronome(options);
  useEffect(() => {
    events.push(status === 'playing' ? beat + '.' + subBeat : status);
  }, [status, beat, subBeat]);
  const active = status === 'playing' || status === 'starting';
  return (
    <>
      <button onClick={active ? stop : start}>
        {status === 'starting'
          ? 'Cancel'
          : status === 'playing'
            ? 'Stop'
            : 'Start'}
      </button>
      <button onClick={() => render({ ...options, tempo: 200 })}>
        {options.tempo}
      </button>
      <output data-division={options.subdivision}>
        {beat}.{subBeat}
      </output>
      <span>{error?.message}</span>
    </>
  );
}

function render(options: MetronomeOptions) {
  root.render(
    <StrictMode>
      <App {...options} />
    </StrictMode>
  );
}

const app = { render, events, unmount: () => root.unmount() };
declare global {
  interface Window {
    app: typeof app;
    offline: OfflineAudioContext;
    rendered: Promise<AudioBuffer>;
  }
}
window.app = app;
render({ beatsPerMeasure: 5, subdivision: 3, tempo: 120 });
