import type {
  Beat,
  BeatUnit,
  Changes,
  MetronomeOptions,
  Subdivision,
} from './types';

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
  pattern: readonly Beat[];
}

export interface Rhythm extends Meter {
  bpm: number;
  subdivision: Subdivision;
  countInBars: number;
  durationBars: number;
  offbeat: number;
  meters?: readonly Meter[];
  polyrhythm: number;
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

export function downbeat(length: number): Beat[] {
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
  const pattern = downbeat(length);
  let boundary = 0;
  for (const group of groups.slice(0, -1)) {
    boundary += group * tick;
    if (boundary % pulse)
      throw new RangeError('Group accents must fall on a pulse');
    pattern[boundary / pulse] = 'accent';
  }
  return { timeSignature: signature, beatUnit, pattern };
}

export function sameMeter(a: Meter, b: Meter) {
  return (
    a.timeSignature === b.timeSignature &&
    a.beatUnit === b.beatUnit &&
    samePattern(a.pattern, b.pattern)
  );
}

function samePattern(a: readonly Beat[], b: readonly Beat[]) {
  return (
    a.length === b.length &&
    a.every((beat, i) => {
      const other = b[i]!;
      return (
        beat === other ||
        (typeof beat !== 'string' &&
          typeof other !== 'string' &&
          beat.clicks.length === other.clicks.length &&
          beat.clicks.every((click, j) => click === other.clicks[j]))
      );
    })
  );
}

function validateClick(value: unknown) {
  if (value !== 'accent' && value !== 'regular' && value !== 'silent')
    throw new TypeError('Expected accent, regular or silent');
}

function applyPattern(
  meter: Meter,
  pattern: readonly Beat[],
  subdivision: Subdivision
) {
  if (!Array.isArray(pattern) || pattern.length !== meter.pattern.length)
    throw new RangeError('Expected one pattern entry per pulse');
  for (const beat of pattern) {
    if (typeof beat === 'string') validateClick(beat);
    else {
      if (!Array.isArray(beat.clicks) || beat.clicks.length !== subdivision)
        throw new RangeError('Expected one click per subdivision');
      for (const click of beat.clicks) validateClick(click);
    }
  }
  meter.pattern = pattern;
}

function resolveMeters(
  { timeSignature: signatures = '4/4', beatUnit, pattern }: Changes,
  subdivision: Subdivision
): Meter[] {
  const values = typeof signatures === 'string' ? [signatures] : signatures;
  if (!Array.isArray(values) || !values.length)
    throw new RangeError('Expected at least one time signature');
  const meters = Array.from(values, value => parseMeter(value, beatUnit));
  if (pattern !== undefined) {
    if (!Array.isArray(pattern)) throw new TypeError('Expected a pattern');
    const rows = Array.isArray(pattern[0]) ? pattern : [pattern];
    if (rows.length !== meters.length)
      throw new RangeError('Expected one pattern per bar');
    meters.forEach((meter, i) => applyPattern(meter, rows[i], subdivision));
  }
  return meters;
}

export function resolveRhythm(options: Changes): Rhythm {
  const {
    bpm = 120,
    swing,
    subdivision = swing === undefined ? 1 : 2,
    polyrhythm,
    sound = 'sine',
    volume = 1,
    practice,
    countInBars = 0,
    durationBars,
  } = options;
  range('countInBars', countInBars, 0, 16);
  if (durationBars !== undefined) range('durationBars', durationBars, 1, 10000);
  range('bpm', bpm, 20, 400, false);
  range('subdivision', subdivision, 1, 4);
  if (swing !== undefined) {
    range('swing', swing, 0.5, 0.75, false);
    if (subdivision % 2 && swing !== 0.5)
      throw new RangeError('Swing requires two or four clicks per beat');
  }
  if (polyrhythm !== undefined) range('polyrhythm', polyrhythm, 2, 16);
  if (
    typeof sound !== 'object' &&
    sound !== 'sine' &&
    sound !== 'wood' &&
    sound !== 'bell'
  )
    throw new TypeError('Unknown click sound');
  range('volume', volume, 0, 1, false);
  const meters = resolveMeters(options, subdivision);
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
    offbeat: swing ?? 0.5,
    volume,
    practice,
    sound,
    polyrhythm: polyrhythm ?? 0,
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
