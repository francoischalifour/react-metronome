export interface Rhythm {
  /** Tempo in beats per minute, from 20 to 400. Defaults to 120. */
  bpm: number;
  /** Whole beats per bar, from 1 to 16. Defaults to 4. */
  beatsPerBar: number;
  /** Clicks per beat, from 1 to 4, including the beat itself. Defaults to 1. */
  subdivision: number;
  /** Play a higher pitch on beat one of each bar. Defaults to true. */
  accent: boolean;
  /** Linear gain from 0 (silent) to 1 (full volume). Defaults to 1. */
  volume: number;
}

export function validate(rhythm: Rhythm) {
  function range(
    key: Exclude<keyof Rhythm, 'accent'>,
    min: number,
    max: number,
    integer = false
  ) {
    const n = rhythm[key];
    if (
      !Number.isFinite(n) ||
      n < min ||
      n > max ||
      (integer && !Number.isInteger(n))
    ) {
      throw new RangeError(
        `${key} must be ${integer ? 'an integer ' : ''}between ${min} and ${max}`
      );
    }
  }
  range('bpm', 20, 400);
  range('beatsPerBar', 1, 16, true);
  range('subdivision', 1, 4, true);
  range('volume', 0, 1);
}

// Even at 400 BPM with four pulses per beat the gap is 37.5 ms.
const clickDuration = 0.03;

function click(sampleRate: number, hz: number) {
  const samples = new Float32Array(Math.floor(sampleRate * clickDuration));
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    samples[i] = Math.sin(2 * Math.PI * hz * t) * (1 - i / samples.length) ** 4;
  }
  return samples;
}

export function play(
  context: AudioContext,
  initial: Rhythm,
  pulse: (beat: number, subBeat: number) => void
) {
  const output = context.createGain();
  output.gain.value = initial.volume;
  output.connect(context.destination);
  // The click shapes depend only on this audio context's sample rate.
  const sampleRate = context.sampleRate;
  const beat = click(sampleRate, 440);
  const accentedBeat = click(sampleRate, 880);
  const offbeat = beat.map(sample => sample * 0.5);

  function createBar({ bpm, beatsPerBar, subdivision, accent }: Rhythm) {
    const duration = (beatsPerBar * 60) / bpm;
    const buffer = context.createBuffer(
      1,
      Math.round(duration * sampleRate),
      sampleRate
    );
    const channel = buffer.getChannelData(0);
    const downbeat = accent ? accentedBeat : beat;
    const count = beatsPerBar * subdivision;
    function frame(index: number) {
      return Math.round((index * channel.length) / count);
    }
    for (let i = 0; i < count; i++) {
      channel.set(
        i === 0 ? downbeat : i % subdivision === 0 ? beat : offbeat,
        frame(i)
      );
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // Correct the period after rounding the bar to whole samples.
    source.playbackRate.value = buffer.duration / duration;
    source.connect(output);
    return {
      start(time: number, index: number) {
        source.start(time, frame(index % count) / sampleRate);
      },
      stop(time: number) {
        source.stop(time);
      },
    };
  }

  let rhythm = initial;
  let source = createBar(rhythm);
  let origin = context.currentTime;
  let changedAt = origin;
  let last = -1;
  let timer: ReturnType<typeof setTimeout>;
  source.start(origin, 0);

  function observe() {
    // The device may still be playing an earlier frame than the renderer.
    const time =
      context.getOutputTimestamp?.().contextTime ?? context.currentTime;
    const { bpm, subdivision, beatsPerBar } = rhythm;
    const rate = (bpm * subdivision) / 60;
    const position = (time - origin) * rate;
    const index = Math.floor(position);
    // Never extrapolate a newly edited tempo backwards into queued audio.
    if (time < changedAt) {
      timer = setTimeout(observe, 8);
      return;
    }
    timer = setTimeout(
      observe,
      Math.max(4, ((index + 1 - position) * 1000) / rate)
    );
    if (index > last) {
      last = index;
      pulse(
        (Math.floor(index / subdivision) % beatsPerBar) + 1,
        (index % subdivision) + 1
      );
    }
  }

  timer = setTimeout(observe, 0);
  return {
    update(next: Rhythm) {
      if (next.volume !== rhythm.volume) {
        output.gain.setTargetAtTime(next.volume, context.currentTime, 0.003);
      }
      if (
        next.bpm === rhythm.bpm &&
        next.subdivision === rhythm.subdivision &&
        next.beatsPerBar === rhythm.beatsPerBar &&
        next.accent === rhythm.accent
      ) {
        rhythm = next;
        return;
      }
      const replacement = createBar(next);
      const now = context.currentTime;
      const beats = ((now - origin) * rhythm.bpm) / 60;
      const previousPeriod = 60 / rhythm.bpm / rhythm.subdivision;
      const elapsed = ((beats * rhythm.subdivision) % 1) * previousPeriod;
      // Preserve the fractional beat. Start on a whole pulse so a speedup
      // cannot play the tail of a click that has already finished.
      const position = beats * next.subdivision;
      const index = Math.floor(position) + 1;
      const when =
        now + ((index - position) * 60) / next.bpm / next.subdivision;
      replacement.start(when, index);
      source.stop(Math.min(when, now + Math.max(0, clickDuration - elapsed)));
      source = replacement;
      origin = now - (beats * 60) / next.bpm;
      changedAt = now;
      if (
        next.subdivision !== rhythm.subdivision ||
        next.beatsPerBar !== rhythm.beatsPerBar
      ) {
        last = -1;
      }
      rhythm = next;
      clearTimeout(timer);
      timer = setTimeout(observe, 0);
    },
    stop() {
      clearTimeout(timer);
      source.stop(context.currentTime);
      output.disconnect();
    },
  };
}
