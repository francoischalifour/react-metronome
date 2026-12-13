type Beat = 'accent' | 'regular' | 'silent';

type OptionalGroup<T> = T | { [K in keyof T]?: never };

type Practice = OptionalGroup<{ playBars: number; silentBars: number }> &
  OptionalGroup<{ everyBars: number; stepBpm: number; targetBpm: number }> & {
    omitProbability?: number;
  };

const units = {
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: 'sixteenth',
  32: 'thirty-second',
} as const;
type BeatUnit = (typeof units)[keyof typeof units] | 'dotted-quarter';
interface Meter {
  timeSignature: string;
  beatUnit: BeatUnit;
  beats: readonly Beat[];
}

export interface MetronomeOptions {
  /** A written meter, additive grouping or complete repeating sequence. */
  timeSignature?: string | readonly string[];
  /** Override the default dotted-quarter pulse of compound eighth meters. */
  beatUnit?: BeatUnit;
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

export interface Rhythm extends Meter {
  bpm: number;
  subdivision: number;
  offbeat: number;
  meters?: readonly Meter[];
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

function parseMeter(signature: string, unit?: BeatUnit): Meter {
  if (
    typeof signature !== 'string' ||
    !/^[1-9]\d?(?:\+[1-9]\d?)*\/(1|2|4|8|16|32)$/.test(signature)
  )
    throw new RangeError('Expected a time signature such as 3/4 or 2+2+3/8');
  const [top, bottom] = signature.split('/');
  const groups = top!.split('+').map(Number);
  const count = groups.reduce((sum, n) => sum + n, 0);
  range('time signature numerator', count, 1, 16);
  const writtenUnit = units[Number(bottom) as keyof typeof units];
  const compound =
    writtenUnit === 'eighth' &&
    count >= 6 &&
    count % 3 === 0 &&
    groups.length === 1;
  const beatUnit = unit ?? (compound ? 'dotted-quarter' : writtenUnit);
  if (beatUnit !== writtenUnit && !(compound && beatUnit === 'dotted-quarter'))
    throw new RangeError('Beat unit does not fit ' + signature);
  const beats =
    beatUnit === 'dotted-quarter'
      ? downbeat(count / 3)
      : groups.flatMap(downbeat);
  return { timeSignature: signature, beatUnit, beats };
}

function resolveMeters(
  signature: MetronomeOptions['timeSignature'],
  unit: BeatUnit | undefined,
  beats: MetronomeOptions['beats'],
  alternate: MetronomeOptions['alternateBeats']
): Meter[] {
  if (signature !== undefined) {
    if (alternate !== undefined)
      throw new RangeError(
        'Use one time signature sequence instead of alternateBeats'
      );
    const signatures = typeof signature === 'string' ? [signature] : signature;
    if (!Array.isArray(signatures) || signatures.length === 0)
      throw new RangeError('Expected at least one time signature');
    const meters = Array.from(signatures, value => parseMeter(value, unit));
    const first = meters[0]!;
    if (beats !== undefined) {
      if (typeof beats === 'number' || beats.length !== first.beats.length)
        throw new RangeError(
          'Expected one pattern entry per pulse in the first bar'
        );
      first.beats = beats;
    }
    return meters;
  }
  if (unit !== undefined)
    throw new RangeError('beatUnit requires a time signature');
  const lengths = typeof alternate === 'number' ? [alternate] : alternate;
  if (lengths !== undefined && (!Array.isArray(lengths) || !lengths.length))
    throw new RangeError('Expected at least one alternate bar');
  const first = beats ?? 4;
  const pattern = typeof first === 'number' ? downbeat(first) : first;
  const meters: Meter[] = [
    {
      timeSignature: pattern.length + '/4',
      beatUnit: 'quarter',
      beats: pattern,
    },
  ];
  for (const length of lengths ?? []) {
    range('alternateBeats', length, 1, 16);
    meters.push({
      timeSignature: length + '/4',
      beatUnit: 'quarter',
      beats: downbeat(length),
    });
  }
  return meters;
}

export function resolveRhythm({
  bpm = 120,
  beats,
  timeSignature,
  beatUnit,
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
  } else if (beats !== undefined) {
    if (!Array.isArray(beats))
      throw new TypeError('Expected a beat count or pattern');
    range('beats.length', beats.length, 1, 16);
    for (const beat of beats) {
      if (beat !== 'accent' && beat !== 'regular' && beat !== 'silent')
        throw new TypeError('Invalid beat: ' + beat);
    }
  }
  const meters = resolveMeters(timeSignature, beatUnit, beats, alternateBeats);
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
    ...meters[0]!,
    subdivision,
    offbeat: swing ?? offbeat,
    volume,
    practice,
    sound,
    crossBeats: crossBeats ?? 0,
    meters: meters.length > 1 ? meters : undefined,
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
