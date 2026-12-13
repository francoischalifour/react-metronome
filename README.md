# React Metronome

A headless React metronome for the web. Bring your own controls and change tempo, meter or subdivisions during playback. Web Audio loops a synthesized measure independently of React. No samples to download, worker scripts or runtime dependencies beyond React.

## Try it locally

This checkout targets React 16.8+ and browsers with Web Audio. To try the demo before publication, install Bun and Node.js 24+ and run these commands from the repository root.

```sh
bun install --frozen-lockfile
```

```sh
bun run dev
```

Open the URL printed by Bun. Tap a few beats to set the tempo or use the slider. Try five beats per bar with triplets and listen for the higher click every 15 pulses.

## Use the hook

```tsx
import { useState } from 'react';
import { useMetronome } from 'react-metronome';

export function Practice() {
  const [tempo, setTempo] = useState(120);
  const { beat, playing, starting, toggle, error } = useMetronome({
    tempo,
    beatsPerMeasure: 5,
    subdivision: 3,
  });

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
      <button onClick={toggle}>
        {starting ? 'Cancel' : playing ? 'Stop' : 'Play'}
      </button>
      <span>{beat} / 5</span>
      {error && <p role="alert">{error.message}</p>}
    </>
  );
}
```

Call `start()` or `toggle()` from a user gesture so the browser can unlock audio. The hook creates an audio context on demand and closes it on stop or unmount. Server rendering needs no browser globals. In a React Server Components app, put the hook in a client component.

### Options

| Option                 | Default | Meaning                                                                         |
| ---------------------- | ------- | ------------------------------------------------------------------------------- |
| `tempo`                | 120     | Beats per minute, 20–400, including decimals                                    |
| `beatsPerMeasure`      | 4       | Whole number of beats per bar, 1–16                                             |
| `subdivision`          | 1       | Pulses per beat, 1 (quarter notes), 2 (eighths), 3 (triplets) or 4 (sixteenths) |
| `beatFrequency`        | 880     | Pitch of the first beat in Hz, 20–10,000                                        |
| `subdivisionFrequency` | 440     | Pitch of other beats and subdivisions in Hz, 20–10,000                          |
| `beatVolume`           | 1       | Gain on every main beat, 0–1                                                    |
| `subdivisionVolume`    | 0.5     | Gain between beats, 0–1                                                         |
| `autoplay`             | false   | Attempt to start on mount. Browser policy may block this.                       |

Invalid numeric settings throw `RangeError` during render. Pass updated settings to change the pattern while keeping the current fractional beat. Set both frequencies equal for an unaccented bar.

### Controls and callbacks

The hook returns the current numeric settings and these controls.

- `start()` requests playback. `starting` stays true while audio unlocks. A failed request or three-second timeout sets `error`. Starting again clears it.
- `stop()` cancels startup or stops playback and resets the counters. `toggle()` switches between starting and stopping.
- `playing` indicates active playback. `beat` and `subBeat` count from one within the bar and beat respectively. Both are zero before the first pulse and after stopping.

Pass `onStart`, `onStop`, `onTick` (main beats) or `onSubtick` (every pulse, including main beats) to receive a `MetronomeState` snapshot. The hook also exports its types as `MetronomeOptions` and `MetronomeControls`.

Web Audio repeats one mono bar at 24 kHz. A 4-beat bar at 120 BPM takes 192 KB of sample data. Editing the settings replaces the bar. The UI reads the audio clock and skips missed notifications after a stall. Use callbacks for visual feedback only. Background tabs can throttle callbacks, devices can suspend audio, and output latency varies.

### Render prop compatibility

The default export and named `Metronome` component accept the same options and a `render` function. It receives the hook controls plus `onPlay` (toggle), `onTempoChange` and its alias `onBpmChange`. The tempo handlers also accept numeric strings from range inputs. This version requires hooks and ships ESM and CommonJS with TypeScript declarations. The old UMD bundle is no longer built.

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
