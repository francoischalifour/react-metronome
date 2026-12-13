import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Metronome, {
  type MetronomeOptions,
  type MetronomeControls,
} from 'react-metronome';

const root = createRoot(
  document.body.appendChild(document.createElement('main'))
);
const events: string[] = [];
let controls: MetronomeControls;

function render(options: MetronomeOptions) {
  root.render(
    <StrictMode>
      <Metronome
        {...options}
        onTick={s => events.push('beat ' + s.beat)}
        onSubtick={s => events.push(s.beat + '.' + s.subBeat)}
        onStart={() => events.push('start')}
        onStop={() => events.push('stop')}
        render={value => {
          controls = value;
          return (
            <>
              <button onClick={value.onPlay}>
                {value.starting ? 'Cancel' : value.playing ? 'Stop' : 'Start'}
              </button>
              <button onClick={() => value.onTempoChange('200')}>
                {value.tempo}
              </button>
              <span>{value.error?.message}</span>
            </>
          );
        }}
      />
    </StrictMode>
  );
}

export const app = {
  render,
  events,
  unmount: () => root.unmount(),
  get controls() {
    return controls;
  },
};
declare global {
  interface Window {
    app: typeof app;
    offline: OfflineAudioContext;
    rendered: Promise<AudioBuffer>;
  }
}
window.app = app;
render({ beatsPerMeasure: 5, subdivision: 3, tempo: 120 });
