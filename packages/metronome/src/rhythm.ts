import type { Beat, BeatUnit, MetronomeOptions, Subdivision } from './types';

export type Settings = { [K in keyof MetronomeOptions]?: MetronomeOptions[K] };
type Practice = NonNullable<MetronomeOptions['practice']>;

const units = {
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: 'sixteenth',
  32: 'thirty-second',
} as const satisfies Record<number, BeatUnit>;

const ticks = new Map<BeatUnit, number>([['dotted-quarter', 12]]);
for (const [denominator, name] of Object.entries(units))
  ticks.set(name, 32 / Number(denominator));

interface Meter {
  timeSignature: string;
  beatUnit: BeatUnit;
  beats: readonly Beat[];
}

export interface Rhythm extends Meter {
  bpm: number;
  subdivision: Subdivision;
  countInBars: number;
  durationBars: number;
  offbeat: number;
  meters?: readonly Meter[];
  crossBeats: number;
  sound: NonNullable<MetronomeOptions['sound']>;
  volume: number;
  practice?: Practice;
}

function range(
  name: string,
  value: number | undefined,
  min: number,
  max: number,
  integer = true
) {
  if (
    value === undefined ||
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
  const beatUnit =
    unit === undefined ? (compound ? 'dotted-quarter' : writtenUnit) : unit;
  // Measure both the written groups and the pulse in thirty-second notes.
  const tick = 32 / Number(bottom);
  const pulse = ticks.get(beatUnit);
  if (!pulse) throw new RangeError('Unknown beat unit');
  const length = (count * tick) / pulse;
  range('pulses per bar', length, 1, 16);
  const beats = downbeat(length);
  let boundary = 0;
  for (const group of groups.slice(0, -1)) {
    boundary += group * tick;
    if (boundary % pulse)
      throw new RangeError('Group accents must fall on a pulse');
    beats[boundary / pulse] = 'accent';
  }
  return { timeSignature: signature, beatUnit, beats };
}

function applyPattern(meter: Meter, pattern: readonly Beat[]) {
  if (!Array.isArray(pattern) || pattern.length !== meter.beats.length)
    throw new RangeError('Expected one pattern entry per pulse');
  for (const beat of pattern) {
    if (beat !== 'accent' && beat !== 'regular' && beat !== 'silent')
      throw new TypeError('Invalid beat: ' + beat);
  }
  meter.beats = pattern;
}

function resolveMeters({
  timeSignature,
  beatUnit,
  beats,
  alternateBeats,
  pattern,
}: Settings): Meter[] {
  if (
    pattern !== undefined &&
    (beats !== undefined || alternateBeats !== undefined)
  )
    throw new RangeError('Use pattern without beats or alternateBeats');
  if (
    timeSignature !== undefined &&
    (typeof beats === 'number' || alternateBeats !== undefined)
  )
    throw new RangeError('Use timeSignature without beat counts');
  if (
    beatUnit !== undefined &&
    (typeof beats === 'number' || alternateBeats !== undefined)
  )
    throw new RangeError('Use a written meter with beatUnit');
  const first = typeof beats === 'number' ? beats : beats?.length;
  if (first !== undefined) range('beats', first, 1, 16);
  const signatures =
    timeSignature === undefined
      ? (beatUnit ? 4 : (first ?? 4)) + '/4'
      : timeSignature;
  const values = typeof signatures === 'string' ? [signatures] : signatures;
  if (!Array.isArray(values) || !values.length)
    throw new RangeError('Expected at least one time signature');
  const meters = Array.from(values, value => parseMeter(value, beatUnit));
  if (alternateBeats !== undefined) {
    const lengths =
      typeof alternateBeats === 'number' ? [alternateBeats] : alternateBeats;
    if (!Array.isArray(lengths) || !lengths.length)
      throw new RangeError('Expected alternate bars');
    for (const length of lengths) {
      range('alternateBeats', length, 1, 16);
      meters.push(parseMeter(length + '/4'));
    }
  }
  if (beats !== undefined && typeof beats !== 'number')
    applyPattern(meters[0]!, beats);
  if (pattern !== undefined) {
    if (!Array.isArray(pattern)) throw new TypeError('Expected a pattern');
    const rows = Array.isArray(pattern[0]) ? pattern : [pattern];
    if (rows.length !== meters.length)
      throw new RangeError('Expected one pattern per bar');
    meters.forEach((meter, i) => applyPattern(meter, rows[i]));
  }
  return meters;
}

export function resolveRhythm(options: Settings): Rhythm {
  let {
    bpm = 120,
    swing,
    subdivision = swing === undefined ? 1 : 2,
    crossBeats,
    sound = 'sine',
    volume = 1,
    practice,
    countInBars = 0,
    durationBars,
  } = options;
  range('countInBars', countInBars, 0, 16);
  if (durationBars !== undefined) range('durationBars', durationBars, 1, 10000);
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
  const meters = resolveMeters(options);
  if (practice !== undefined) {
    if (
      practice.playBars === undefined &&
      practice.everyBars === undefined &&
      practice.omitProbability === undefined
    )
      throw new TypeError('Expected gap, tempo or omission settings');
    if (practice.omitProbability !== undefined)
      range('omitProbability', practice.omitProbability, 0, 1, false);
    if ('playBars' in practice || 'silentBars' in practice) {
      range('playBars', practice.playBars, 1, 64);
      range('silentBars', practice.silentBars, 1, 64);
    }
    if (
      'everyBars' in practice ||
      'stepBpm' in practice ||
      'targetBpm' in practice
    ) {
      range('everyBars', practice.everyBars, 1, 64);
      range('stepBpm', practice.stepBpm, 1, 380);
      range('targetBpm', practice.targetBpm, 20, 400, false);
    }
  }
  return {
    bpm,
    ...meters[0]!,
    countInBars,
    durationBars: durationBars ?? Infinity,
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
