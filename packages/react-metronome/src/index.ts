import {
  createMetronome,
  type MetronomeOptions,
  type Metronome,
  type MetronomeSnapshot,
} from '@francoischalifour/metronome';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export type {
  Beat,
  BeatUnit,
  Changes,
  Metronome,
  MetronomeOptions,
  MetronomeSnapshot,
  Position,
  Samples,
  Subdivision,
} from '@francoischalifour/metronome';

/** Live playback state and stable transport controls. */
export type UseMetronomeResult = MetronomeSnapshot &
  Pick<Metronome, 'start' | 'stop'>;

// React renders describe the complete exercise. Reset any props removed since the last render.
const defaults = {
  bpm: undefined,
  pattern: undefined,
  subdivision: undefined,
  swing: undefined,
  timeSignature: undefined,
  beatUnit: undefined,
  polyrhythm: undefined,
  sound: undefined,
  volume: undefined,
  practice: undefined,
  countInBars: undefined,
  durationBars: undefined,
} satisfies Record<keyof MetronomeOptions, undefined>;

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Follow the current pulse. Update options during playback and call start() from a user gesture. */
export function useMetronome(
  options: MetronomeOptions = {}
): UseMetronomeResult {
  const mounted = useRef(false);
  const [state, setState] = useState<MetronomeSnapshot>();
  const [player] = useState(() => createMetronome(options, setState));
  const start = useCallback(() => {
    if (mounted.current) player.start();
  }, [player]);
  useCommit(() => {
    player.configure({ ...defaults, ...options });
  }, [
    player,
    options.bpm,
    options.pattern,
    options.subdivision,
    options.swing,
    options.timeSignature,
    options.beatUnit,
    options.polyrhythm,
    options.sound,
    options.volume,
    options.practice,
    options.countInBars,
    options.durationBars,
  ]);
  useCommit(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      player.stop();
    };
  }, [player]);
  return { ...(state ?? player.getSnapshot()), start, stop: player.stop };
}
