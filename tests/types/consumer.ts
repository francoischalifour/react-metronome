import {
  createMetronome,
  type Metronome,
  type MetronomeOptions,
  type MetronomeSnapshot,
} from '@francoischalifour/metronome';
import {
  useMetronome,
  type MetronomeOptions as HookOptions,
  type UseMetronomeResult,
} from '@francoischalifour/react-metronome';
import core = require('@francoischalifour/metronome');
import adapter = require('@francoischalifour/react-metronome');

declare function expectType<T>(value: T): void;

const exercise = {
  timeSignature: ['4/4', '4/4', '3/4', '5/4'],
  subdivision: 2,
  swing: 2 / 3,
  practice: {
    playBars: 4,
    silentBars: 2,
    everyBars: 6,
    stepBpm: 5,
    targetBpm: 140,
  },
} as const satisfies MetronomeOptions;

function read(snapshot: MetronomeSnapshot) {
  if (snapshot.status === 'error') expectType<Error>(snapshot.error);
  else expectType<null>(snapshot.error);
  if (snapshot.status !== 'playing') {
    expectType<0>(snapshot.bar);
    expectType<0>(snapshot.beat);
    expectType<0>(snapshot.subBeat);
    expectType<false>(snapshot.isGap);
  }
  expectType<1 | 2 | 3 | 4>(snapshot.subdivision);
  // @ts-expect-error Playback state belongs to the engine.
  snapshot.bpm = 90;
  // @ts-expect-error Patterns are read-only even when the input was mutable.
  snapshot.beats[0] = 'silent';
}

const player = createMetronome(exercise, read);
expectType<Metronome>(player);
read(player.getSnapshot());
player.configure({ timeSignature: '6/8', beatUnit: 'eighth', subdivision: 3 });
player.configure({
  beats: ['accent', 'silent'],
  practice: { omitProbability: 0.2 },
});
expectType<typeof createMetronome>(core.createMetronome);
expectType<typeof useMetronome>(adapter.useMetronome);

function useExercise(options: HookOptions = exercise) {
  const result = useMetronome(options);
  expectType<UseMetronomeResult>(result);
  read(result);
  // @ts-expect-error React settings come from hook arguments.
  result.configure(options);
  return result;
}
expectType<typeof useExercise>(useMetronome);

// @ts-expect-error The signature already specifies the number of pulses.
createMetronome({ timeSignature: '6/8', beats: 6 });
player.configure({ beatUnit: 'eighth', practice: undefined });
// @ts-expect-error A sequence and legacy alternate bars cannot coexist.
player.configure({ timeSignature: ['4/4', '3/4'], alternateBeats: 5 });
// @ts-expect-error Only one through four clicks per beat are supported.
createMetronome({ subdivision: 5 });
// @ts-expect-error Choose a practice mode or omit practice.
createMetronome({ practice: {} });
// @ts-expect-error A gap needs both audible and silent bar counts.
createMetronome({ practice: { playBars: 4, omitProbability: 0.1 } });
createMetronome({
  // @ts-expect-error Even with valid gaps a tempo ramp needs a target.
  practice: { playBars: 4, silentBars: 2, stepBpm: 5, everyBars: 6 },
});

const loop = {
  timeSignature: ['4/4', '4/4'],
  beatUnit: 'half',
  pattern: [
    ['accent', 'silent'],
    ['regular', 'accent'],
  ],
  countInBars: 1,
  durationBars: 8,
} as const satisfies HookOptions;
createMetronome(loop).configure({
  pattern: undefined,
  durationBars: undefined,
});
// @ts-expect-error Use one source of accents.
createMetronome({ beats: 4, pattern: ['accent'] });
// @ts-expect-error Invalid articulation in a later bar.
player.configure({ pattern: [['regular'], ['loud']] });
