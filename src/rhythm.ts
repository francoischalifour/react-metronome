type Beat = 'accent' | 'regular' | 'silent';

type Practice =
  | { omitProbability: number }
  | { playBars: number; silentBars: number }
  | { everyBars: number; stepBpm: number; targetBpm: number };

export interface MetronomeOptions {
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** A count accents beat one. A pattern sets each beat explicitly. */
  beats?: number | readonly Beat[];
  /** Clicks per beat, including the beat itself. Defaults to 1. */
  subdivision?: number | 'swing' | 'shuffle';
  /** Number of beats in every second bar. */
  alternateBeats?: number;
  /** A contrasting voice spaced evenly across the bar. */
  crossBeats?: number;
  sound?: 'sine' | 'wood' | 'bell';
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Alternate audible and silent bars or step towards a target tempo. */
  practice?: Practice;
}

export interface Rhythm {
  bpm: number;
  beats: readonly Beat[];
  subdivision: number;
  offbeat: number;
  alternateBeats?: readonly Beat[];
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
  subdivision = 1,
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
  if (alternateBeats !== undefined)
    range('alternateBeats', alternateBeats, 1, 16);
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
  if (practice !== undefined) {
    if ('omitProbability' in practice)
      range('omitProbability', practice.omitProbability, 0, 1, false);
    else if ('playBars' in practice) {
      range('playBars', practice.playBars, 1, 64);
      range('silentBars', practice.silentBars, 1, 64);
    } else {
      range('everyBars', practice.everyBars, 1, 64);
      range('stepBpm', practice.stepBpm, 1, 380);
      range('targetBpm', practice.targetBpm, 20, 400, false);
    }
  }
  return {
    bpm,
    beats,
    subdivision,
    offbeat,
    volume,
    practice,
    sound,
    crossBeats: crossBeats ?? 0,
    alternateBeats:
      alternateBeats === undefined ? undefined : downbeat(alternateBeats),
  };
}

export function samePractice(a?: Practice, b?: Practice) {
  if (a === b) return true;
  if (!a || !b) return false;
  if ('omitProbability' in a)
    return 'omitProbability' in b && a.omitProbability === b.omitProbability;
  if ('playBars' in a)
    return (
      'playBars' in b &&
      a.playBars === b.playBars &&
      a.silentBars === b.silentBars
    );
  return (
    'everyBars' in b &&
    a.everyBars === b.everyBars &&
    a.stepBpm === b.stepBpm &&
    a.targetBpm === b.targetBpm
  );
}
