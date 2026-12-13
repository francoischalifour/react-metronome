import { createPlayer, idle, snapshot, type Playback } from './player';
import { resolveRhythm, type MetronomeOptions } from './rhythm';

export type { MetronomeOptions } from './rhythm';

export function createMetronome(
  options: MetronomeOptions = {},
  onChange?: (state: ReturnType<typeof snapshot>) => void
) {
  let rhythm = resolveRhythm(options);
  let state: Playback = idle;
  const player = createPlayer(next => {
    state = next;
    onChange?.(getSnapshot());
  });
  player.configure(rhythm);

  function getSnapshot() {
    return snapshot(state, rhythm);
  }

  return {
    start: player.start,
    stop: player.stop,
    getSnapshot,
    /** Replace all options. Omitted settings return to their defaults. */
    configure(options: MetronomeOptions) {
      rhythm = resolveRhythm(options);
      player.configure(rhythm);
    },
  };
}
