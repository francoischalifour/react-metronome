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

function following(section: Section): Section | undefined {
  const { rhythm, isGap, bar, origin } = section;
  const { practice, bpm } = rhythm;
  if (!practice) return;
  if ('playBars' in practice) {
    const bars =
      (isGap ? practice.silentBars : practice.playBars) -
      (section.elapsedBars ?? 0);
    return {
      origin: origin + bars * barDuration(rhythm),
      bar: bar + bars,
      rhythm,
      isGap: !isGap,
    };
  }
  const { everyBars, stepBpm, targetBpm } = practice;
  if (bpm === targetBpm) return;
  const bars = everyBars - (section.elapsedBars ?? 0);
  const nextBpm =
    bpm < targetBpm
      ? Math.min(targetBpm, bpm + stepBpm)
      : Math.max(targetBpm, bpm - stepBpm);
  return {
    origin: origin + bars * barDuration(rhythm),
    bar: bar + bars,
    rhythm: { ...rhythm, bpm: nextBpm },
    isGap: false,
  };
}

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
  pulse: (position: Position) => void
) {
  const output = context.createGain();
  output.gain.value = initial.volume;
  output.connect(context.destination);
  const rate = context.sampleRate;
  const regular = click(rate, 440);
  const accent = click(rate, 880);
  const offbeat = regular.map(sample => sample * 0.5);

  function createBar(rhythm: Rhythm) {
    const { beats, subdivision } = rhythm;
    const buffer = context.createBuffer(
      1,
      Math.round(barDuration(rhythm) * rate),
      rate
    );
    const channel = buffer.getChannelData(0);
    const count = beats.length * subdivision;
    beats.forEach((beat, i) => {
      if (beat === 'silent') return;
      for (let j = 0; j < subdivision; j++) {
        const sound = j ? offbeat : beat === 'accent' ? accent : regular;
        channel.set(
          sound,
          Math.round(((i * subdivision + j) * channel.length) / count)
        );
      }
    });
    return buffer;
  }

  let cachedRhythm: Rhythm | undefined;
  let buffer: AudioBuffer;
  function start(section: Section, index = 0) {
    if (section.isGap) return;
    const { rhythm, origin } = section;
    if (cachedRhythm !== rhythm) {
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
    const count = rhythm.beats.length * rhythm.subdivision;
    source.start(
      origin + (index * duration) / count,
      Math.round(((index % count) * buffer.length) / count) / rate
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

  function enqueue(next: Section, index = 0) {
    const previous = queue.at(-1) ?? current;
    previous.source?.stop(next.origin);
    queue.push(next);
    start(next, index);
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
      let index = 0;
      if (next.origin < now) {
        const { practice } = next.rhythm;
        if (practice && 'playBars' in practice) {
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
        index = Math.ceil(
          ((now - next.origin) * next.rhythm.bpm * next.rhythm.subdivision) / 60
        );
      }
      enqueue(next, index);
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
    const time =
      context.getOutputTimestamp?.().contextTime ?? context.currentTime;
    if (time < changedAt) {
      timer = setTimeout(observe, 8);
      return;
    }
    schedule();
    advance(time);
    const { origin, rhythm, isGap, bar } = current;
    const { bpm, beats, subdivision } = rhythm;
    const speed = (bpm * subdivision) / 60;
    const position = (time - origin) * speed;
    const index = Math.floor(position);
    timer = setTimeout(
      observe,
      Math.max(4, ((index + 1 - position) * 1000) / speed)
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
      const bpm = next.bpm === prev.bpm && sameMode ? rhythm.bpm : next.bpm;
      const resizing = next.beats.length !== rhythm.beats.length;
      const active = {
        ...next,
        bpm,
        beats: resizing ? rhythm.beats : next.beats,
        subdivision: resizing ? rhythm.subdivision : next.subdivision,
      };
      const replacement: Section = {
        origin: now - (phase * 60) / bpm,
        bar: bar + completed,
        rhythm: active,
        isGap: sameMode && isGap,
        elapsedBars: sameMode ? (current.elapsedBars ?? 0) + completed : 0,
      };
      const period = 60 / rhythm.bpm / rhythm.subdivision;
      const tail = Math.max(
        0,
        clickDuration - ((elapsed * rhythm.subdivision) % 1) * period
      );
      const index = Math.floor(phase * active.subdivision) + 1;
      const when = replacement.origin + (index * 60) / bpm / active.subdivision;
      if (resizing && sameMode && bpm === rhythm.bpm) {
        replacement.source = current.source;
      } else {
        current.source?.stop(Math.min(when, now + tail));
        start(replacement, index);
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
          rhythm: { ...next, bpm: section.rhythm.bpm },
          isGap: section.isGap,
          elapsedBars:
            section === replacement ? (replacement.elapsedBars ?? 0) + 1 : 0,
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
