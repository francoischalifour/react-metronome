import { play, type Position } from './audio';
import { resolveRhythm, type MetronomeOptions, type Rhythm } from './rhythm';
export type { MetronomeOptions } from './rhythm';

type Playback =
  | { status: 'stopped' | 'starting'; error: null }
  | ({ status: 'playing'; error: null } & Position)
  | { status: 'error'; error: Error };

const idle = { status: 'stopped', error: null } as const;

export type MetronomeSnapshot = Playback & Position;

export function createMetronome(
  options: MetronomeOptions = {},
  onChange?: (snapshot: MetronomeSnapshot) => void
) {
  let rhythm = resolveRhythm(options);
  let state: Playback = idle;
  let context: AudioContext | undefined;
  let loop: ReturnType<typeof play> | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  function getSnapshot() {
    return snapshot(state, rhythm);
  }
  function publish(next: Playback) {
    state = next;
    onChange?.(getSnapshot());
  }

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
    if (context) return;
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
    getSnapshot,
    /** Replace all options. Omitted settings return to their defaults. */
    configure(options: MetronomeOptions) {
      const previous = rhythm;
      rhythm = resolveRhythm(options);
      loop?.update(rhythm);
      if (
        state.status !== 'playing' &&
        (previous.bpm !== rhythm.bpm ||
          previous.timeSignature !== rhythm.timeSignature ||
          previous.beatUnit !== rhythm.beatUnit ||
          previous.subdivision !== rhythm.subdivision ||
          previous.beats.length !== rhythm.beats.length ||
          previous.beats.some((beat, i) => beat !== rhythm.beats[i]))
      )
        onChange?.(getSnapshot());
    },
  };
}

function snapshot(state: Playback, rhythm: Rhythm): Playback & Position {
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
        timeSignature: rhythm.timeSignature,
        beatUnit: rhythm.beatUnit,
        subdivision: rhythm.subdivision,
      };
}
