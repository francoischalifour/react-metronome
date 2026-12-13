export type Beat = 'accent' | 'regular' | 'silent';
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

type MeterOptions =
  | {
      /** A written meter, additive grouping or full loop, e.g. ['4/4', '2+2+3/8']. */
      timeSignature?: string | readonly string[];
      /** Note value counted by BPM. It must divide every bar into whole pulses. */
      beatUnit?: BeatUnit;
      /** One entry per pulse, or one pattern per bar in a sequence. */
      pattern?: Pattern | readonly Pattern[];
      beats?: never;
      alternateBeats?: never;
    }
  | {
      timeSignature?: string | readonly string[];
      beatUnit?: BeatUnit;
      pattern?: never;
      /** @deprecated Use pattern for accents and rests. */
      beats: Pattern;
      alternateBeats?: never;
    }
  | {
      timeSignature?: never;
      beatUnit?: never;
      pattern?: never;
      /** @deprecated Use timeSignature for meter and pattern for accents. */
      beats?: number | Pattern;
      /** @deprecated Pass the entire repeating sequence in timeSignature. */
      alternateBeats?: number | readonly number[];
    };

/** Shared by createMetronome() and useMetronome(). */
export type MetronomeOptions = MeterOptions & {
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** Clicks per beat, including the beat itself. Use 1–4. Defaults to 1, or 2 with swing. Named presets are legacy. */
  subdivision?: Subdivision | 'swing' | 'shuffle';
  /** First share of each pair, from 0.5 to 0.75. Use 2 / 3 for shuffle. */
  swing?: number;
  /** Evenly spaced clicks of a second voice per bar, from 2 to 16. */
  crossBeats?: number;
  /** Main click timbre. Defaults to 'sine'. */
  sound?: 'sine' | 'wood' | 'bell';
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Full bars of audible pulses before bar one. Applied on start. */
  countInBars?: number;
  /** Number of exercise bars, including silent bars. Omit to loop. Applied on start. */
  durationBars?: number;
  /** Combine gaps, tempo steps and random omissions. Omit for steady time. */
  practice?: Practice;
};

/** An omitted key leaves the setting alone. Explicit undefined restores its default. */
type Patch<T> = T extends unknown
  ? { [K in keyof T]?: T[K] | undefined }
  : never;
export type Changes = Patch<MetronomeOptions>;

interface CurrentMeter {
  /** Current tempo, including training steps. */
  readonly bpm: number;
  /** Written signature of the current bar, including its grouping. */
  readonly timeSignature: string;
  /** Note value counted by BPM in this bar. */
  readonly beatUnit: BeatUnit;
  /** Ordered pattern in the current bar. */
  readonly beats: readonly Beat[];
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
  /** Cancel startup or stop playback, releasing the audio context. */
  readonly stop: () => void;
  /** Read the current playback state without subscribing. */
  readonly getSnapshot: () => MetronomeSnapshot;
  /** Change selected settings. Use undefined to clear an option. Practice is replaced as a whole. */
  readonly configure: (options: Changes) => void;
}
