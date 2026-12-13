import { useEffect, useLayoutEffect, useMemo, useState } from 'react';

import { play, type Position } from './audio';
import { resolveRhythm, type MetronomeOptions, type Rhythm } from './rhythm';
export type { MetronomeOptions } from './rhythm';

type Playback =
  | { status: 'stopped' | 'starting'; error: null }
  | ({ status: 'playing'; error: null } & Position)
  | { status: 'error'; error: Error };

type Metronome = Playback &
  Position & {
    /** Start on beat one. Call from a user gesture to enable audio. */
    start: () => void;
    /** Cancel startup or stop playback and reset the position. */
    stop: () => void;
  };

const idle = { status: 'stopped', error: null } as const;

function createPlayer(publish: (state: Playback) => void) {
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
      publish({ ...idle, status: 'starting' });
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

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Read the beat within the bar and the click within that beat. Both count from one
 * while playing and are zero otherwise. Options can change during playback.
 */
export function useMetronome({
  bpm,
  beats,
  subdivision,
  alternateBeats,
  crossBeats,
  sound,
  volume,
  practice,
}: MetronomeOptions = {}): Metronome {
  const rhythm = useMemo(
    () =>
      resolveRhythm({
        bpm,
        beats,
        subdivision,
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
  const position =
    state.status === 'playing'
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
  return { ...position, start: player.start, stop: player.stop };
}
