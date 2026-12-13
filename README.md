# React Metronome

[Open the metronome](https://metronome.francoischalifour.com) to practice in your browser, or build your own with [`useMetronome`](#use-the-hook).

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/7240c9fd-40f0-4d32-9b8b-cf8833feefce" alt="Open React Metronome, shown playing at 140 BPM on beat three" width="60%">
  </a>
</p>

Press **Space** to play or stop, tap **T** to set the tempo, or press **?** for all shortcuts.

## Use the hook

`useMetronome` requires React 16.8 or later. Web Audio plays the clicks independently of React renders.

```tsx
import { useMetronome } from '@francoischalifour/react-metronome';

export function Metronome() {
  const { beat, status, start, stop, error } = useMetronome({ tempo: 120 });
  const active = status === 'playing' || status === 'starting';

  return (
    <>
      <button type="button" onClick={active ? stop : start}>
        {active ? 'Stop' : 'Play'}
      </button>
      <span>{beat || '–'} / 4</span>
      {error && <p role="alert">{error.message}</p>}
    </>
  );
}
```

Call `start()` from a user gesture to unlock audio. The hook closes the audio context when you stop playback or unmount the component. If you use React Server Components, put the hook in a client component.

## Options

Pass an optional `MetronomeOptions` object to `useMetronome`. Change any option during playback. Numeric values outside the ranges below throw a `RangeError` during render.

### tempo

> `number` | defaults to `120`

The tempo in [beats per minute](https://en.wikipedia.org/wiki/Tempo#Beats_per_minute) (BPM). Accepts values from `20` to `400`, including decimals.

At `120` BPM, each beat lasts half a second. Adding subdivisions keeps the beat at the same speed.

### beatsPerMeasure

> `number` | defaults to `4`

The number of beats in a measure, from `1` to `16` (whole numbers only). The beat counter returns to `1` at the start of each measure.

If you count quarter notes, a value of `5` gives you a [time signature](https://en.wikipedia.org/wiki/Time_signature) of 5/4. To practice 6/8 in two, set `beatsPerMeasure` to `2` and `subdivision` to `3`. Each beat then represents a dotted quarter note.

### subdivision

> `number` | defaults to `1`

The number of evenly spaced clicks per beat, including the click on the beat itself. The notation below assumes a quarter-note beat.

| Value | Description          | One beat                                                            |
| ----- | -------------------- | ------------------------------------------------------------------- |
| `1`   | Quarter notes        | <img src="./notation/quarter.svg" alt="" width="40" height="32">    |
| `2`   | Eighth notes         | <img src="./notation/eighths.svg" alt="" width="40" height="32">    |
| `3`   | Eighth-note triplets | <img src="./notation/triplets.svg" alt="" width="40" height="32">   |
| `4`   | Sixteenth notes      | <img src="./notation/sixteenths.svg" alt="" width="40" height="32"> |

At `120` BPM with `subdivision: 3`, you hear six clicks per second. The first click of each group marks the beat.

### accent

> `boolean` | defaults to `true`

Play a higher pitch on the first beat of each measure (880 Hz instead of 440 Hz). Set this to `false` for an even pitch across the bar. The beat counter still wraps at the start of each measure.

### volume

> `number` | defaults to `1`

The [gain](https://developer.mozilla.org/en-US/docs/Web/API/GainNode/gain) of the metronome, from `0` (silent) to `1` (full amplitude). Clicks between beats use half the amplitude of the main beats. Set `volume` to `0` to practice with the visual pulse alone.

## Return value

The hook returns the current position and two stable functions.

| Property  | Type                                              | Description                                                                       |
| --------- | ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `status`  | `'stopped' \| 'starting' \| 'playing' \| 'error'` | Playback state. Use `starting` to show a cancel button while audio unlocks.       |
| `beat`    | `number`                                          | Current beat in the measure, starting at `1`.                                     |
| `subBeat` | `number`                                          | Current click within the beat, starting at `1`.                                   |
| `start`   | `() => void`                                      | Start on beat one. Calling again while starting or playing has no effect.         |
| `stop`    | `() => void`                                      | Cancel startup or stop playback and reset both counters.                          |
| `error`   | `Error \| null`                                   | Audio startup failure, including a three-second timeout. Call `start()` to retry. |

Both counters are `0` outside playback. Keep settings in your component and pass them to the hook on each render.

## Timing

The interval between clicks is `60 / tempo / subdivision` seconds. Web Audio loops one measure at the audio context's sample rate. The loop rate compensates for rounding its length to whole samples. Changing tempo preserves the fraction of the current beat already played.

The display uses the browser's [output timestamp](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/getOutputTimestamp) when available and falls back to the audio clock. React can skip visual pulses after a stall. Schedule other audio independently of React renders. Device latency, clock accuracy and browser suspension affect physical playback.

## Development

Use Bun and Node.js 24 or later. Run these commands from the repository root, then open the URL Bun prints.

```sh
bun install --frozen-lockfile
bun run dev
```

Install Chromium once for the Web Audio tests.

```sh
bun x playwright install chromium
```

Run `bun run check` to build the package, check types and formatting, lint, find unused code, and run the tests.

## Releases

[Release Please](https://github.com/googleapis/release-please) opens a version and changelog PR from Conventional Commits on `main`. Use `feat(app)` or `fix(app)` for app-only changes. The release policy excludes the `app` and legacy `demo` scopes before calculating the library version.

Merging the release PR creates a GitHub release. The workflow checks the tagged commit and packs the tested build. To enable automatic npm publication, configure a trusted publisher for `francoischalifour/react-metronome` and `release.yml` on npm, then set the GitHub Actions repository variable `NPM_PUBLISH` to `true`. Until then, the package is available as a workflow artifact.

## License

[MIT](./LICENSE) © François Chalifour
