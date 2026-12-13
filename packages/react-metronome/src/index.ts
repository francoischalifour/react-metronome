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

export type { MetronomeOptions, MetronomeSnapshot };

/** Live playback state and stable transport controls. */
export type UseMetronomeResult = MetronomeSnapshot &
  Pick<Metronome, 'start' | 'stop'>;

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
    player.configure(options);
  }, [
    player,
    options.bpm,
    options.beats,
    options.subdivision,
    options.swing,
    options.timeSignature,
    options.beatUnit,
    options.alternateBeats,
    options.crossBeats,
    options.sound,
    options.volume,
    options.practice,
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
