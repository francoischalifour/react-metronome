export interface Rhythm {
  tempo: number;
  beatsPerMeasure: number;
  subdivision: number;
  accent: boolean;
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
  range('tempo', 20, 400);
  range('beatsPerMeasure', 1, 16, true);
  range('subdivision', 1, 4, true);
  range('volume', 0, 1);
}

// Even at 400 BPM with four pulses per beat the gap is 37.5 ms.
const clickDuration = 0.03;

function click(sampleRate: number, hz: number, volume: number) {
  const samples = new Float32Array(Math.floor(sampleRate * clickDuration));
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    samples[i] =
      volume * Math.sin(2 * Math.PI * hz * t) * (1 - i / samples.length) ** 4;
  }
  return samples;
}

function measure(context: AudioContext, rhythm: Rhythm, output: AudioNode) {
  const { tempo, beatsPerMeasure, subdivision, accent } = rhythm;
  const duration = (beatsPerMeasure * 60) / tempo;
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.round(duration * rate), rate);
  const channel = buffer.getChannelData(0);
  const beat = click(rate, 440, 1);
  const downbeat = accent ? click(rate, 880, 1) : beat;
  const offbeat = subdivision > 1 ? click(rate, 440, 0.5) : beat;
  const count = beatsPerMeasure * subdivision;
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
      source.start(time, frame(index % count) / rate);
    },
    stop(time: number) {
      source.stop(time);
    },
  };
}

export function play(
  context: AudioContext,
  initial: Rhythm,
  pulse: (beat: number, subBeat: number) => void
) {
  const output = context.createGain();
  output.gain.value = initial.volume;
  output.connect(context.destination);
  let rhythm = initial;
  let source = measure(context, rhythm, output);
  let origin = context.currentTime;
  let changedAt = origin;
  let last = -1;
  let timer: ReturnType<typeof setTimeout>;
  source.start(origin, 0);

  function observe() {
    // The device may still be playing an earlier frame than the renderer.
    const time =
      context.getOutputTimestamp?.().contextTime ?? context.currentTime;
    const { tempo, subdivision, beatsPerMeasure } = rhythm;
    const rate = (tempo * subdivision) / 60;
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
        (Math.floor(index / subdivision) % beatsPerMeasure) + 1,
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
        next.tempo === rhythm.tempo &&
        next.subdivision === rhythm.subdivision &&
        next.beatsPerMeasure === rhythm.beatsPerMeasure &&
        next.accent === rhythm.accent
      ) {
        rhythm = next;
        return;
      }
      const replacement = measure(context, next, output);
      const now = context.currentTime;
      const beats = ((now - origin) * rhythm.tempo) / 60;
      const previousPeriod = 60 / rhythm.tempo / rhythm.subdivision;
      const elapsed = ((beats * rhythm.subdivision) % 1) * previousPeriod;
      // Preserve the fractional beat. Start on a whole pulse so a speedup
      // cannot play the tail of a click that has already finished.
      const position = beats * next.subdivision;
      const index = Math.floor(position) + 1;
      const when =
        now + ((index - position) * 60) / next.tempo / next.subdivision;
      replacement.start(when, index);
      source.stop(Math.min(when, now + Math.max(0, clickDuration - elapsed)));
      source = replacement;
      origin = now - (beats * 60) / next.tempo;
      changedAt = now;
      if (
        next.subdivision !== rhythm.subdivision ||
        next.beatsPerMeasure !== rhythm.beatsPerMeasure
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
