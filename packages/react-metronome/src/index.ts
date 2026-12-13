import {
  createMetronome,
  type MetronomeOptions,
  type MetronomeSnapshot,
} from '@francoischalifour/metronome';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export type { MetronomeOptions } from '@francoischalifour/metronome';

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;
export function useMetronome(options: MetronomeOptions = {}) {
  const mounted = useRef(false);
  const [state, setState] = useState<MetronomeSnapshot>();
  const [player] = useState(() => createMetronome(options, setState));
  const start = useCallback(() => {
    if (mounted.current) player.start();
  }, [player]);
  const {
    bpm,
    beats,
    subdivision,
    swing,
    timeSignature,
    beatUnit,
    alternateBeats,
    crossBeats,
    sound,
    volume,
    practice,
  } = options;
  useCommit(() => {
    player.configure({
      bpm,
      beats,
      subdivision,
      swing,
      timeSignature,
      beatUnit,
      alternateBeats,
      crossBeats,
      sound,
      volume,
      practice,
    });
  }, [
    player,
    bpm,
    beats,
    subdivision,
    swing,
    timeSignature,
    beatUnit,
    alternateBeats,
    crossBeats,
    sound,
    volume,
    practice,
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
