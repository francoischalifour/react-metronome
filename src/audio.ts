import { samePractice, type Rhythm } from './rhythm';

export interface Position {
  bar: number;
  beat: number;
  subBeat: number;
  bpm: number;
  beats: Rhythm['beats'];
  subdivision: number;
  isGap: boolean;
}

// One section loops until the next meter change, gap or tempo step.
interface Section {
  origin: number;
  bar: number;
  rhythm: Rhythm;
  isGap: boolean;
  source?: AudioBufferSourceNode;
  elapsedBars?: number;
}

function barDuration({ beats, bpm }: Rhythm) {
  return (beats.length * 60) / bpm;
}

function swapMeters(rhythm: Rhythm): Rhythm {
  return rhythm.alternateBeats
    ? { ...rhythm, beats: rhythm.alternateBeats, alternateBeats: rhythm.beats }
    : rhythm;
}

// Keep steady bars looping. Only schedule individual bars when their
// length or a fresh set of omitted clicks can change at each downbeat.
function following(section: Section): Section | undefined {
  const { rhythm, isGap, bar, origin, elapsedBars = 0 } = section;
  const { practice, bpm } = rhythm;
  const perBar =
    rhythm.alternateBeats ||
    (practice && 'omitProbability' in practice && practice.omitProbability > 0);
  let remaining = Infinity;
  let nextBpm = bpm;
  let gap = isGap;
  if (practice && 'playBars' in practice) {
    remaining = (isGap ? practice.silentBars : practice.playBars) - elapsedBars;
    gap = !isGap;
  } else if (practice && 'stepBpm' in practice && bpm !== practice.targetBpm) {
    const { everyBars, targetBpm, stepBpm } = practice;
    remaining = everyBars - elapsedBars;
    nextBpm =
      bpm < targetBpm
        ? Math.min(targetBpm, bpm + stepBpm)
        : Math.max(targetBpm, bpm - stepBpm);
  }
  const bars = perBar ? 1 : remaining;
  if (!Number.isFinite(bars)) return;
  const transition = bars === remaining;
  const next = swapMeters(rhythm);
  return {
    origin: origin + bars * barDuration(rhythm),
    bar: bar + bars,
    rhythm: transition && bpm !== nextBpm ? { ...next, bpm: nextBpm } : next,
    elapsedBars: transition ? 0 : elapsedBars + bars,
    isGap: transition ? gap : isGap,
  };
}

function beatAt(index: number, rhythm: Rhythm) {
  return rhythm.subdivision === 2 && index % 2
    ? Math.floor(index / 2) + rhythm.offbeat
    : index / rhythm.subdivision;
}
function indexAt(phase: number, rhythm: Rhythm) {
  const beat = Math.floor(phase);
  return rhythm.subdivision === 2
    ? 2 * beat + Number(phase - beat >= rhythm.offbeat)
    : Math.floor(phase * rhythm.subdivision);
}

// Resume at the first event on either voice without replaying a click tail.
function nextBeat(phase: number, rhythm: Rhythm) {
  const main = beatAt(indexAt(phase, rhythm) + 1, rhythm);
  if (!rhythm.crossBeats) return main;
  const period = rhythm.beats.length / rhythm.crossBeats;
  return Math.min(main, (Math.floor(phase / period) + 1) * period);
}

const clickDuration = 0.03;

function click(sampleRate: number, hz: number, sound: Rhythm['sound']) {
  const samples = new Float32Array(Math.floor(sampleRate * clickDuration));
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    const angle = 2 * Math.PI * hz * t;
    const wave =
      sound === 'wood'
        ? 0.65 * Math.sin(1.7 * angle) + 0.35 * Math.sin(3.1 * angle)
        : sound === 'bell'
          ? 0.7 * Math.sin(angle) + 0.3 * Math.sin(2.76 * angle)
          : Math.sin(angle);
    samples[i] =
      wave *
      (1 - i / samples.length) **
        (sound === 'wood' ? 8 : sound === 'bell' ? 2 : 4);
  }
  return samples;
}

export function play(
  context: AudioContext,
  initial: Rhythm,
  pulse: (position: Position) => void
) {
  const output = context.createGain();
  output.gain.value = initial.volume;
  output.connect(context.destination);
  const rate = context.sampleRate;
  let voice: Rhythm['sound'] | undefined;
  let regular: Float32Array, accent: Float32Array, offbeat: Float32Array;
  let cross: Float32Array | undefined;

  function createBar(rhythm: Rhythm) {
    const { beats, subdivision, practice, sound, crossBeats } = rhythm;
    if (sound !== voice) {
      voice = sound;
      regular = click(rate, 440, sound);
      accent = click(rate, 880, sound);
      offbeat = regular.map(sample => sample * 0.5);
    }
    const omit =
      practice && 'omitProbability' in practice ? practice.omitProbability : 0;
    const buffer = context.createBuffer(
      1,
      Math.round(barDuration(rhythm) * rate),
      rate
    );
    const channel = buffer.getChannelData(0);
    function mix(at: number, samples: Float32Array, gain: number) {
      if (omit && Math.random() < omit) return;
      const frame = Math.round(at * channel.length);
      if (gain === 1) {
        channel.set(samples, frame);
        return;
      }
      for (let j = 0; j < samples.length; j++) {
        const pos = frame + j;
        if (pos >= channel.length) break;
        channel[pos] = channel[pos]! + samples[j]! * gain;
      }
    }
    beats.forEach((beat, i) => {
      if (beat === 'silent') return;
      for (let j = 0; j < subdivision; j++) {
        mix(
          (i + beatAt(j, rhythm)) / beats.length,
          j ? offbeat : beat === 'accent' ? accent : regular,
          crossBeats ? 0.55 : 1
        );
      }
    });
    if (crossBeats) {
      cross ??= click(rate, 1280, 'wood');
      for (let i = 0; i < crossBeats; i++) mix(i / crossBeats, cross, 0.45);
    }
    return buffer;
  }

  let cachedRhythm: Rhythm | undefined;
  let buffer: AudioBuffer;
  function start(section: Section, offset = 0) {
    if (section.isGap) return;
    const { rhythm, origin } = section;
    if (
      cachedRhythm !== rhythm ||
      (rhythm.practice && 'omitProbability' in rhythm.practice)
    ) {
      buffer = createBar(rhythm);
      cachedRhythm = rhythm;
    }
    const source = context.createBufferSource();
    section.source = source;
    source.buffer = buffer;
    source.loop = true;
    const duration = barDuration(rhythm);
    source.playbackRate.value = buffer.duration / duration;
    source.connect(output);
    const fraction = offset / rhythm.beats.length;
    source.start(
      origin + fraction * duration,
      Math.round((fraction % 1) * buffer.length) / rate
    );
  }

  let requested = initial;
  let current: Section = {
    origin: context.currentTime,
    bar: 1,
    rhythm: initial,
    isGap: false,
  };
  let changedAt = current.origin;
  let last = -1;
  let timer: ReturnType<typeof setTimeout>;
  const queue: Section[] = [];
  start(current);

  function enqueue(next: Section, offset = 0) {
    const previous = queue.at(-1) ?? current;
    previous.source?.stop(next.origin);
    queue.push(next);
    start(next, offset);
  }

  // Schedule on the audio clock. React only observes positions, never starts a bar.
  function schedule() {
    let tail = queue.at(-1) ?? current;
    while (tail.origin <= context.currentTime + 3) {
      let next = following(tail);
      if (!next) break;
      // A backgrounded tab may wake after the lookahead ran out. Skip
      // elapsed sections without allocating buffers or replaying clicks.
      const now = context.currentTime;
      let offset = 0;
      if (next.origin < now) {
        const { practice } = next.rhythm;
        if (!next.rhythm.alternateBeats && practice && 'playBars' in practice) {
          const bars = practice.playBars + practice.silentBars;
          const cycle = bars * barDuration(next.rhythm);
          const skipped = Math.floor((now - next.origin) / cycle);
          next.origin += skipped * cycle;
          next.bar += skipped * bars;
        }
        let after = following(next);
        while (after && after.origin <= now) {
          next = after;
          after = following(next);
        }
        offset = nextBeat(
          ((now - next.origin) * next.rhythm.bpm) / 60,
          next.rhythm
        );
      }
      enqueue(next, offset);
      tail = next;
    }
  }

  function advance(time: number) {
    while (queue[0] && queue[0].origin <= time) {
      current = queue.shift()!;
      last = -1;
    }
  }

  function observe() {
    const outputTime = context.getOutputTimestamp?.().contextTime;
    const time = outputTime ?? context.currentTime;
    // A new output clock can read zero while the first click is still queued.
    if (outputTime === 0 || time < changedAt) {
      timer = setTimeout(observe, 8);
      return;
    }
    schedule();
    advance(time);
    const { origin, rhythm, isGap, bar } = current;
    const { bpm, beats, subdivision } = rhythm;
    const speed = bpm / 60;
    const position = (time - origin) * speed;
    const index = indexAt(position, rhythm);
    timer = setTimeout(
      observe,
      Math.max(4, ((beatAt(index + 1, rhythm) - position) * 1000) / speed)
    );
    if (index > last) {
      last = index;
      pulse({
        bpm,
        beats,
        subdivision,
        isGap,
        bar: bar + Math.floor(index / (beats.length * subdivision)),
        beat: (Math.floor(index / subdivision) % beats.length) + 1,
        subBeat: (index % subdivision) + 1,
      });
    }
  }

  schedule();
  timer = setTimeout(observe, 0);
  return {
    update(next: Rhythm) {
      const prev = requested;
      requested = next;
      if (next.volume !== prev.volume)
        output.gain.setTargetAtTime(next.volume, context.currentTime, 0.003);
      const samePattern =
        next.beats.length === prev.beats.length &&
        next.beats.every((beat, i) => beat === prev.beats[i]);
      const sameMode = samePractice(prev.practice, next.practice);
      if (
        samePattern &&
        next.alternateBeats?.length === prev.alternateBeats?.length &&
        next.sound === prev.sound &&
        next.crossBeats === prev.crossBeats &&
        next.offbeat === prev.offbeat &&
        sameMode &&
        next.bpm === prev.bpm &&
        next.subdivision === prev.subdivision
      )
        return;

      const now = context.currentTime;
      schedule();
      advance(now);
      for (const pending of queue) pending.source?.stop(now);
      queue.length = 0;
      const { rhythm, origin, bar, isGap } = current;
      const elapsed = ((now - origin) * rhythm.bpm) / 60;
      // Preserve progress through a training section on live edits.
      const completed = Math.floor(elapsed / rhythm.beats.length);
      const phase = elapsed - completed * rhythm.beats.length;
      const continuingRamp =
        prev.practice &&
        'stepBpm' in prev.practice &&
        next.practice &&
        'stepBpm' in next.practice;
      const preserveBars =
        sameMode ||
        (prev.practice &&
          'everyBars' in prev.practice &&
          next.practice &&
          'everyBars' in next.practice &&
          prev.practice.everyBars === next.practice.everyBars &&
          rhythm.bpm !== prev.practice.targetBpm);
      const bpm =
        next.bpm === prev.bpm && (sameMode || continuingRamp)
          ? rhythm.bpm
          : next.bpm;
      if ((bar + completed) % 2 === 0) next = swapMeters(next);
      const resizing = next.beats.length !== rhythm.beats.length;
      const active = {
        ...next,
        bpm,
        beats: resizing ? rhythm.beats : next.beats,
        subdivision: resizing ? rhythm.subdivision : next.subdivision,
        offbeat: resizing ? rhythm.offbeat : next.offbeat,
      };
      const replacement: Section = {
        origin: now - (phase * 60) / bpm,
        bar: bar + completed,
        rhythm: active,
        isGap: sameMode && isGap,
        elapsedBars: preserveBars ? (current.elapsedBars ?? 0) + completed : 0,
      };
      const since = elapsed - beatAt(indexAt(elapsed, rhythm), rhythm);
      const tail = Math.max(0, clickDuration - (since * 60) / rhythm.bpm);
      const offset = nextBeat(phase, active);
      const when = replacement.origin + (offset * 60) / bpm;
      if (resizing && sameMode && bpm === rhythm.bpm) {
        replacement.source = current.source;
      } else {
        current.source?.stop(Math.min(when, now + tail));
        start(replacement, offset);
      }
      current = replacement;
      if (resizing) {
        // Finish the old meter. Carry a coincident gap or tempo step into
        // the new meter, including any bars left until the next step.
        const nextBar = replacement.bar + 1;
        const boundary = replacement.origin + barDuration(active);
        const change = following(replacement);
        const section = change?.bar === nextBar ? change : replacement;
        enqueue({
          origin: boundary,
          bar: nextBar,
          rhythm: { ...swapMeters(next), bpm: section.rhythm.bpm },
          isGap: section.isGap,
          elapsedBars:
            section === replacement
              ? (replacement.elapsedBars ?? 0) + 1
              : section.elapsedBars,
        });
      }
      last = -1;
      changedAt = now;
      clearTimeout(timer);
      schedule();
      timer = setTimeout(observe, 0);
    },
    stop() {
      clearTimeout(timer);
      current.source?.stop(context.currentTime);
      for (const section of queue) section.source?.stop(context.currentTime);
      output.disconnect();
    },
  };
}
