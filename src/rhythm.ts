type Beat = 'accent' | 'regular' | 'silent';

type Practice =
  | { playBars: number; silentBars: number }
  | { everyBars: number; stepBpm: number; targetBpm: number };

export interface MetronomeOptions {
  /** Beats per minute, from 20 to 400. Defaults to 120. */
  bpm?: number;
  /** A count accents beat one. A pattern sets each beat explicitly. */
  beats?: number | readonly Beat[];
  /** Clicks per beat, including the beat itself. Defaults to 1. */
  subdivision?: number;
  /** Linear gain from 0 to 1. Defaults to 1. */
  volume?: number;
  /** Alternate audible and silent bars or step towards a target tempo. */
  practice?: Practice;
}

export interface Rhythm {
  bpm: number;
  beats: readonly Beat[];
  subdivision: number;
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

export function resolveRhythm({
  bpm = 120,
  beats = 4,
  subdivision = 1,
  volume = 1,
  practice,
}: MetronomeOptions): Rhythm {
  range('bpm', bpm, 20, 400, false);
  range('subdivision', subdivision, 1, 4);
  range('volume', volume, 0, 1, false);
  if (typeof beats === 'number') {
    range('beats', beats, 1, 16);
    beats = Array.from({ length: beats }, (_, i): Beat =>
      i === 0 ? 'accent' : 'regular'
    );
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
    if ('playBars' in practice) {
      range('playBars', practice.playBars, 1, 64);
      range('silentBars', practice.silentBars, 1, 64);
    } else {
      range('everyBars', practice.everyBars, 1, 64);
      range('stepBpm', practice.stepBpm, 1, 380);
      range('targetBpm', practice.targetBpm, 20, 400, false);
    }
  }
  return { bpm, beats, subdivision, volume, practice };
}

export function samePractice(a?: Practice, b?: Practice) {
  if (a === b) return true;
  if (!a || !b) return false;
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
