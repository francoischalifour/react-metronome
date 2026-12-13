import {
  useMetronome,
  type MetronomeOptions,
} from '@francoischalifour/react-metronome';
import { Activity, StrictMode, useEffect } from 'react';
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
      <button onClick={() => render({ ...options, bpm: 200 })}>
        {options.bpm}
      </button>
      <output
        data-beats={options.beatsPerBar}
        data-division={options.subdivision}
      >
        {beat}.{subBeat}
      </output>
      <span>{error?.message}</span>
    </>
  );
}

const initialOptions = { beatsPerBar: 5, subdivision: 3, bpm: 120 };

function render(
  options: MetronomeOptions = initialOptions,
  mode: 'hidden' | 'visible' = 'visible'
) {
  root.render(
    <StrictMode>
      <Activity mode={mode}>
        <App {...options} />
      </Activity>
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
render();
