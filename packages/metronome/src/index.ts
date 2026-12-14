import { play } from './audio';
import { resolveRhythm, sameMeter, type Rhythm } from './rhythm';
import type {
  Beat,
  BeatUnit,
  Changes,
  Inactive,
  Metronome,
  MetronomeOptions,
  MetronomeSnapshot,
  Position,
  Samples,
  Subdivision,
} from './types';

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
};

// Audio Session API, available in Safari 16.4+.
interface AudioSession {
  type: string;
}

type Playback = Inactive | Extract<MetronomeSnapshot, { status: 'playing' }>;

const idle = { status: 'stopped', error: null } as const;

function copyBeat(beat: Beat): Beat {
  return typeof beat === 'string' ? beat : { clicks: beat.clicks.slice() };
}

function copySample(samples: Float32Array, rate: number) {
  if (
    !(samples instanceof Float32Array) ||
    !samples.length ||
    samples.length > rate
  )
    throw new RangeError('Expected up to one second of mono PCM');
  const copy = new Float32Array(samples);
  for (const value of copy) {
    if (!(value >= -1 && value <= 1))
      throw new RangeError('PCM values must be between -1 and 1');
  }
  return copy;
}

// React recreates inline sound objects on every render. The same samples at
// the same rate are the same sound.
function sameSound(a: Changes['sound'], b: Changes['sound']) {
  return (
    a === b ||
    (typeof a === 'object' &&
      typeof b === 'object' &&
      a.sampleRate === b.sampleRate &&
      a.regular === b.regular &&
      a.accent === b.accent)
  );
}

// A later tempo patch must not re-read mutable input.
function copyOptions(
  options: Changes,
  previous?: { input: Changes['sound']; value: Changes['sound'] }
): Changes {
  if (
    'beats' in options ||
    'alternateBeats' in options ||
    'crossBeats' in options
  )
    throw new TypeError('Use timeSignature, pattern and polyrhythm');
  const copy: Changes = { ...options };
  if (Array.isArray(copy.timeSignature))
    copy.timeSignature = copy.timeSignature.slice();
  if (Array.isArray(copy.pattern))
    copy.pattern = Array.isArray(copy.pattern[0])
      ? copy.pattern.map(row => row.map(copyBeat))
      : copy.pattern.map(copyBeat);
  if (copy.practice) copy.practice = { ...copy.practice };
  if (copy.sound === null) throw new TypeError('Unknown click sound');
  if (typeof copy.sound === 'object') {
    if (previous && sameSound(copy.sound, previous.input)) {
      copy.sound = previous.value;
      return copy;
    }
    const { sampleRate, regular, accent } = copy.sound;
    if (
      !Number.isFinite(sampleRate) ||
      sampleRate < 8000 ||
      sampleRate > 192000
    )
      throw new RangeError('Expected a sample rate from 8000 to 192000 Hz');
    copy.sound = {
      sampleRate,
      regular: copySample(regular, sampleRate),
      ...(accent === undefined
        ? {}
        : { accent: copySample(accent, sampleRate) }),
    };
  }
  return copy;
}

/** Create a Web Audio metronome. The optional callback receives playback and position changes. */
export function createMetronome(
  options: MetronomeOptions = {},
  onChange?: (snapshot: MetronomeSnapshot) => void
): Metronome {
  let settings = copyOptions(options);
  let inputSound = options.sound;
  let rhythm = resolveRhythm(settings);
  let state: Playback = idle;
  let context: AudioContext | undefined;
  let warm: AudioContext | undefined;
  let idleTimeout: ReturnType<typeof setTimeout>;
  let loop: ReturnType<typeof play> | undefined;
  let timeout: ReturnType<typeof setTimeout>;
  function getSnapshot() {
    return snapshot(state, rhythm);
  }
  function publish(next: Playback) {
    state = next;
    onChange?.(getSnapshot());
  }

  function closeIdleContext() {
    void warm?.close();
    warm = undefined;
  }

  function release(keepWarm = false) {
    clearTimeout(timeout);
    loop?.stop();
    loop = undefined;
    if (keepWarm && context?.state === 'running') {
      // Keep the output clock moving across short pauses between takes.
      warm = context;
      idleTimeout = setTimeout(closeIdleContext, 5000);
    } else {
      void context?.close();
    }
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
      clearTimeout(idleTimeout);
      if (warm && warm.state !== 'running') closeIdleContext();
      // On iOS, play through the ringer switch like other music apps.
      const session = (globalThis.navigator as { audioSession?: AudioSession })
        ?.audioSession;
      if (session) session.type = 'playback';
      const audio = warm ?? new AudioContext({ latencyHint: 'interactive' });
      warm = undefined;
      context = audio;
      // The system can suspend or close the output during playback, e.g. for
      // a phone call. Resume it, or report an output that cannot recover.
      // A closed context rejects resume().
      audio.onstatechange = () => {
        if (context !== audio || !loop || audio.state === 'running') return;
        audio.resume().catch(() => {
          if (context === audio)
            fail(new Error('Audio output stopped. Press play to restart.'));
        });
      };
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
              if (state.status === 'starting') clearTimeout(timeout);
              publish({ status: 'playing', ...position, error: null });
            },
            () => {
              release(true);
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
    if (context) release(loop !== undefined);
    // Also clear a completed session or an error.
    else if (state.status === 'stopped') return;
    publish(idle);
  }

  return {
    start,
    stop,
    getSnapshot,
    configure(patch) {
      const next = {
        ...settings,
        ...copyOptions(patch, { input: inputSound, value: settings.sound }),
      };
      const previous = rhythm;
      rhythm = resolveRhythm(next);
      settings = next;
      if ('sound' in patch) inputSound = patch.sound;
      loop?.update(rhythm);
      if (
        state.status !== 'playing' &&
        (previous.bpm !== rhythm.bpm ||
          previous.subdivision !== rhythm.subdivision ||
          !sameMeter(previous, rhythm))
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
        pattern: rhythm.pattern,
        timeSignature: rhythm.timeSignature,
        beatUnit: rhythm.beatUnit,
        subdivision: rhythm.subdivision,
      };
}
