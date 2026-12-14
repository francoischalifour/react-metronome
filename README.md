# Metronome

A metronome engine for the web, and the app built on it. Odd meters, swing, polyrhythms and practice drills in one options object, for plain JavaScript or React.

**[Open the metronome](https://metronome.francoischalifour.com)**: it installs as an app and works offline.

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/2f6d99ea-5b78-429b-9871-0e72e9636e3a" alt="Metronome" width="60%">
  </a>
</p>

Each bar is rendered into one Web Audio buffer and looped on the audio clock, so clicks sit on exact samples instead of waiting on a JavaScript timer. No runtime dependencies.

```sh
npm install @francoischalifour/metronome        # JavaScript
npm install @francoischalifour/react-metronome  # React hook
```

## JavaScript

Use `createMetronome()` for a steady click at 120 BPM. Call `start()` from a user gesture so the browser can play audio.

```sh
npm i @francoischalifour/metronome
```

```html
<button id="play">Play</button> <button id="stop">Stop</button>
```

```js
import { createMetronome } from '@francoischalifour/metronome';

const metronome = createMetronome({ bpm: 120 });

document.getElementById('play').onclick = metronome.start;
document.getElementById('stop').onclick = metronome.stop;
```

## React

`useMetronome()` takes the same [options](#options) and returns the current playback state with stable `start()` and `stop()` functions. Requires React 16.8 or later.

```sh
npm i @francoischalifour/react-metronome
```

```jsx
import { useMetronome } from '@francoischalifour/react-metronome';

export function Metronome({ bpm = 120 }) {
  const { beat, start, stop } = useMetronome({ bpm });

  return (
    <>
      <button onClick={start}>Play</button>
      <button onClick={stop}>Stop</button>
      <output>{beat || '–'}</output>
    </>
  );
}
```

Change the `bpm` prop to adjust the tempo during playback. Pass the full exercise on each render. Removing an option restores its default.

## JavaScript controls

### Update an exercise

`configure()` updates only the options you pass. Each value replaces the previous one. Pass `undefined` to restore a default.

```js
metronome.configure({ bpm: 96 });
metronome.configure({ practice: { playBars: 4, silentBars: 2 } });
metronome.configure({ practice: undefined }); // Back to a steady click
```

If a new meter changes the number of pulses, update any custom pattern in the same call. Invalid changes leave the previous settings intact.

### Follow the beat

Pass a callback to `createMetronome()` to receive a read-only [snapshot](#playback-state) on each change. Use `getSnapshot()` to read it at any time.

```js
const player = createMetronome({ bpm: 96 }, ({ bar, beat }) => {
  console.log(bar, beat);
});

console.log(player.getSnapshot().status); // 'stopped'
```

## Options

Both packages accept the same options. You can omit any of them.

- **Tempo and meter** · [bpm](#bpm) · [timeSignature](#timesignature) · [beatUnit](#beatunit)
- **Rhythm** · [pattern](#pattern) · [subdivision](#subdivision) · [swing](#swing) · [polyrhythm](#polyrhythm)
- **Practice** · [countInBars](#countinbars) · [durationBars](#durationbars) · [practice](#practice)
- **Audio** · [sound](#sound) · [volume](#volume)

In TypeScript, use `satisfies` to check an exercise without widening its literal types. Both packages export `MetronomeOptions`, `MetronomeSnapshot`, `Metronome`, `Changes`, `Position`, `Beat`, `BeatUnit`, `Subdivision` and `Samples`.

```ts
import type { MetronomeOptions } from '@francoischalifour/metronome';

const waltz = {
  bpm: 96,
  timeSignature: '3/4',
  sound: 'wood',
} satisfies MetronomeOptions;
```

You can change the rhythm, sound and training during playback. Count-in and bar limits apply on the next start. Invalid numeric values throw a `RangeError`.

### bpm

> `number` | defaults to `120`

Set the tempo in beats per minute, from 20 to 400. Decimals are allowed.

### timeSignature

> `string | readonly string[]` | defaults to `'4/4'`

Pass a single meter or a repeating sequence. The BPM pulse stays steady across bar lines.

```js
createMetronome({ timeSignature: '3/4' });
createMetronome({ timeSignature: ['4/4', '4/4', '3/4', '5/4'] });
```

Group the eighth notes in 7/8 to change which pulses are accented.

| Meter       | Accented eighths |
| ----------- | ---------------- |
| `'7/8'`     | 1                |
| `'2+2+3/8'` | 1, 3, 5          |
| `'3+2+2/8'` | 1, 4, 6          |

The numerator can total 1 to 16. The denominator can be 1, 2, 4, 8, 16 or 32.

### beatUnit

> Optional | defaults to the written note value except in compound eighth meters

In 6/8, 9/8, 12/8 and 15/8, BPM counts dotted quarters by default. In 6/8 at 60 BPM, the beat unit determines how long six clicks take.

```js
// Two dotted quarters, each divided into three eighths. The bar lasts 2 seconds.
createMetronome({ bpm: 60, timeSignature: '6/8', subdivision: 3 });

// Six eighth-note beats. The bar lasts 6 seconds.
createMetronome({ bpm: 60, timeSignature: '6/8', beatUnit: 'eighth' });
```

Choose `'whole'`, `'half'`, `'dotted-quarter'`, `'quarter'`, `'eighth'`, `'sixteenth'` or `'thirty-second'`. Each bar needs 1 to 16 whole pulses. Group accents must land on pulses.

By default, each meter uses its own beat unit. Set one for the entire loop to keep the same note value across bars.

```js
createMetronome({ timeSignature: ['6/8', '3/4'], beatUnit: 'eighth' });
```

### pattern

> One entry per pulse, or one array per bar | defaults to an accent on the first pulse of each group

Use `'accent'`, `'regular'` or `'silent'` for each pulse. A silent pulse also mutes its subdivisions.

```js
// Hear only beats two and four.
createMetronome({
  pattern: ['silent', 'regular', 'silent', 'regular'],
});
```

For a loop, give each bar its own pattern. Changes to pulse count take effect on the next downbeat.

```js
createMetronome({
  timeSignature: ['2/4', '2/4'],
  pattern: [
    ['accent', 'silent'],
    ['regular', 'accent'],
  ],
});
```

Use `clicks` to control individual subdivisions. Supply one value per subdivision. These clicks follow swing and play at full level.

```js
// Accent the offbeat of each pulse.
createMetronome({
  timeSignature: '2/4',
  subdivision: 2,
  pattern: [{ clicks: ['silent', 'accent'] }, { clicks: ['silent', 'accent'] }],
});
```

### subdivision

> `1 | 2 | 3 | 4` | defaults to `1`, or `2` with `swing`

Divide each beat into evenly spaced clicks. Use 3 for triplets or 4 for sixteenth notes when the beat is a quarter note.

### swing

> `number` | optional

Set the fraction of each pair before the second click, from 0.5 (straight) to 0.75. Swing works with two or four clicks per beat.

```js
createMetronome({ swing: 0.6 }); // 60/40 swing
createMetronome({ swing: 2 / 3 }); // Exact shuffle
```

### polyrhythm

> `number` | optional

Layer 2 to 16 evenly spaced high clicks over each bar. Both voices start on beat one. Muting a beat leaves the second voice playing. To leave headroom, the main clicks play at 55% of their level and the second voice at 45%.

```js
// Three against two.
createMetronome({ timeSignature: '2/4', polyrhythm: 3 });
```

### sound

> `'sine' | 'wood' | 'bell'` or custom samples | defaults to `'sine'`

Choose a pure tone, a short wooden tick or a ringing bell. For a custom click, pass mono PCM from a decoded `AudioBuffer`.

```ts
import { createMetronome } from '@francoischalifour/metronome';

function createSampleMetronome(buffer: AudioBuffer) {
  return createMetronome({
    sound: {
      sampleRate: buffer.sampleRate,
      regular: buffer.getChannelData(0),
    },
  });
}
```

You can supply a second `Float32Array` as `accent`. Without it, accents play at full level and regular clicks at 65%.

Each sample can last up to one second, with values from −1 to 1. Both samples share a rate of 8,000 to 192,000 Hz. Long tails fade before the next subdivision. Samples are copied once: pass a new `Float32Array` to change them.

### countInBars

> Integer from `0` to `16` | defaults to `0`

Count in with the first bar’s pulse and an accented downbeat. Rests, subdivisions, the second voice and training start with bar one.

### durationBars

> Integer from `1` to `10000` | defaults to continuous playback

Stop after a fixed number of exercise bars. Silent bars count toward the limit. The count-in is extra.

```js
// Count in for one bar, then practice for eight.
createMetronome({ countInBars: 1, durationBars: 8 });
```

The status becomes `'completed'` at the end of the exercise or `'stopped'` if you call `stop()` early. Each start begins a new session.

### practice

> Object | optional

Combine gaps, tempo changes and random omissions. This exercise plays four bars, goes silent for two, then adds 5 BPM. It repeats the cycle until it reaches 140 BPM, then holds that tempo.

```js
createMetronome({
  bpm: 100,
  practice: {
    playBars: 4,
    silentBars: 2,
    everyBars: 6,
    stepBpm: 5,
    targetBpm: 140,
  },
});
```

| Mode             | Required fields                     | Behavior                                                                            |
| ---------------- | ----------------------------------- | ----------------------------------------------------------------------------------- |
| Gaps             | `playBars`, `silentBars`            | The pulse continues through silent bars.                                            |
| Tempo changes    | `everyBars`, `stepBpm`, `targetBpm` | Step up or down toward the target. Silent bars count.                               |
| Random omissions | `omitProbability`                   | Skip each click independently with a probability from 0 to 1. Counters keep moving. |

Use whole numbers from 1 to 64 for bar counts and 1 to 380 for the tempo step. The target uses the same range as [bpm](#bpm). Stopping resets the tempo to the initial BPM.

### volume

> `number` | defaults to `1`

Gain from 0 (silent) to 1 (full amplitude). Automatic clicks between beats play at half the amplitude of the main beats.

## Playback state

`createMetronome()` returns a `Metronome`. Read its state with `getSnapshot()`. In React, `useMetronome()` returns these fields directly alongside `start()` and `stop()` as a `UseMetronomeResult`.

| Property           | Description                                                          |
| ------------------ | -------------------------------------------------------------------- |
| `status`           | `'stopped'`, `'starting'`, `'playing'`, `'completed'` or `'error'`.  |
| `timeSignature`    | Written meter of the current bar, including any grouping.            |
| `beatUnit`         | Note value counted by BPM in this bar.                               |
| `countInRemaining` | Count-in bars left, including the current one. Zero during practice. |
| `bar`              | Exercise bar starting at `1`. Zero during count-in.                  |
| `bpm`              | Current tempo, including training steps.                             |
| `pattern`          | Ordered beat pattern in the current bar.                             |
| `subdivision`      | Clicks per beat in the current bar.                                  |
| `isGap`            | Whether the current bar is a scheduled silent bar.                   |
| `beat`             | Beat in the bar, starting at `1`.                                    |
| `subBeat`          | Click within the beat, starting at `1`.                              |
| `error`            | Why audio failed to start or stopped, or `null`.                     |

While the output device starts, `status` is `'starting'`. Beat one follows the audio output clock. Stopping silences playback immediately and keeps the audio context ready for five seconds between takes. Calling `stop()` after `'completed'` or `'error'` returns the status to `'stopped'` and clears the error.

If the system suspends audio during playback, for example for a phone call, the metronome resumes it. If the output cannot resume or closes, `status` becomes `'error'` with the message "Audio output stopped. Press play to restart."

Where the browser supports the [Audio Session API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/audioSession) (Safari 16.4 and later), `start()` sets `navigator.audioSession.type` to `'playback'` so clicks play like music rather than sound effects.

The `bar`, `beat` and `subBeat` counters are zero outside playback.

## Browser support and gotchas

The engine needs the Web Audio API and plays nothing during server rendering.

- **Call `start()` from a click or tap.** Browsers block audio that starts without a user gesture. If the output has not started after 3 seconds, `status` becomes `'error'` with the message "Audio blocked. Press play to retry."
- **iOS mute switch.** Safari can silence web audio when the ringer switch is on silent. On Safari 16.4 and later, `start()` requests the `'playback'` audio session, which is meant to play through the switch. On older versions, turn silent mode off.
- **Test coverage.** CI runs the tests in Chromium only. Safari and Firefox are not tested automatically.

## Migrating from 2017

The 2017 `<Metronome>` component with a `render` prop is now the `useMetronome()` hook from `@francoischalifour/react-metronome`. Rename `tempo` to `bpm`, and replace `beatsPerMeasure` with `timeSignature`, for example `'5/4'`.

The `beats`, `alternateBeats` and `crossBeats` options throw a `TypeError`. Use [timeSignature](#timesignature), [pattern](#pattern) and [polyrhythm](#polyrhythm) instead.

## License

MIT © [François Chalifour](https://francoischalifour.com)
