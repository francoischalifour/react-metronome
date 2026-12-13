# Metronome

[Open the metronome](https://metronome.francoischalifour.com) to practice in your browser. Use the Web Audio engine directly or through its React hook.

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/7240c9fd-40f0-4d32-9b8b-cf8833feefce" alt="Open Metronome, shown playing at 140 BPM on beat three" width="60%">
  </a>
</p>

## `createMetronome()`

Import `createMetronome()` from `@francoischalifour/metronome` to use Web Audio without React. It returns a `Metronome`. Pass initial options and an optional callback that receives a read-only `MetronomeSnapshot` on playback changes. Read `getSnapshot()` at any time for the same state as the hook. Call `configure()` with a complete options object to replace the settings. Omitted options return to their defaults. Call `stop()` to release audio resources.

## `useMetronome()`

`@francoischalifour/react-metronome` exports `useMetronome()`. Its `UseMetronomeResult` combines the snapshot with `start()` and `stop()`. The hook requires React 16.8 or later.

## Options

Both packages accept the same optional settings and export `MetronomeOptions` and `MetronomeSnapshot`. Use `satisfies MetronomeOptions` when declaring a reusable exercise to preserve literal types.

You can change any option during playback. Invalid numeric values throw a `RangeError` when supplied.

### timeSignature

> `string | readonly string[]` | defaults to `'4/4'`

Use a single meter such as `'3/4'`, `'6/8'` or `'7/8'`. Pass the entire repeating sequence in order, for example `['4/4', '4/4', '3/4', '5/4']`. The BPM pulse stays steady across bar lines.

For grouped accents, write `'2+2+3/8'` to accent eighths 1, 3 and 5, or `'3+2+2/8'` to accent 1, 4 and 6. Plain `'7/8'` accents only the downbeat. The numerator may total 1 to 16. The denominator can be 1, 2, 4, 8, 16 or 32.

### beatUnit

> Optional | defaults to the written note value except in compound eighth meters

In `'6/8'`, `'9/8'`, `'12/8'` and `'15/8'`, BPM counts dotted quarters. At 60 BPM, a 6/8 bar lasts two seconds. Set `subdivision: 3` to hear every eighth without changing the bar duration. Set `beatUnit: 'eighth'` to count six pulses instead, making the same bar last six seconds at 60 BPM.

Additive meters count the written note value. Without an override, each bar in a sequence uses its own default pulse. An explicit unit must fit every bar.

### bpm

> `number` | defaults to `120`

The pulse in beats per minute, from `20` to `400`. Decimals are allowed.

### beats

> `number | readonly ('accent' | 'regular' | 'silent')[]` | optional

With `timeSignature`, supply one entry per BPM pulse to override the first bar’s accents. A numeric count is shorthand for a single quarter-note meter and cannot be combined with `timeSignature`.

A count accents beat one. A pattern sets the sound of each beat in order. Both accept 1 to 16 beats per bar. With the default sound, accents sound at 880 Hz and regular beats at 440 Hz. A silent beat also mutes its subdivisions.

Changing the number of beats takes effect on the next downbeat. The current bar keeps its original pattern and subdivision until then.

For compatibility, `alternateBeats` still accepts the lengths of subsequent bars after `beats`. Use `timeSignature` alone for new sequences.

### subdivision

> `1 | 2 | 3 | 4 | 'swing' | 'shuffle'` | defaults to `1`

Integers from `1` to `4` divide each beat evenly. Both swing and shuffle play two clicks per beat. Swing places the second click 60% through the beat. Shuffle puts it two thirds through, on the last triplet subdivision.

### swing

> `number` | optional

Set the fraction of each pair before the second click, from `0.5` (straight) to `0.75`. Use `0.6` for 60/40 or `2 / 3` for an exact shuffle. Set `subdivision` to `2` (the default with swing) or `4` to swing eighths or sixteenths respectively when the beat is a quarter note. An explicit `swing` overrides the named subdivision presets.

### crossBeats

> `number` | optional

Layer a higher voice over the beat pattern. It plays `2` to `16` evenly spaced clicks per bar, starting on beat one. For a 3:2 polyrhythm, set `crossBeats` to `3` and `beats` to `2`. Muting an individual beat leaves the second voice playing.

### sound

> `'sine' | 'wood' | 'bell'` | defaults to `'sine'`

Choose a pure tone, a short wooden tick or a ringing bell for the main voice.

### practice

> Object | optional

Combine any of these groups in one object. Include every field in each group you use. For four bars on and two off, increasing by 5 BPM each cycle until 140, use `{ playBars: 4, silentBars: 2, everyBars: 6, stepBpm: 5, targetBpm: 140 }`. Silent bars count toward tempo changes.

- **Random omissions** skip each click independently with probability `omitProbability` from `0` to `1`. The beat and subdivision counters keep moving.
- **Gaps** repeat `playBars` bars with the click and `silentBars` bars without it. The pulse continues through the silence.
- **Tempo training** moves the tempo up or down by `stepBpm` after each group of `everyBars` bars and holds at `targetBpm`. Stopping resets the tempo to `bpm`.

Bar counts are integers from `1` to `64`. The step is a positive integer up to `380`. The target uses the same range as `bpm`. Omit `practice` for a steady click.

### volume

> `number` | defaults to `1`

Gain from `0` (silent) to `1` (full amplitude). Clicks between beats play at half the amplitude of the main beats.

## Return value

| Property        | Description                                                  |
| --------------- | ------------------------------------------------------------ |
| `status`        | `'stopped'`, `'starting'`, `'playing'`, or `'error'`.        |
| `timeSignature` | Written meter of the current bar, including any grouping.    |
| `beatUnit`      | Note value counted by BPM in this bar.                       |
| `bar`           | Bar number, starting at `1` and including silent bars.       |
| `bpm`           | Current tempo, including training steps.                     |
| `beats`         | Ordered beat pattern in the current bar.                     |
| `subdivision`   | Clicks per beat in the current bar.                          |
| `isGap`         | Whether the current bar is a scheduled silent bar.           |
| `beat`          | Beat in the bar, starting at `1`.                            |
| `subBeat`       | Click within the beat, starting at `1`.                      |
| `start()`       | Start on beat one. Call from a user gesture to unlock audio. |
| `stop()`        | Cancel startup or stop playback.                             |
| `error`         | The startup `Error`, or `null`.                              |

All three counters are `0` outside playback. The `start()` and `stop()` functions keep the same identity across renders.

## License

[MIT](./LICENSE) © François Chalifour
