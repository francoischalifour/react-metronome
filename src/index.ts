import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { play, settings, type Rhythm } from './audio';

export interface MetronomeState extends Rhythm {
  playing: boolean;
  beat: number;
  subBeat: number;
  starting: boolean;
  error: Error | null;
}

export interface MetronomeOptions extends Partial<Rhythm> {
  autoplay?: boolean;
  onTick?: (state: MetronomeState) => void;
  onSubtick?: (state: MetronomeState) => void;
  onStart?: (state: MetronomeState) => void;
  onStop?: (state: MetronomeState) => void;
}

const idle = {
  playing: false,
  starting: false,
  beat: 0,
  subBeat: 0,
  error: null,
};

function controller(publish: (state: MetronomeState) => void) {
  let options: MetronomeOptions = {};
  let rhythm: Rhythm;
  let state: MetronomeState;
  let context: AudioContext | undefined;
  let loop: ReturnType<typeof play> | undefined;
  let timeout: ReturnType<typeof setTimeout>;

  function set(position: Omit<MetronomeState, keyof Rhythm>) {
    state = { ...position, ...rhythm };
    publish(state);
  }

  function dispose() {
    clearTimeout(timeout);
    loop?.stop();
    loop = undefined;
    void context?.close();
    context = undefined;
  }

  function fail(reason: unknown) {
    dispose();
    set({
      ...idle,
      error: reason instanceof Error ? reason : new Error(String(reason)),
    });
  }

  async function start() {
    if (context) return;
    let audio: AudioContext;
    try {
      audio = new AudioContext();
    } catch (error) {
      fail(error);
      return;
    }
    try {
      context = audio;
      set({ ...idle, starting: true });
      timeout = setTimeout(
        () => fail(new Error('Audio blocked. Press play to retry.')),
        3000
      );
      await audio.resume();
      if (context !== audio) return;
      clearTimeout(timeout);
      loop = play(audio, rhythm, (beat, subBeat, notify) => {
        set({ ...idle, playing: true, beat, subBeat });
        if (!notify) return;
        if (subBeat === 1) options.onTick?.(state);
        if (context === audio) options.onSubtick?.(state);
      });
      set({ ...idle, playing: true });
    } catch (error) {
      if (context === audio) fail(error);
      return;
    }
    options.onStart?.(state);
  }

  function stop() {
    if (!context) return;
    const started = Boolean(loop);
    dispose();
    set(idle);
    if (started) options.onStop?.(state);
  }

  function toggle() {
    if (context) stop();
    else void start();
  }

  return {
    configure(next: Rhythm, callbacks: MetronomeOptions) {
      rhythm = next;
      options = callbacks;
      loop?.update(next);
    },
    dispose,
    controls: { start, stop, toggle },
  };
}

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useMetronome(options: MetronomeOptions = {}) {
  const rhythm = settings(options);
  const [position, setPosition] =
    useState<Omit<MetronomeState, keyof Rhythm>>(idle);
  const [engine] = useState(() => controller(setPosition));
  const autoplay = useRef(options.autoplay);
  useCommit(() => {
    engine.configure(rhythm, options);
  });
  useCommit(() => {
    if (autoplay.current) void engine.controls.start();
    return engine.dispose;
  }, [engine]);
  return { ...position, ...rhythm, ...engine.controls };
}

export type MetronomeControls = ReturnType<typeof useMetronome>;
export interface MetronomeProps extends MetronomeOptions {
  render?: (
    controls: MetronomeControls & {
      onPlay: () => void;
      onTempoChange: (value: number | string) => void;
      onBpmChange: (value: number | string) => void;
    }
  ) => ReactNode;
}

export function Metronome({ render, ...options }: MetronomeProps): ReactNode {
  const [tempo, setTempo] = useState(options.tempo);
  const [previous, setPrevious] = useState(options.tempo);
  if (!Object.is(previous, options.tempo)) {
    setPrevious(options.tempo);
    setTempo(options.tempo);
  }
  const controls = useMetronome({ ...options, tempo });
  function change(value: number | string) {
    setTempo(Number(value));
  }
  return (
    render?.({
      ...controls,
      onPlay: controls.toggle,
      onTempoChange: change,
      onBpmChange: change,
    }) ?? null
  );
}

export default Metronome;
