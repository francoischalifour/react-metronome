type Click = 'accent' | 'regular' | 'silent';
export type Beat = Click | { readonly clicks: readonly Click[] };

export interface Samples {
  /** Sampling frequency of both mono PCM buffers, in Hz. */
  readonly sampleRate: number;
  /** Normalized mono PCM, up to one second. */
  readonly regular: Float32Array;
  /** Defaults to the regular sample at full volume, with quieter regular clicks. */
  readonly accent?: Float32Array;
}

export type BeatUnit =
  | 'whole'
  | 'half'
  | 'quarter'
  | 'eighth'
  | 'sixteenth'
  | 'thirty-second'
  | 'dotted-quarter';
export type Subdivision = 1 | 2 | 3 | 4;

interface Gaps {
  /** Audible bars per cycle, from 1 to 64. */
  playBars: number;
  /** Silent bars per cycle, from 1 to 64. */
  silentBars: number;
}

interface Ramp {
  /** Bars between steps, including silent bars, from 1 to 64. */
  everyBars: number;
  /** Positive BPM increment or decrement, from 1 to 380. */
  stepBpm: number;
  /** Final tempo, from 20 to 400 BPM. */
  targetBpm: number;
}

type Without<T> = { [K in keyof T]?: never };

interface Omissions {
  /** Probability of independently skipping each click, from 0 to 1. */
  omitProbability: number;
}

type Practice =
  | (Gaps & Ramp & Partial<Omissions>)
  | (Gaps & Without<Ramp> & Partial<Omissions>)
  | (Ramp & Without<Gaps> & Partial<Omissions>)
  | (Omissions & Without<Gaps & Ramp>);

type Pattern = readonly Beat[];

/** Shared by createMetronome() and useMetronome(). */
export interface MetronomeOptions {
  /** A written meter, additive grouping or full loop, e.g. ['4/4', '2+2+3/8']. */
  timeSignature?: string | readonly string[];
  /** Note value counted by BPM. It must divide every bar into whole pulses. */
  beatUnit?: BeatUnit;
  /** One entry per pulse, or one pattern per bar. Use { clicks: [...] } for individual subdivisions. */
  pattern?: Pattern | readonly Pattern[];
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** Clicks per beat, including the beat itself. Defaults to 1, or 2 with swing. */
  subdivision?: Subdivision;
  /** First share of each pair, from 0.5 to 0.75. Use 2 / 3 for shuffle. */
  swing?: number;
  /** Evenly spaced clicks of a second voice per bar, from 2 to 16. */
  polyrhythm?: number;
  /** Main click preset or mono PCM samples. Defaults to 'sine'. */
  sound?: 'sine' | 'wood' | 'bell' | Samples;
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Full bars of audible pulses before bar one. Applied on start. */
  countInBars?: number;
  /** Number of exercise bars, including silent bars. Omit to loop. Applied on start. */
  durationBars?: number;
  /** Combine gaps, tempo steps and random omissions. Omit for steady time. */
  practice?: Practice;
}

/** Explicit undefined restores the default. */
export type Changes = {
  [K in keyof MetronomeOptions]?: MetronomeOptions[K] | undefined;
};

interface CurrentMeter {
  /** Current tempo, including training steps. */
  readonly bpm: number;
  /** Written signature of the current bar, including its grouping. */
  readonly timeSignature: string;
  /** Note value counted by BPM in this bar. */
  readonly beatUnit: BeatUnit;
  /** Ordered pattern in the current bar. */
  readonly pattern: Pattern;
  /** Actual clicks per beat, including the pulse itself. */
  readonly subdivision: Subdivision;
}

export interface Position extends CurrentMeter {
  /** One-based exercise bar, or zero during count-in. */
  readonly bar: number;
  /** Count-in bars remaining, including this one. Zero during the exercise. */
  readonly countInRemaining: number;
  /** One-based pulse within the current bar. */
  readonly beat: number;
  /** One-based click within the pulse. */
  readonly subBeat: number;
  /** True during a scheduled silent bar. */
  readonly isGap: boolean;
}

export type Inactive =
  | { readonly status: 'stopped'; readonly error: null }
  | { readonly status: 'starting'; readonly error: null }
  | { readonly status: 'completed'; readonly error: null }
  | { readonly status: 'error'; readonly error: Error };

/** Read-only playback state. All three counters are zero outside playback. */
export type MetronomeSnapshot =
  | (Position & { readonly status: 'playing'; readonly error: null })
  | (CurrentMeter &
      Inactive & {
        readonly bar: 0;
        readonly countInRemaining: 0;
        readonly beat: 0;
        readonly subBeat: 0;
        readonly isGap: false;
      });

/** A standalone player. No audio resources are allocated until start(). */
export interface Metronome {
  /** Start on beat one from a user gesture. Repeated starts are ignored. */
  readonly start: () => void;
  /** Silence playback immediately, or clear a completed or failed session. The audio context stays ready briefly for a restart. */
  readonly stop: () => void;
  /** Read the current playback state without subscribing. */
  readonly getSnapshot: () => MetronomeSnapshot;
  /** Change selected settings. Use undefined to clear an option. Practice is replaced as a whole. */
  readonly configure: (options: Changes) => void;
}
