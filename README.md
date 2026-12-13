# React Metronome

[Open the metronome](https://metronome.francoischalifour.com) to practice in your browser. The app uses [`useMetronome()`](#usemetronome), a React hook powered by Web Audio.

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/7240c9fd-40f0-4d32-9b8b-cf8833feefce" alt="Open React Metronome, shown playing at 140 BPM on beat three" width="60%">
  </a>
</p>

## `useMetronome()`

`@francoischalifour/react-metronome` exports `useMetronome()` and the `MetronomeOptions` type. The hook requires React 16.8 or later.

## Options

The hook accepts an optional `MetronomeOptions` object. You can change any option during playback. Invalid numeric values throw a `RangeError` during render.

### bpm

> `number` | defaults to `120`

The pulse in beats per minute, from `20` to `400`. Decimals are allowed.

### beats

> `number | readonly ('accent' | 'regular' | 'silent')[]` | defaults to `4`

A count accents beat one. A pattern sets the sound of each beat in order. Both accept 1 to 16 beats per bar. Accents sound at 880 Hz and regular beats at 440 Hz. A silent beat also mutes its subdivisions.

Changing the number of beats takes effect on the next downbeat. The current bar keeps its original pattern and subdivision until then.

### subdivision

> `number` | defaults to `1`

Number of evenly spaced clicks per beat, including the click on the beat. Accepts integers from `1` to `4`. Changing this count leaves the pulse unchanged.

### practice

> `{ playBars: number, silentBars: number } | { everyBars: number, stepBpm: number, targetBpm: number }` | optional

- **Gaps** repeat `playBars` bars with the click and `silentBars` bars without it. The pulse continues through the silence.
- **Tempo training** moves the tempo up or down by `stepBpm` every `everyBars` bars and holds at `targetBpm`. Stopping resets the tempo to `bpm`.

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
