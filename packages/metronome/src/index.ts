import { play } from './audio';
import { resolveRhythm, type Rhythm, type Settings } from './rhythm';
import type {
  Changes,
  Inactive,
  Metronome,
  MetronomeOptions,
  MetronomeSnapshot,
} from './types';

export type { Metronome, MetronomeOptions, MetronomeSnapshot };

type Playback = Inactive | Extract<MetronomeSnapshot, { status: 'playing' }>;

const idle = { status: 'stopped', error: null } as const;

// Only copy supplied values. A later tempo patch must not re-read mutable input.
function copyOptions(options: Changes): Settings {
  const copy: Settings = { ...options };
  if (Array.isArray(copy.beats)) copy.beats = copy.beats.slice();
  if (Array.isArray(copy.timeSignature))
    copy.timeSignature = copy.timeSignature.slice();
  if (Array.isArray(copy.alternateBeats))
    copy.alternateBeats = copy.alternateBeats.slice();
  if (Array.isArray(copy.pattern))
    copy.pattern = copy.pattern.map(value =>
      Array.isArray(value) ? value.slice() : value
    );
  if (copy.practice) copy.practice = { ...copy.practice };
  return copy;
}

/** Create a Web Audio metronome. The optional callback receives playback and position changes. */
export function createMetronome(
  options: MetronomeOptions = {},
  onChange?: (snapshot: MetronomeSnapshot) => void
): Metronome {
  let settings = copyOptions(options);
  let rhythm = resolveRhythm(settings);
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
          loop = play(
            audio,
            rhythm,
            position => {
              clearTimeout(timeout);
              publish({ status: 'playing', ...position, error: null });
            },
            () => {
              release();
              publish({ status: 'completed', error: null });
            }
          );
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
    configure(patch) {
      const next = { ...settings, ...copyOptions(patch) };
      const previous = rhythm;
      rhythm = resolveRhythm(next);
      settings = next;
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

function snapshot(state: Playback, rhythm: Rhythm): MetronomeSnapshot {
  return state.status === 'playing'
    ? state
    : {
        ...state,
        beat: 0,
        subBeat: 0,
        bar: 0,
        countInRemaining: 0,
        isGap: false,
        bpm: rhythm.bpm,
        beats: rhythm.beats,
        timeSignature: rhythm.timeSignature,
        beatUnit: rhythm.beatUnit,
        subdivision: rhythm.subdivision,
      };
}
