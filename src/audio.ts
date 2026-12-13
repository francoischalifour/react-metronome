export interface Rhythm {
  tempo: number;
  beatsPerMeasure: number;
  subdivision: number;
  beatFrequency: number;
  subdivisionFrequency: number;
  beatVolume: number;
  subdivisionVolume: number;
}

const defaults: Rhythm = {
  tempo: 120,
  beatsPerMeasure: 4,
  subdivision: 1,
  beatFrequency: 880,
  subdivisionFrequency: 440,
  beatVolume: 1,
  subdivisionVolume: 0.5,
};

const keys = Object.keys(defaults) as (keyof Rhythm)[];

export function settings(options: Partial<Rhythm>): Rhythm {
  const rhythm = { ...defaults };
  for (const key of keys) {
    rhythm[key] = options[key] ?? defaults[key];
  }
  for (const [key, min, max] of limits) {
    const value = rhythm[key];
    if (
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      ((key === 'beatsPerMeasure' || key === 'subdivision') &&
        !Number.isInteger(value))
    ) {
      throw new RangeError(`Invalid ${key}: expected ${min}–${max}`);
    }
  }
  return rhythm;
}

const limits = [
  ['tempo', 20, 400],
  ['beatsPerMeasure', 1, 16],
  ['subdivision', 1, 4],
  ['beatFrequency', 20, 10000],
  ['subdivisionFrequency', 20, 10000],
  ['beatVolume', 0, 1],
  ['subdivisionVolume', 0, 1],
] as const;

const sampleRate = 24000;
function click(hz: number, volume: number) {
  const samples = new Float32Array(sampleRate * 0.03);
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    samples[i] =
      volume * Math.sin(2 * Math.PI * hz * t) * (1 - i / samples.length) ** 4;
  }
  return samples;
}

// Loop a single mono bar on the audio thread. No per-pulse audio allocations.
function measure(context: AudioContext, rhythm: Rhythm) {
  const {
    tempo,
    beatsPerMeasure,
    subdivision,
    beatFrequency,
    subdivisionFrequency,
    beatVolume,
    subdivisionVolume,
  } = rhythm;
  const duration = (beatsPerMeasure * 60) / tempo;
  const buffer = context.createBuffer(
    1,
    Math.round(duration * sampleRate),
    sampleRate
  );
  const channel = buffer.getChannelData(0);
  const accent = click(beatFrequency, beatVolume);
  const beat = click(subdivisionFrequency, beatVolume);
  const offbeat = click(subdivisionFrequency, subdivisionVolume);
  const count = beatsPerMeasure * subdivision;
  for (let i = 0; i < count; i++) {
    channel.set(
      i === 0 ? accent : i % subdivision === 0 ? beat : offbeat,
      Math.round((i * channel.length) / count)
    );
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  // Compensate for rounding the bar to a whole number of samples.
  source.playbackRate.value = buffer.duration / duration;
  source.connect(context.destination);
  return source;
}

export function play(
  context: AudioContext,
  initial: Rhythm,
  pulse: (beat: number, subBeat: number, notify: boolean) => void
) {
  let rhythm = initial;
  let source = measure(context, rhythm);
  let origin = context.currentTime;
  let last = -1;
  let refresh = false;
  let timer: ReturnType<typeof setTimeout>;
  source.start(origin);

  function observe() {
    const { tempo, subdivision, beatsPerMeasure } = rhythm;
    const rate = (tempo * subdivision) / 60;
    const position = (context.currentTime - origin) * rate;
    const index = Math.floor(position);
    timer = setTimeout(
      observe,
      Math.max(4, ((index + 1 - position) * 1000) / rate)
    );
    if (index !== last || refresh) {
      const notify = index !== last;
      refresh = false;
      last = index;
      pulse(
        (Math.floor(index / subdivision) % beatsPerMeasure) + 1,
        (index % subdivision) + 1,
        notify
      );
    }
  }

  timer = setTimeout(observe, 0);
  return {
    update(next: Rhythm) {
      if (keys.every(key => next[key] === rhythm[key])) return;
      const replacement = measure(context, next);
      const now = context.currentTime;
      const beats = ((now - origin) * rhythm.tempo) / 60;
      const offset = ((beats % next.beatsPerMeasure) * 60) / next.tempo;
      replacement.start(now, offset * replacement.playbackRate.value);
      source.stop(now);
      source = replacement;
      origin = now - (beats * 60) / next.tempo;
      // A meter edit can relabel the current pulse without playing a new one.
      if (
        last >= 0 &&
        (next.beatsPerMeasure !== rhythm.beatsPerMeasure ||
          next.subdivision !== rhythm.subdivision)
      ) {
        last = Math.floor(beats * next.subdivision);
        refresh = true;
      }
      rhythm = next;
      clearTimeout(timer);
      timer = setTimeout(observe, 0);
    },
    stop() {
      clearTimeout(timer);
      source.stop();
    },
  };
}
