import { useEffect, useLayoutEffect, useState } from 'react';

import { play, validate, type Rhythm } from './audio';

export type MetronomeOptions = Partial<Rhythm>;

type Playback =
  | { status: 'stopped' | 'starting'; beat: 0; subBeat: 0; error: null }
  | { status: 'playing'; beat: number; subBeat: number; error: null }
  | { status: 'error'; beat: 0; subBeat: 0; error: Error };

const idle = { status: 'stopped', beat: 0, subBeat: 0, error: null } as const;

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
          loop = play(audio, rhythm, (beat, subBeat) => {
            clearTimeout(timeout);
            publish({ status: 'playing', beat, subBeat, error: null });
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
      release();
    },
  };
}

const useCommit = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function useMetronome({
  tempo = 120,
  beatsPerMeasure = 4,
  subdivision = 1,
  accent = true,
  volume = 1,
}: MetronomeOptions = {}) {
  validate({ tempo, beatsPerMeasure, subdivision, accent, volume });
  const [state, setState] = useState<Playback>(idle);
  const [player] = useState(() => createPlayer(setState));
  useCommit(() => {
    player.configure({ tempo, beatsPerMeasure, subdivision, accent, volume });
  }, [player, tempo, beatsPerMeasure, subdivision, accent, volume]);
  useCommit(() => () => player.dispose(), [player]);
  return { ...state, start: player.start, stop: player.stop };
}
