# Metronome

[Open the metronome](https://metronome.francoischalifour.com) to practice in your browser. Use the Web Audio engine directly or through its React hook.

<p align="center">
  <a href="https://metronome.francoischalifour.com">
    <img src="https://github.com/user-attachments/assets/2f6d99ea-5b78-429b-9871-0e72e9636e3a" alt="Open Metronome, shown playing at 140 BPM on beat three" width="60%">
  </a>
</p>

## `createMetronome()`

Import `createMetronome()` from `@francoischalifour/metronome` to use Web Audio without React. It returns a `Metronome`. Pass initial options and an optional callback that receives a read-only `MetronomeSnapshot` on playback changes. Read `getSnapshot()` at any time for the same state as the hook. Call `configure({ bpm: 96 })` to change only the tempo. Omitted settings stay in place. Pass `undefined` to clear an option, for example `configure({ practice: undefined })`. Each supplied option replaces its whole value. Change a meter and its pattern together when their lengths differ. Invalid changes leave playback settings intact. Call `stop()` to release audio resources.

## `useMetronome()`

`@francoischalifour/react-metronome` exports `useMetronome()`. Its `UseMetronomeResult` combines the snapshot with `start()` and `stop()`. Pass the complete exercise on each render. Removing a prop restores its default. The hook requires React 16.8 or later.

## Options

Both packages accept the same optional settings and export `MetronomeOptions` and `MetronomeSnapshot`. Use `satisfies MetronomeOptions` when declaring a reusable exercise to preserve literal types.

You can change the rhythm, sound and training during playback. Count-in and bar limits apply on the next start. Invalid numeric values throw a `RangeError` when supplied.

### timeSignature

> `string | readonly string[]` | defaults to `'4/4'`

Use a single meter such as `'3/4'`, `'6/8'` or `'7/8'`. Pass the entire repeating sequence in order, for example `['4/4', '4/4', '3/4', '5/4']`. The BPM pulse stays steady across bar lines.

For grouped accents, write `'2+2+3/8'` to accent eighths 1, 3 and 5, or `'3+2+2/8'` to accent 1, 4 and 6. Plain `'7/8'` accents only the downbeat. The numerator may total 1 to 16. The denominator can be 1, 2, 4, 8, 16 or 32.

### beatUnit

> Optional | defaults to the written note value except in compound eighth meters

In `'6/8'`, `'9/8'`, `'12/8'` and `'15/8'`, BPM counts dotted quarters. At 60 BPM, a 6/8 bar lasts two seconds. Set `subdivision: 3` to hear every eighth without changing the bar duration. Set `beatUnit: 'eighth'` to count six pulses instead, making the same bar last six seconds at 60 BPM.

Choose `'whole'`, `'half'`, `'dotted-quarter'`, `'quarter'`, `'eighth'`, `'sixteenth'` or `'thirty-second'`. In `'4/4'`, `'half'` gives two pulses per bar. For `['6/8', '3/4']`, `'eighth'` keeps six equal pulses in each bar. Without an override, each bar uses its own default.

Every bar must contain 1 to 16 whole pulses. Group accents must land on pulses. For example, `'3/4'` cannot be counted in whole half notes.

### bpm

> `number` | defaults to `120`

The pulse in beats per minute, from `20` to `400`. Decimals are allowed.

### pattern

> One array of `'accent'`, `'regular'` or `'silent'` values per bar | optional

Supply one entry per BPM pulse. In a single bar of `'4/4'`, use `['silent', 'regular', 'silent', 'regular']` to hear only beats two and four. A silent pulse also mutes its subdivisions. By default, the first pulse of each written group is accented.

For a loop, pass one array per bar in order. With `timeSignature: ['2/4', '2/4']`, the pattern `[['accent', 'silent'], ['regular', 'accent']]` plays three clicks over four beats. Changes to pulse count take effect on the next downbeat.

To play just the offbeat, use `{ clicks: ['silent', 'accent'] }` for that pulse with `subdivision: 2`. Supply exactly one value per subdivision. Explicit clicks follow swing and use the full regular or accent sound. The returned `pattern` describes the current bar.

### subdivision

> `1 | 2 | 3 | 4` | defaults to `1`, or `2` with `swing`

Integers from `1` to `4` divide each beat evenly. Use `swing` to change the spacing within each pair.

### swing

> `number` | optional

Set the fraction of each pair before the second click, from `0.5` (straight) to `0.75`. Use `0.6` for 60/40 or `2 / 3` for an exact shuffle. Set `subdivision` to `2` (the default with swing) or `4` to swing eighths or sixteenths respectively when the beat is a quarter note.

### polyrhythm

> `number` | optional

Layer a higher voice over the beat pattern. It plays `2` to `16` evenly spaced clicks per bar, starting on beat one. For a 3:2 polyrhythm, use `timeSignature: '2/4'` and `polyrhythm: 3`. Muting an individual beat leaves the second voice playing.

### sound

> `'sine' | 'wood' | 'bell' | { sampleRate: number, regular: Float32Array, accent?: Float32Array }` | defaults to `'sine'`

Choose a pure tone, a short wooden tick or a ringing bell. For a custom click, pass mono PCM such as `{ sampleRate: buffer.sampleRate, regular: buffer.getChannelData(0) }` from a decoded audio buffer.

Each sample can last up to one second, with values from −1 to 1 at 8,000 to 192,000 Hz. Both samples share the source rate. Without a separate `accent`, accents play the regular sample at full level and regular clicks play at 65%. Long tails fade before the next subdivision. Reuse the same sound object across renders and pass a new one to change samples.

### countInBars

> Integer from `0` to `16` | defaults to `0`

Count in with the first bar’s pulse and an accented downbeat. Rests, subdivisions, the second voice and training start with bar one.

### durationBars

> Integer from `1` to `10000` | defaults to continuous playback

Stop automatically after this many exercise bars, including silent bars. With `countInBars: 1` and `durationBars: 8`, you hear one count-in and practice for eight bars. Natural completion stops the clicks and sets `status` to `'completed'`. Calling `stop()` during playback sets it to `'stopped'`. Each start begins a new session.

### practice

> Object | optional

Combine any of these groups in one object. Include every field in each group you use. For four bars on and two off, increasing by 5 BPM each cycle until 140, use `{ playBars: 4, silentBars: 2, everyBars: 6, stepBpm: 5, targetBpm: 140 }`. Silent bars count toward tempo changes.

- **Random omissions** skip each click independently with probability `omitProbability` from `0` to `1`. The beat and subdivision counters keep moving.
- **Gaps** repeat `playBars` bars with the click and `silentBars` bars without it. The pulse continues through the silence.
- **Tempo training** moves the tempo up or down by `stepBpm` after each group of `everyBars` bars and holds at `targetBpm`. Stopping resets the tempo to `bpm`.

Bar counts are integers from `1` to `64`. The step is a positive integer up to `380`. The target uses the same range as `bpm`. Omit `practice` for a steady click.

### volume

> `number` | defaults to `1`

Gain from `0` (silent) to `1` (full amplitude). Automatic clicks between beats play at half the amplitude of the main beats.

## Return value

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
| `start()`          | Start on beat one. Call from a user gesture to unlock audio.         |
| `stop()`           | Cancel startup or stop playback.                                     |
| `error`            | The startup `Error`, or `null`.                                      |

While the output device starts, `status` is `'starting'`. Beat one follows the audio output clock. Stopping silences playback immediately and keeps the audio context ready for five seconds between takes.

All three counters are `0` outside playback. The `start()` and `stop()` functions keep the same identity across renders.

## License

MIT © [François Chalifour](https://francoischalifour.com)
