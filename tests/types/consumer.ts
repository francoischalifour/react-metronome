import {
  createMetronome,
  type Beat,
  type BeatUnit,
  type Changes,
  type Metronome,
  type MetronomeOptions,
  type MetronomeSnapshot,
  type Position,
  type Samples,
  type Subdivision,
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
  snapshot.pattern[0] = 'silent';
}

const player = createMetronome(exercise, read);
expectType<Metronome>(player);
read(player.getSnapshot());
player.configure({ timeSignature: '6/8', beatUnit: 'eighth', subdivision: 3 });
player.configure({
  timeSignature: '2/4',
  pattern: ['accent', 'silent'],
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
// @ts-expect-error Sequences use timeSignature.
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
// @ts-expect-error Swing is independent of the number of clicks.
createMetronome({ subdivision: 'shuffle' });
// @ts-expect-error The current bar is named pattern on both APIs.
expectType<unknown>(player.getSnapshot().beats);
// @ts-expect-error Use polyrhythm for the second voice.
player.configure({ crossBeats: 3 });
// @ts-expect-error Invalid articulation in a later bar.
player.configure({ pattern: [['regular'], ['loud']] });

const syncopation = {
  timeSignature: '2/4',
  subdivision: 2,
  polyrhythm: 3,
  pattern: [{ clicks: ['silent', 'accent'] }, 'regular'],
  sound: { sampleRate: 48000, regular: new Float32Array([0, 1, 0]) },
} as const satisfies HookOptions;
createMetronome(syncopation);
// Both entries name the same public types.
const beat: Beat = { clicks: ['accent', 'silent'] };
const unit: BeatUnit = 'dotted-quarter';
const subdivision: Subdivision = 3;
const samples: Samples = syncopation.sound;
const changes: Changes = { sound: samples, bpm: undefined };
player.configure(changes);
const snapshot = player.getSnapshot();
if (snapshot.status === 'playing') {
  const position: Position = snapshot;
  expectType<adapter.Position>(position);
}
expectType<adapter.Beat>(beat);
expectType<adapter.BeatUnit>(unit);
expectType<adapter.Subdivision>(subdivision);
expectType<adapter.Samples>(samples);
expectType<adapter.Changes>(changes);
expectType<adapter.Metronome>(player);
expectType<adapter.MetronomeOptions>(exercise);
expectType<adapter.MetronomeSnapshot>(snapshot);
// @ts-expect-error Subdivisions stop at four clicks per beat.
expectType<Subdivision>(5);
// @ts-expect-error Samples must carry their source rate.
player.configure({ sound: { regular: new Float32Array(10) } });
// @ts-expect-error An explicit subdivision uses the same articulation names.
createMetronome({ pattern: [{ clicks: ['soft', 'accent'] }] });
