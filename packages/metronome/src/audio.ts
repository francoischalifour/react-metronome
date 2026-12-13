import { samePractice, type Rhythm } from './rhythm';
import type { Position } from './types';

// One section loops until the next meter change, gap or tempo step.
interface Section {
  origin: number;
  bar: number;
  rhythm: Rhythm;
  isGap: boolean;
  source?: AudioBufferSourceNode;
  exercise?: Rhythm;
  gapStart: number;
  rampStart: number;
}

function barDuration({ beats, bpm }: Rhythm) {
  return (beats.length * 60) / bpm;
}

function atBar(rhythm: Rhythm, bar: number): Rhythm {
  const { meters } = rhythm;
  if (!meters) return rhythm;
  const meter = meters[(bar - 1) % meters.length]!;
  return { ...rhythm, ...meter };
}

function countIn(exercise: Rhythm): Rhythm {
  return {
    ...exercise,
    beats: exercise.beats.map((_, i) => (i === 0 ? 'accent' : 'regular')),
    subdivision: 1,
    offbeat: 0.5,
    practice: undefined,
    crossBeats: 0,
    meters: undefined,
  };
}

// Gaps and tempo steps count bars independently, including silent bars.
// Loop the buffer until the earliest boundary and apply all changes there.
function following(section: Section): Section | undefined {
  const { rhythm, isGap, bar, origin, gapStart, rampStart } = section;
  if (section.exercise)
    return {
      origin: origin + (1 - bar) * barDuration(rhythm),
      bar: 1,
      rhythm: section.exercise,
      gapStart: 1,
      rampStart: 1,
      isGap: false,
    };
  if (bar > rhythm.durationBars) return;
  const { practice, bpm } = rhythm;
  const gapIn = practice?.playBars
    ? (isGap ? practice.playBars + practice.silentBars : practice.playBars) -
      ((bar - gapStart) % (practice.playBars + practice.silentBars))
    : Infinity;
  const stepIn =
    practice?.everyBars && bpm !== practice.targetBpm
      ? practice.everyBars - ((bar - rampStart) % practice.everyBars)
      : Infinity;
  const perBar = rhythm.meters || (!isGap && practice?.omitProbability);
  const bars = perBar
    ? 1
    : Math.min(gapIn, stepIn, rhythm.durationBars + 1 - bar);
  if (!Number.isFinite(bars)) return;
  let next = atBar(rhythm, bar + bars);
  if (bars === stepIn && practice?.stepBpm) {
    const { targetBpm, stepBpm } = practice;
    next = {
      ...next,
      bpm:
        bpm < targetBpm
          ? Math.min(targetBpm, bpm + stepBpm)
          : Math.max(targetBpm, bpm - stepBpm),
    };
  }
  return {
    origin: origin + bars * barDuration(rhythm),
    bar: bar + bars,
    rhythm: next,
    gapStart,
    rampStart,
    isGap:
      bar + bars > rhythm.durationBars || (bars === gapIn ? !isGap : isGap),
  };
}

function beatAt(index: number, { subdivision, offbeat }: Rhythm) {
  return (index + (index % 2 ? 2 * offbeat - 1 : 0)) / subdivision;
}
function indexAt(phase: number, rhythm: Rhythm) {
  const index = Math.floor(phase * rhythm.subdivision);
  return index % 2 && phase < beatAt(index, rhythm) ? index - 1 : index;
}

// Resume at the first event on either voice without replaying a click tail.
function nextBeat(phase: number, rhythm: Rhythm) {
  const main = beatAt(indexAt(phase, rhythm) + 1, rhythm);
  if (!rhythm.crossBeats) return main;
  const period = rhythm.beats.length / rhythm.crossBeats;
  return Math.min(main, (Math.floor(phase / period) + 1) * period);
}

const clickDuration = 0.03;

function click(
  sampleRate: number,
  hz: number,
  sound: Rhythm['sound'],
  duration = clickDuration
) {
  const samples = new Float32Array(Math.floor(sampleRate * duration));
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
  pulse: (position: Position) => void,
  complete: () => void
) {
  const output = context.createGain();
  output.gain.value = initial.volume;
  output.connect(context.destination);
  const rate = context.sampleRate;
  let voice: Rhythm['sound'] | undefined;
  let regular: Float32Array, accent: Float32Array, offbeat: Float32Array;
  let offbeatDuration = 0;
  let cross: Float32Array | undefined;

  function createBar(rhythm: Rhythm) {
    const { beats, subdivision, practice, sound, crossBeats } = rhythm;
    if (sound !== voice) {
      regular = click(rate, 440, sound);
      accent = click(rate, 880, sound);
    }
    // Leave room for the next attack even at the shortest swung interval.
    const interval = (120 * (1 - rhythm.offbeat)) / (rhythm.bpm * subdivision);
    const duration =
      rhythm.offbeat === 0.5
        ? clickDuration
        : Math.min(clickDuration, interval * 0.75);
    if (sound !== voice || duration !== offbeatDuration) {
      voice = sound;
      offbeatDuration = duration;
      const samples =
        duration === clickDuration
          ? regular
          : click(rate, 440, sound, duration);
      offbeat = samples.map(sample => sample * 0.5);
    }
    const omit = practice?.omitProbability;
    const buffer = context.createBuffer(
      1,
      Math.round(barDuration(rhythm) * rate),
      rate
    );
    const channel = buffer.getChannelData(0);
    function mix(at: number, samples: Float32Array, gain: number) {
      if (omit && Math.random() < omit) return;
      const frame = Math.round(at * channel.length);
      if (gain === 1 && frame + samples.length <= channel.length) {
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
    if (cachedRhythm !== rhythm || rhythm.practice?.omitProbability) {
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
    bar: 1 - initial.countInBars,
    exercise: initial.countInBars ? initial : undefined,
    gapStart: 1,
    rampStart: 1,
    rhythm: initial.countInBars ? countIn(initial) : initial,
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
        if (
          !Number.isFinite(next.rhythm.durationBars) &&
          !next.rhythm.meters &&
          practice?.playBars &&
          (!practice.everyBars || next.rhythm.bpm === practice.targetBpm)
        ) {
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
    if (bar > rhythm.durationBars) {
      complete();
      return;
    }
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
      const number = bar + Math.floor(index / (beats.length * subdivision));
      pulse({
        bpm,
        beats,
        subdivision,
        timeSignature: rhythm.timeSignature,
        beatUnit: rhythm.beatUnit,
        isGap,
        bar: Math.max(0, number),
        countInRemaining: Math.max(0, 1 - number),
        beat: (Math.floor(index / subdivision) % beats.length) + 1,
        subBeat: (index % subdivision) + 1,
      });
    }
  }

  schedule();
  timer = setTimeout(observe, 0);
  return {
    update(next: Rhythm) {
      // Session length and count-in are captured at start.
      next = { ...next, durationBars: initial.durationBars };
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
        next.timeSignature === prev.timeSignature &&
        next.beatUnit === prev.beatUnit &&
        next.meters?.length === prev.meters?.length &&
        !next.meters?.some(
          (meter, i) =>
            meter.timeSignature !== prev.meters?.[i]?.timeSignature ||
            meter.beatUnit !== prev.meters?.[i]?.beatUnit ||
            meter.beats.some((value, j) => value !== prev.meters?.[i]?.beats[j])
        ) &&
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
      if (bar > rhythm.durationBars) return;
      const exercise = current.exercise ? next : undefined;
      if (exercise) next = countIn(exercise);
      const elapsed = ((now - origin) * rhythm.bpm) / 60;
      // Preserve progress through a training section on live edits.
      const completed = Math.floor(elapsed / rhythm.beats.length);
      const phase = elapsed - completed * rhythm.beats.length;
      const continuingRamp = prev.practice?.stepBpm && next.practice?.stepBpm;
      const sameGap =
        prev.practice?.playBars === next.practice?.playBars &&
        prev.practice?.silentBars === next.practice?.silentBars;
      const sameRamp =
        continuingRamp &&
        prev.practice?.everyBars === next.practice?.everyBars &&
        rhythm.bpm !== prev.practice?.targetBpm;
      const bpm =
        next.bpm === prev.bpm && (sameMode || continuingRamp)
          ? rhythm.bpm
          : next.bpm;
      next = atBar(next, bar + completed);
      const resizing = next.beats.length !== rhythm.beats.length;
      const active = {
        ...next,
        bpm,
        timeSignature: resizing ? rhythm.timeSignature : next.timeSignature,
        beatUnit: resizing ? rhythm.beatUnit : next.beatUnit,
        beats: resizing ? rhythm.beats : next.beats,
        subdivision: resizing ? rhythm.subdivision : next.subdivision,
        offbeat: resizing ? rhythm.offbeat : next.offbeat,
      };
      const replacement: Section = {
        exercise,
        origin: now - (phase * 60) / bpm,
        bar: bar + completed,
        rhythm: active,
        isGap: sameGap && isGap,
        gapStart: sameGap ? current.gapStart : bar + completed,
        rampStart: sameRamp ? current.rampStart : bar + completed,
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
          exercise: nextBar < 1 ? exercise : undefined,
          rhythm: exercise
            ? nextBar < 1
              ? next
              : exercise
            : { ...atBar(next, nextBar), bpm: section.rhythm.bpm },
          isGap: section.isGap,
          gapStart: replacement.gapStart,
          rampStart: replacement.rampStart,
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
