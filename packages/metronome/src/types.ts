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

type MeterOptions =
  | {
      /** A written meter, additive grouping or full loop, e.g. ['4/4', '2+2+3/8']. */
      timeSignature: string | readonly string[];
      /** BPM counts dotted quarters in 6/8. Set 'eighth' to count in six. */
      beatUnit?: BeatUnit;
      /** Override the first bar with one entry per BPM pulse. */
      beats?: readonly Beat[];
      alternateBeats?: never;
    }
  | {
      timeSignature?: never;
      beatUnit?: never;
      /** A pulse count accents beat one. A pattern sets each pulse explicitly. Defaults to 4. */
      beats?: number | readonly Beat[];
      /** @deprecated Pass the entire repeating sequence in timeSignature. */
      alternateBeats?: number | readonly number[];
    };

/** Shared by createMetronome() and useMetronome(). */
export type MetronomeOptions = MeterOptions & {
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** Clicks per beat, including the beat itself. Defaults to 1, or 2 with swing. */
  subdivision?: Subdivision | 'swing' | 'shuffle';
  /** First share of each pair, from 0.5 to 0.75. Use 2 / 3 for shuffle. */
  swing?: number;
  /** Evenly spaced clicks of a second voice per bar, from 2 to 16. */
  crossBeats?: number;
  /** Main click timbre. Defaults to 'sine'. */
  sound?: 'sine' | 'wood' | 'bell';
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Combine gaps, tempo steps and random omissions. Omit for steady time. */
  practice?: Practice;
};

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
  /** One-based bar number, including silent bars. */
  readonly bar: number;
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
  | { readonly status: 'error'; readonly error: Error };

/** Read-only playback state. All three counters are zero outside playback. */
export type MetronomeSnapshot =
  | (Position & { readonly status: 'playing'; readonly error: null })
  | (CurrentMeter &
      Inactive & {
        readonly bar: 0;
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
  /** Replace the options, including during playback. Omitted settings return to defaults. */
  readonly configure: (options: MetronomeOptions) => void;
}
