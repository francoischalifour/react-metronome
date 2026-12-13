# React Metronome

React Metronome is a browser app for practicing rhythm. Tap in a tempo, follow the beat strip and change the meter or subdivision while you play.

The app runs on [`useMetronome`](#use-the-hook), a React hook you can use to build your own controls.

## Run the app locally

Use a browser with Web Audio. Install Bun and Node.js 24+ and run these commands from the repository root.

```sh
bun install --frozen-lockfile
```

```sh
bun run dev
```

Open the URL printed by Bun. Tap a few beats to set the tempo or use the slider. Try five beats per bar with triplets and listen for the higher click every 15 pulses.

Press `?` or use the keyboard button to see or disable page shortcuts. With the page focused, use Space to play or stop, Escape to stop, and T to tap a tempo. The up and down arrows change the tempo by one BPM. Hold Shift for steps of ten. Focused buttons, sliders and native menus keep their usual keyboard behavior.

The app starts at 70% volume. Turn the volume down to zero for a visual pulse, or switch off **Accent beat 1** for an even pitch across the bar.

## Use the hook

The `react-metronome` library requires React 16.8 or later. Web Audio loops a synthesized measure independently of React. No samples to download, worker scripts or runtime dependencies beyond React.

```tsx
import { useState } from 'react';
import { useMetronome } from 'react-metronome';

export function Practice() {
  const [tempo, setTempo] = useState(120);
  const { beat, status, start, stop, error } = useMetronome({
    tempo,
    beatsPerMeasure: 5,
    subdivision: 3,
  });

  const active = status === 'playing' || status === 'starting';

  return (
    <>
      <label>
        {tempo} BPM
        <input
          type="range"
          min={40}
          max={240}
          value={tempo}
          onChange={event => setTempo(event.target.valueAsNumber)}
        />
      </label>
      <button onClick={active ? stop : start}>
        {status === 'starting' ? 'Cancel' : active ? 'Stop' : 'Play'}
      </button>
      <span>{beat} / 5</span>
      {error && <p role="alert">{error.message}</p>}
    </>
  );
}
```

Call `start()` from a user gesture so the browser can unlock audio. The hook creates an audio context on demand and closes it on stop or unmount. Server rendering needs no browser globals. In a React Server Components app, put the hook in a client component.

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

| Value | Description          |                                                                                                                                             |
| ----- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `1`   | Quarter notes        | <img src="https://user-images.githubusercontent.com/6137112/33534626-a8edf734-d876-11e7-841a-cd9a7b339303.png" alt="Quarter" height="24">   |
| `2`   | Eighth notes         | <img src="https://user-images.githubusercontent.com/6137112/33534624-a8bb266a-d876-11e7-9195-2e0a7cce1cff.png" alt="Eighth" height="24">    |
| `3`   | Eighth-note triplets | <img src="https://user-images.githubusercontent.com/6137112/33534625-a8d52baa-d876-11e7-9a15-745682939888.png" alt="Triplet" height="24">   |
| `4`   | Sixteenth notes      | <img src="https://user-images.githubusercontent.com/6137112/33534627-a91dd5da-d876-11e7-8916-2bee2ce368d8.png" alt="Sixteenth" height="24"> |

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

Install the browser once for the Web Audio tests.

```sh
bun x playwright install chromium
```

Build both package formats, typecheck, lint, check formatting and unused code, then run Vitest against the built package.

```sh
bun run check
```

The browser tests use Chromium's offline audio renderer to measure individual click positions and live audio contexts to exercise playback and cancellation.

## License

[MIT](./LICENSE) © François Chalifour
