import { useEffect, useLayoutEffect, useMemo, useState } from 'react';

import { createPlayer, idle, snapshot, type Playback } from './player';
import { resolveRhythm, type MetronomeOptions } from './rhythm';
export type { MetronomeOptions } from './rhythm';

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Read the beat within the bar and the click within that beat. Both count from one
 * while playing and are zero otherwise. Options can change during playback.
 */
export function useMetronome({
  bpm,
  beats,
  subdivision,
  swing,
  alternateBeats,
  crossBeats,
  sound,
  volume,
  practice,
}: MetronomeOptions = {}) {
  const rhythm = useMemo(
    () =>
      resolveRhythm({
        bpm,
        beats,
        subdivision,
        swing,
        alternateBeats,
        crossBeats,
        sound,
        volume,
        practice,
      }),
    [
      bpm,
      beats,
      subdivision,
      swing,
      alternateBeats,
      crossBeats,
      sound,
      volume,
      practice,
    ]
  );
  const [state, setState] = useState<Playback>(idle);
  const [player] = useState(() => createPlayer(setState));
  useCommit(() => player.configure(rhythm), [player, rhythm]);
  useCommit(() => () => player.dispose(), [player]);
  return { ...snapshot(state, rhythm), start: player.start, stop: player.stop };
}
