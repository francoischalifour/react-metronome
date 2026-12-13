import { useEffect, useEffectEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import {
  bar,
  beatUnits,
  countIns,
  sessionLengths,
  type Pattern,
  meterSettings,
  bars,
  durations,
  patterns,
  patternSettings,
  polyrhythm,
  ratios,
  steps,
  valid,
  type Settings,
  type useSessions,
} from './sessions';

type Input = Record<string, unknown>;
interface Controls {
  session: ReturnType<typeof useSessions>;
  playback: {
    status: string;
    bpm: number;
    bar: number;
    beat: number;
    subBeat: number;
    isGap: boolean;
    timeSignature: string;
    beatUnit: string;
    beats: Pattern;
    countInRemaining: number;
    subdivision: number;
    error?: string;
  };
  toggle: () => void;
  stop: () => void;
  tap: () => void;
  elapsedRef: RefObject<number>;
}

function object(properties: Input, required: string[] = []) {
  return { type: 'object', properties, required, additionalProperties: false };
}
function integer(minimum: number, maximum: number) {
  return { type: 'integer', minimum, maximum };
}
const rowSchema = {
  type: 'array',
  minItems: 1,
  maxItems: 16,
  items: { enum: ['accent', 'regular', 'silent'] },
};
const fields = {
  countInBars: {
    enum: countIns,
    description: 'Audible bars before each start.',
  },
  durationBars: {
    enum: [null, ...sessionLengths],
    description:
      'Exercise bars after count-in. Use null to loop. Replaces minutes.',
  },
  bpm: integer(30, 300),
  volume: { ...integer(0, 100), description: 'Percentage' },
  pattern: {
    oneOf: [
      rowSchema,
      { type: 'array', minItems: 1, items: rowSchema },
      { enum: patterns.map(p => p.name) },
    ],
    description:
      'One entry per pulse, or one pattern per bar. A preset name loads the whole rhythm.',
  },
  beats: {
    description:
      'Count or an ordered pattern of beats. With a polyrhythm, supply one beat per base pulse.',
    oneOf: [
      integer(1, 12),
      {
        type: 'array',
        minItems: 1,
        maxItems: 12,
        items: { enum: ['accent', 'regular', 'silent'] },
      },
    ],
  },
  subdivision: { enum: [1, 2, 3, 4, 'swing', 'shuffle'] },
  swing: {
    type: 'number',
    minimum: 0.5,
    maximum: 0.75,
    description:
      'First share of each pair. Use 0.5 for straight or 2/3 for shuffle. Requires 2 or 4 clicks per beat.',
  },
  sound: { enum: ['sine', 'wood', 'bell'] },
  polyrhythm: {
    enum: ['off', ...ratios],
    description:
      'High clicks : main beats. Selecting a ratio sets the base pattern.',
  },
  timeSignature: {
    oneOf: [
      { type: 'string' },
      { type: 'array', minItems: 1, items: { type: 'string' } },
    ],
    description:
      'One meter (6/8), a grouping (2+2+3/8), or a complete loop like ["4/4","4/4","3/4","5/4"]. Replaces the base pattern.',
  },
  beatUnit: {
    enum: [null, ...beatUnits],
    description:
      'Pulse counted by BPM across all bars. Use null for automatic.',
  },
  minutes: {
    enum: durations,
    description:
      'Minutes after count-in. Zero shows elapsed time. Replaces durationBars.',
  },
  shortcuts: { type: 'boolean' },
  downbeatLight: {
    type: 'boolean',
    description: 'Pulse the tempo dial on beat one. Respects reduced motion.',
  },
  practice: {
    description:
      'Replace training. Combine both gap fields, all three tempo fields and/or random omissions. Use null for steady.',
    oneOf: [
      { type: 'null' },
      {
        ...object({
          playBars: { enum: bars },
          silentBars: { enum: bars },
          everyBars: { enum: bars },
          stepBpm: { enum: steps },
          targetBpm: integer(30, 300),
          omitProbability: {
            type: 'number',
            minimum: 0.05,
            maximum: 0.95,
            multipleOf: 0.05,
          },
        }),
        minProperties: 1,
        dependentRequired: {
          playBars: ['silentBars'],
          silentBars: ['playBars'],
          everyBars: ['stepBpm', 'targetBpm'],
          stepBpm: ['everyBars', 'targetBpm'],
          targetBpm: ['everyBars', 'stepBpm'],
        },
      },
    ] as const,
  },
};
const named = object(
  { name: { type: 'string', minLength: 1, maxLength: 40 } },
  ['name']
);
const tools = [
  {
    name: 'get_metronome',
    description:
      'Read the current metronome settings, live position, timer, saved exercise names and storage status.',
    inputSchema: object({}),
  },
  {
    name: 'configure_metronome',
    description:
      'Apply settings together without starting playback. Omitted values stay unchanged. Choose a built-in pattern or specify beats and an optional polyrhythm. Polyrhythm and alternating bars are exclusive.',
    inputSchema: { ...object(fields), minProperties: 1 },
  },
  {
    name: 'control_playback',
    description:
      'Start, stop or tap once to measure tempo. Start and stop are idempotent. Check get_metronome after starting for audio errors.',
    inputSchema: object({ action: { enum: ['start', 'stop', 'tap'] } }, [
      'action',
    ]),
  },
  {
    name: 'save_preset',
    description:
      'Save the current settings under a new local name. Never overwrites an exercise.',
    inputSchema: named,
  },
  {
    name: 'load_preset',
    description: 'Recall a saved exercise by name without starting playback.',
    inputSchema: named,
  },
  {
    name: 'delete_preset',
    description:
      'Permanently remove the named local preset only when the user requests deletion.',
    inputSchema: named,
  },
] as const;
type Tool = (typeof tools)[number];

interface ModelContext {
  registerTool(
    tool: Tool & {
      annotations: Record<string, boolean>;
      execute: (input: Input) => Promise<unknown>;
    },
    options: { signal: AbortSignal }
  ): Promise<void>;
}

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isPractice(
  value: unknown
): value is NonNullable<Settings['practice']> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const {
    playBars,
    silentBars,
    stepBpm,
    everyBars,
    targetBpm,
    omitProbability,
  } = value as Input;
  const keys = Object.keys(value);
  return (
    keys.length > 0 &&
    keys.every(key =>
      Object.hasOwn(fields.practice.oneOf[1].properties, key)
    ) &&
    (omitProbability === undefined ||
      (typeof omitProbability === 'number' &&
        omitProbability >= 0.05 &&
        omitProbability <= 0.95 &&
        Number.isInteger(omitProbability * 20))) &&
    ((playBars === undefined && silentBars === undefined) ||
      (typeof playBars === 'number' &&
        bars.includes(playBars) &&
        typeof silentBars === 'number' &&
        bars.includes(silentBars))) &&
    ((stepBpm === undefined &&
      everyBars === undefined &&
      targetBpm === undefined) ||
      (typeof stepBpm === 'number' &&
        steps.includes(stepBpm) &&
        typeof everyBars === 'number' &&
        bars.includes(everyBars) &&
        typeof targetBpm === 'number' &&
        Number.isInteger(targetBpm) &&
        targetBpm >= 30 &&
        targetBpm <= 300))
  );
}

function configure(session: Controls['session'], input: Input) {
  const {
    pattern,
    beats,
    polyrhythm: ratio,
    durationBars,
    timeSignature,
    beatUnit,
    practice,
    shortcuts,
    downbeatLight,
    ...patch
  } = input;
  check(Object.keys(input).length, 'Specify a setting to change.');
  const layered = ratio !== undefined && ratio !== 'off';
  check(
    pattern === undefined || (beats === undefined && !layered),
    'Choose one base rhythm.'
  );
  const next = { ...session.settings };
  if (timeSignature !== undefined || beatUnit !== undefined) {
    check(
      !layered && (pattern === undefined || Array.isArray(pattern)),
      'Choose one base rhythm.'
    );
    const meter =
      timeSignature === undefined ? next.timeSignature : timeSignature;
    check(
      typeof meter === 'string' ||
        (Array.isArray(meter) && meter.every(s => typeof s === 'string')),
      'Expected a time signature or sequence.'
    );
    const unit = beatUnits.find(value => value === beatUnit);
    check(beatUnit == null || unit, 'Unknown beat unit.');
    Object.assign(next, meterSettings(meter, unit));
  }
  if (Array.isArray(pattern)) {
    next.pattern = Array.isArray(pattern[0]) ? pattern : [pattern];
  } else if (pattern !== undefined) {
    const selected = patterns.find(p => p.name === pattern);
    check(selected, 'Unknown pattern.');
    Object.assign(next, patternSettings(selected));
  }
  if (ratio !== undefined) {
    check(
      typeof ratio === 'string' && fields.polyrhythm.enum.includes(ratio),
      'Unknown polyrhythm.'
    );
    Object.assign(next, polyrhythm(ratio));
  }
  if (beats !== undefined) {
    const baseLength = next.pattern[0]!.length;
    let first: Pattern;
    if (typeof beats === 'number') {
      check(
        Number.isInteger(beats) && beats >= 1 && beats <= 12,
        'Expected 1 to 12 beats.'
      );
      first = bar(beats);
    } else {
      check(Array.isArray(beats), 'Expected a beat count or array.');
      first = beats;
    }
    check(
      !layered || first.length === baseLength,
      'Beat count must match the polyrhythm base.'
    );
    if (!layered) next.crossBeats = undefined;
    if (first.length !== baseLength) {
      check(
        timeSignature === undefined && beatUnit === undefined,
        'Beat pattern must match the meter.'
      );
      next.timeSignature = first.length + '/4';
      next.beatUnit = undefined;
      next.pattern = [first];
    } else next.pattern = [first, ...next.pattern.slice(1)];
  }
  if (practice !== undefined) {
    check(
      practice === null || isPractice(practice),
      'Invalid practice settings.'
    );
    next.practice = practice ?? undefined;
  }
  if (
    patch.subdivision !== undefined &&
    patch.subdivision !== 2 &&
    patch.subdivision !== 4
  )
    next.swing = undefined;
  if (
    patch.swing !== undefined &&
    patch.subdivision === undefined &&
    next.subdivision !== 4
  )
    next.subdivision = 2;
  if (durationBars !== undefined) {
    check(
      durationBars === null ||
        (typeof durationBars === 'number' &&
          sessionLengths.includes(durationBars)),
      'Invalid bar limit.'
    );
    check(!durationBars || !patch.minutes, 'Choose bars or minutes.');
    next.durationBars = durationBars ?? undefined;
    if (durationBars) next.minutes = 0;
  } else if (patch.minutes !== undefined) next.durationBars = undefined;
  if (patch.subdivision === 'swing' || patch.subdivision === 'shuffle') {
    patch.swing ??= patch.subdivision === 'swing' ? 0.6 : 2 / 3;
    patch.subdivision = 2;
  }
  Object.assign(next, patch);
  check(
    valid(next) && durations.includes(next.minutes),
    'Invalid settings. Check the tool schema.'
  );
  check(
    shortcuts === undefined || typeof shortcuts === 'boolean',
    'Expected a boolean for shortcuts.'
  );
  check(
    downbeatLight === undefined || typeof downbeatLight === 'boolean',
    'Expected a boolean for downbeatLight.'
  );
  session.recall(next);
  if (downbeatLight !== undefined) session.setDownbeatLight(downbeatLight);
  if (shortcuts !== undefined) session.setShortcuts(shortcuts);
}

function apply(tool: Tool, input: Input, current: Controls) {
  const { session, playback, toggle, stop, tap } = current;
  const keys = Object.keys(input);
  check(
    keys.every(key => Object.hasOwn(tool.inputSchema.properties, key)),
    'Unknown parameter.'
  );
  switch (tool.name) {
    case 'get_metronome':
      return;
    case 'configure_metronome':
      return configure(session, input);
    case 'control_playback':
      if (input.action === 'stop') return stop();
      if (input.action === 'tap') return tap();
      check(input.action === 'start', 'Expected start, stop or tap.');
      if (playback.status !== 'starting' && playback.status !== 'playing')
        toggle();
      return;
    default: {
      check(
        typeof input.name === 'string' &&
          input.name.trim() &&
          input.name.length <= 40,
        'Expected a preset name.'
      );
      const name = input.name.trim();
      const existing = session.presets.find(
        p => p.name.toLowerCase() === name.toLowerCase()
      );
      if (tool.name === 'save_preset') {
        check(!existing, 'Preset already exists.');
        return session.savePreset(name);
      }
      check(existing, 'Preset not found.');
      if (tool.name === 'delete_preset')
        return session.removePreset(existing.name);
      session.recall(existing.settings);
    }
  }
}

export function useWebMCP(controls: Controls) {
  const read = useEffectEvent(() => controls);
  useEffect(() => {
    const context = (document as Document & { modelContext?: ModelContext })
      .modelContext;
    if (!context?.registerTool) return;
    const controller = new AbortController();
    async function register(context: ModelContext, tool: Tool) {
      await context.registerTool(
        {
          ...tool,
          annotations: {
            readOnlyHint: tool.name === 'get_metronome',
            consequentialHint: tool.name === 'delete_preset',
            untrustedContentHint: true,
          },
          async execute(input = {}) {
            controller.signal.throwIfAborted();
            if (tool.name !== 'get_metronome')
              flushSync(() => apply(tool, input, read()));
            const { session, playback, elapsedRef } = read();
            const { settings, shortcuts, presets, stored } = session;
            const { crossBeats, ...base } = settings;
            return {
              settings: {
                ...base,
                beats: base.pattern[0],
                polyrhythm: crossBeats
                  ? crossBeats + ':' + base.pattern[0]!.length
                  : 'off',
              },
              shortcuts,
              downbeatLight: session.downbeatLight,
              presets: presets.map(p => p.name),
              storageAvailable: stored,
              playback,
              elapsedSeconds: elapsedRef.current,
            };
          },
        },
        { signal: controller.signal }
      );
    }
    for (const tool of tools) {
      void register(context, tool).catch(error => {
        if (!controller.signal.aborted)
          console.warn('WebMCP registration failed', error);
      });
    }
    return () => controller.abort();
  }, []);
}
