import { play, type Position } from './audio';
import type { Rhythm } from './rhythm';

export type Playback =
  | { status: 'stopped' | 'starting'; error: null }
  | ({ status: 'playing'; error: null } & Position)
  | { status: 'error'; error: Error };

export const idle = { status: 'stopped', error: null } as const;

export function createPlayer(publish: (state: Playback) => void) {
  let rhythm: Rhythm;
  let context: AudioContext | undefined;
  let loop: ReturnType<typeof play> | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  let mounted = false;

  function release() {
    clearTimeout(timeout);
    loop?.stop();
    loop = undefined;
    void context?.close();
    context = undefined;
  }

  function fail(reason: unknown) {
    release();
    publish({
      ...idle,
      status: 'error',
      error: reason instanceof Error ? reason : new Error(String(reason)),
    });
  }

  function start() {
    if (!mounted || context) return;
    try {
      const audio = new AudioContext();
      context = audio;
      timeout = setTimeout(
        () => fail(new Error('Audio blocked. Press play to retry.')),
        3000
      );
      void audio
        .resume()
        .then(() => {
          if (context !== audio) return;
          loop = play(audio, rhythm, position => {
            clearTimeout(timeout);
            publish({ status: 'playing', ...position, error: null });
          });
        })
        .catch(error => {
          if (context === audio) fail(error);
        });
      publish({ ...idle, status: 'starting' });
    } catch (error) {
      fail(error);
    }
  }

  function stop() {
    if (!context) return;
    release();
    publish(idle);
  }

  return {
    start,
    stop,
    configure(next: Rhythm) {
      mounted = true;
      rhythm = next;
      loop?.update(next);
    },
    dispose() {
      mounted = false;
      stop();
    },
  };
}

export function snapshot(state: Playback, rhythm: Rhythm): Playback & Position {
  return state.status === 'playing'
    ? state
    : {
        ...state,
        beat: 0,
        subBeat: 0,
        bar: 0,
        isGap: false,
        bpm: rhythm.bpm,
        beats: rhythm.beats,
        subdivision: rhythm.subdivision,
      };
}
