import { createMetronome } from '@francoischalifour/metronome';
import {
  useMetronome,
  type MetronomeOptions,
} from '@francoischalifour/react-metronome';
import { Activity, StrictMode, useEffect } from 'react';
import { flushSync } from 'react-dom';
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
      <output>
        {beat}.{subBeat}
      </output>
      <span>{error?.message}</span>
    </>
  );
}

const initialOptions = {
  timeSignature: '5/4',
  subdivision: 3,
  bpm: 120,
} satisfies MetronomeOptions;

function render(
  options: MetronomeOptions = initialOptions,
  mode: 'hidden' | 'visible' = 'visible'
) {
  flushSync(() =>
    root.render(
      <StrictMode>
        <Activity mode={mode}>
          <App {...options} />
        </Activity>
      </StrictMode>
    )
  );
}

const app = { createMetronome, render, events, unmount: () => root.unmount() };
declare global {
  interface Window {
    app: typeof app;
    offline: OfflineAudioContext;
    rendered: Promise<AudioBuffer>;
  }
}
window.app = app;
render();
