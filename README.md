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

### beatsPerBar

> `number` | defaults to `4`

Number of beats in each bar. Accepts integers from `1` to `16`.

### subdivision

> `number` | defaults to `1`

Number of evenly spaced clicks per beat, including the click on the beat. Accepts integers from `1` to `4`. Changing this count leaves the pulse unchanged.

### accent

> `boolean` | defaults to `true`

Raise the pitch of the downbeat (beat one of each bar) from 440 Hz to 880 Hz.

### volume

> `number` | defaults to `1`

Gain from `0` (silent) to `1` (full amplitude). Clicks between beats play at half the amplitude of the main beats.

## Return value

| Property  | Description                                                  |
| --------- | ------------------------------------------------------------ |
| `status`  | `'stopped'`, `'starting'`, `'playing'`, or `'error'`.        |
| `beat`    | Beat in the bar, starting at `1`.                            |
| `subBeat` | Click within the beat, starting at `1`.                      |
| `start()` | Start on beat one. Call from a user gesture to unlock audio. |
| `stop()`  | Cancel startup or stop playback.                             |
| `error`   | The startup `Error`, or `null`.                              |

Both counters are `0` outside playback. The `start()` and `stop()` functions keep the same identity across renders.

## License

[MIT](./LICENSE) © François Chalifour
