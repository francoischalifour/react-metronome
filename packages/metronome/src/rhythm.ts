type Beat = 'accent' | 'regular' | 'silent';

type OptionalGroup<T> = T | { [K in keyof T]?: never };

type Practice = OptionalGroup<{ playBars: number; silentBars: number }> &
  OptionalGroup<{ everyBars: number; stepBpm: number; targetBpm: number }> & {
    omitProbability?: number;
  };

export interface MetronomeOptions {
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** A count accents beat one. A pattern sets each beat explicitly. */
  beats?: number | readonly Beat[];
  /** Clicks per beat, including the beat itself. Defaults to 1. */
  subdivision?: number | 'swing' | 'shuffle';
  /** Fraction of each pair before the second click. Use 2/3 for shuffle. */
  swing?: number;
  /** Lengths of subsequent bars before returning to the first pattern. */
  alternateBeats?: number | readonly number[];
  /** A contrasting voice spaced evenly across the bar. */
  crossBeats?: number;
  sound?: 'sine' | 'wood' | 'bell';
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Combine gaps, tempo steps and random omissions. */
  practice?: Practice;
}

export interface Rhythm {
  bpm: number;
  beats: readonly Beat[];
  subdivision: number;
  offbeat: number;
  meters?: readonly (readonly Beat[])[];
  crossBeats: number;
  sound: NonNullable<MetronomeOptions['sound']>;
  volume: number;
  practice?: Practice;
}

function range(
  name: string,
  value: number,
  min: number,
  max: number,
  integer = true
) {
  if (
    !Number.isFinite(value) ||
    value < min ||
    value > max ||
    (integer && !Number.isInteger(value))
  ) {
    throw new RangeError(
      `${name} must be ${integer ? 'an integer ' : ''}between ${min} and ${max}`
    );
  }
}

function downbeat(length: number): Beat[] {
  return Array.from({ length }, (_, i) => (i === 0 ? 'accent' : 'regular'));
}

export function resolveRhythm({
  bpm = 120,
  beats = 4,
  swing,
  subdivision = swing === undefined ? 1 : 2,
  alternateBeats,
  crossBeats,
  sound = 'sine',
  volume = 1,
  practice,
}: MetronomeOptions): Rhythm {
  range('bpm', bpm, 20, 400, false);
  const offbeat =
    subdivision === 'swing' ? 0.6 : subdivision === 'shuffle' ? 2 / 3 : 0.5;
  if (subdivision === 'swing' || subdivision === 'shuffle') subdivision = 2;
  range('subdivision', subdivision, 1, 4);
  if (swing !== undefined) {
    range('swing', swing, 0.5, 0.75, false);
    if (subdivision % 2 && swing !== 0.5)
      throw new RangeError('Swing requires two or four clicks per beat');
  }
  if (crossBeats !== undefined) range('crossBeats', crossBeats, 2, 16);
  if (sound !== 'sine' && sound !== 'wood' && sound !== 'bell')
    throw new TypeError('Unknown click sound');
  range('volume', volume, 0, 1, false);
  if (typeof beats === 'number') {
    range('beats', beats, 1, 16);
    beats = downbeat(beats);
  } else {
    if (!Array.isArray(beats))
      throw new TypeError('Expected a beat count or pattern');
    range('beats.length', beats.length, 1, 16);
    for (const beat of beats) {
      if (beat !== 'accent' && beat !== 'regular' && beat !== 'silent')
        throw new TypeError('Invalid beat: ' + beat);
    }
  }
  let meters: Rhythm['meters'];
  if (alternateBeats !== undefined) {
    const lengths =
      typeof alternateBeats === 'number' ? [alternateBeats] : alternateBeats;
    if (!Array.isArray(lengths) || !lengths.length)
      throw new RangeError('Expected at least one alternate bar');
    const patterns = new Map<number, Beat[]>();
    meters = [
      beats,
      ...Array.from(lengths, length => {
        range('alternateBeats', length, 1, 16);
        if (!patterns.has(length)) patterns.set(length, downbeat(length));
        return patterns.get(length)!;
      }),
    ];
  }
  if (practice !== undefined) {
    if (
      !(
        'playBars' in practice ||
        'everyBars' in practice ||
        'omitProbability' in practice
      )
    )
      throw new TypeError('Expected gap, tempo or omission settings');
    if (practice.omitProbability !== undefined)
      range('omitProbability', practice.omitProbability, 0, 1, false);
    if ('playBars' in practice || 'silentBars' in practice) {
      range('playBars', practice.playBars!, 1, 64);
      range('silentBars', practice.silentBars!, 1, 64);
    }
    if (
      'everyBars' in practice ||
      'stepBpm' in practice ||
      'targetBpm' in practice
    ) {
      range('everyBars', practice.everyBars!, 1, 64);
      range('stepBpm', practice.stepBpm!, 1, 380);
      range('targetBpm', practice.targetBpm!, 20, 400, false);
    }
  }
  return {
    bpm,
    beats,
    subdivision,
    offbeat: swing ?? offbeat,
    volume,
    practice,
    sound,
    crossBeats: crossBeats ?? 0,
    meters,
  };
}

export function samePractice(a?: Practice, b?: Practice) {
  return (
    a === b ||
    (a?.playBars === b?.playBars &&
      a?.silentBars === b?.silentBars &&
      a?.everyBars === b?.everyBars &&
      a?.stepBpm === b?.stepBpm &&
      a?.targetBpm === b?.targetBpm &&
      a?.omitProbability === b?.omitProbability)
  );
}
