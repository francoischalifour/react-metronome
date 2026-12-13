# React Metronome

[Open the metronome](https://metronome.francoischalifour.com) to practice in your browser. The app uses [`useMetronome()`](#usemetronome), a React hook powered by Web Audio.

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/7240c9fd-40f0-4d32-9b8b-cf8833feefce" alt="Open React Metronome, shown playing at 140 BPM on beat three" width="60%">
  </a>
</p>

## `useMetronome()`

`@francoischalifour/react-metronome` exports `useMetronome()` and the `MetronomeOptions` type. The hook requires React 16.8 or later.

## `createMetronome()`

Import `createMetronome()` from `@francoischalifour/react-metronome/core` to use Web Audio without React. Pass initial options and an optional callback for playback changes. Read `getSnapshot()` at any time for the same state as the hook. Call `configure()` with a complete options object to replace the settings. Omitted options return to their defaults. Call `stop()` to release audio resources.

## Options

Both entry points accept an optional `MetronomeOptions` object. You can change any option during playback. Invalid numeric values throw a `RangeError` when supplied.

### bpm

> `number` | defaults to `120`

The pulse in beats per minute, from `20` to `400`. Decimals are allowed.

### beats

> `number | readonly ('accent' | 'regular' | 'silent')[]` | defaults to `4`

A count accents beat one. A pattern sets the sound of each beat in order. Both accept 1 to 16 beats per bar. With the default sound, accents sound at 880 Hz and regular beats at 440 Hz. A silent beat also mutes its subdivisions.

Changing the number of beats takes effect on the next downbeat. The current bar keeps its original pattern and subdivision until then.

### alternateBeats

> `number | readonly number[]` | optional

Set the lengths of the bars after the first, then repeat. Each length is an integer from `1` to `16`. For a repeating 4, 4, 3, 5 exercise, use `{ beats: 4, alternateBeats: [4, 3, 5] }`. A single number sets the length of every second bar. Only the first bar uses your beat pattern. Each subsequent bar accents beat one. The pulse stays constant.

### subdivision

> `number | 'swing' | 'shuffle'` | defaults to `1`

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

| Property      | Description                                                  |
| ------------- | ------------------------------------------------------------ |
| `status`      | `'stopped'`, `'starting'`, `'playing'`, or `'error'`.        |
| `bar`         | Bar number, starting at `1` and including silent bars.       |
| `bpm`         | Current tempo, including training steps.                     |
| `beats`       | Ordered beat pattern in the current bar.                     |
| `subdivision` | Clicks per beat in the current bar.                          |
| `isGap`       | Whether the current bar is a scheduled silent bar.           |
| `beat`        | Beat in the bar, starting at `1`.                            |
| `subBeat`     | Click within the beat, starting at `1`.                      |
| `start()`     | Start on beat one. Call from a user gesture to unlock audio. |
| `stop()`      | Cancel startup or stop playback.                             |
| `error`       | The startup `Error`, or `null`.                              |

All three counters are `0` outside playback. The `start()` and `stop()` functions keep the same identity across renders.

## License

[MIT](./LICENSE) © François Chalifour
