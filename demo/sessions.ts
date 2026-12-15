import {
  createMetronome,
  type MetronomeOptions,
  type MetronomeSnapshot,
} from '@francoischalifour/metronome';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
export type Pattern = MetronomeSnapshot['pattern'];

export function pulse(beat: Pattern[number]) {
  return typeof beat === 'string' ? beat : beat.clicks[0]!;
}

export function sameBeats(a: Pattern, b: Pattern) {
  return a.length === b.length && a.every((beat, i) => beat === b[i]);
}

function cycle(pattern: Pattern, index: number): Pattern {
  return pattern.map((beat, i) =>
    i !== index
      ? beat
      : beat === 'regular'
        ? 'accent'
        : beat === 'accent'
          ? 'silent'
          : 'regular'
  );
}

export interface Settings {
  bpm: number;
  pattern: readonly Pattern[];
  countInBars?: number;
  durationBars?: number;
  subdivision: MetronomeSnapshot['subdivision'];
  volume: number;
  practice?: MetronomeOptions['practice'];
  sound: Extract<MetronomeOptions['sound'], string>;
  timeSignature: NonNullable<MetronomeOptions['timeSignature']>;
  beatUnit?: MetronomeOptions['beatUnit'];
  swing?: number;
  polyrhythm?: number;
  minutes: number;
}

export function meterSettings(
  timeSignature: Settings['timeSignature'],
  beatUnit?: Settings['beatUnit']
) {
  const values =
    typeof timeSignature === 'string' ? [timeSignature] : timeSignature;
  const pattern = values.map(
    signature =>
      createMetronome({ timeSignature: signature, beatUnit }).getSnapshot()
        .pattern
  );
  return { timeSignature, beatUnit, pattern, polyrhythm: undefined };
}

export const minTempo = 30;
export const maxTempo = 300;

export const beatUnits = [
  'whole',
  'half',
  'dotted-quarter',
  'quarter',
  'eighth',
  'sixteenth',
  'thirty-second',
] as const;
export const sessionLengths = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64];
export const countIns = [0, 1, 2, 4];

export function editBeat(
  pattern: Settings['pattern'],
  row: number,
  beat: number
) {
  return { pattern: pattern.map((p, i) => (i === row ? cycle(p, beat) : p)) };
}

export const patterns = [
  { name: 'Straight four', ...meterSettings('4/4'), subdivision: 1 },
  {
    name: 'Jazz · 2 and 4',
    ...meterSettings('4/4'),
    pattern: [['silent', 'regular', 'silent', 'regular']] as const,
    subdivision: 1,
  },
  {
    name: 'Beat one only',
    ...meterSettings('4/4'),
    pattern: [['accent', 'silent', 'silent', 'silent']] as const,
    subdivision: 1,
  },
  { name: '6/8 · in two', ...meterSettings('6/8'), subdivision: 3 },
  { name: '6/8 · in six', ...meterSettings('6/8', 'eighth'), subdivision: 1 },
  { name: '7/8 · 2 + 2 + 3', ...meterSettings('2+2+3/8'), subdivision: 1 },
  { name: '7/8 · 3 + 2 + 2', ...meterSettings('3+2+2/8'), subdivision: 1 },
] as const;

export const bars = [1, 2, 3, 4, 6, 8, 12, 16];
export const steps = [1, 2, 3, 4, 5, 8, 10, 15, 20];
export const durations = [0, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120];
export const ratios = ['3:2', '4:3', '2:3', '3:4', '5:4'];

export function patternSettings({
  pattern,
  timeSignature,
  beatUnit,
  subdivision,
}: (typeof patterns)[number]) {
  return {
    pattern,
    timeSignature,
    beatUnit,
    subdivision,
    polyrhythm: undefined,
    swing: undefined,
  };
}
/** Settings for a meter picked from the main menu, grouped like the presets. */
const meterPresets: Partial<Record<string, string>> = {
  '6/8': '6/8 · in two',
  '7/8': '7/8 · 2 + 2 + 3',
};
export function meterChoice(value: string): Partial<Settings> {
  const preset = patterns.find(p => p.name === meterPresets[value]);
  if (preset) return patternSettings(preset);
  // Other compound meters count dotted quarters in three, like 6/8 in two.
  if (value === '9/8' || value === '12/8')
    return { ...meterSettings(value), subdivision: 3, swing: undefined };
  return meterSettings(value);
}
export function ratioSettings(value: string): Partial<Settings> {
  if (value === 'off') return { polyrhythm: undefined };
  const [cross, base] = value.split(':');
  return {
    ...meterSettings(base + '/4'),
    subdivision: 1,
    polyrhythm: Number(cross),
    swing: undefined,
  };
}

interface Preset {
  name: string;
  settings: Settings;
}
const key = 'metronome:v1';
const initial: Settings = {
  bpm: 120,
  ...meterSettings('4/4'),
  subdivision: 1,
  volume: 70,
  sound: 'sine',
  minutes: 0,
};

export function barCount(count: number) {
  return count === 1 ? '1 bar' : count + ' bars';
}

/**
 * Describe each running drill in one line, or undefined when no drill is on.
 * Mirrors the engine: gap and tempo cycles count from the bar where their
 * settings last changed, or bar one.
 */
export function useDrillProgress(
  practice: Settings['practice'],
  { status, bar, bpm, isGap, countInRemaining }: MetronomeSnapshot
) {
  const gapKey = practice?.playBars
    ? practice.playBars + '/' + practice.silentBars
    : '';
  // A finished ramp restarts from the change when its target moves.
  const rampKey = practice?.everyBars
    ? practice.everyBars + (bpm === practice.targetBpm ? ' done' : '')
    : '';
  const [origin, setOrigin] = useState({ gapKey, rampKey, gap: 1, ramp: 1 });
  const playing = status === 'playing';
  if (origin.gapKey !== gapKey || origin.rampKey !== rampKey) {
    const at = playing ? Math.max(bar, 1) : 1;
    setOrigin({
      gapKey,
      rampKey,
      gap: origin.gapKey === gapKey ? origin.gap : at,
      ramp: origin.rampKey === rampKey ? origin.ramp : at,
    });
  } else if (!playing && (origin.gap !== 1 || origin.ramp !== 1)) {
    setOrigin({ gapKey, rampKey, gap: 1, ramp: 1 });
  }
  if (!practice) return undefined;
  if (!playing || countInRemaining) return '';
  const parts = [];
  if (practice.playBars) {
    const { playBars, silentBars } = practice;
    const position = (bar - origin.gap) % (playBars + silentBars);
    parts.push(
      isGap
        ? 'Gaps · click back in ' + barCount(playBars + silentBars - position)
        : 'Gaps · silent in ' + barCount(playBars - position)
    );
  }
  if (practice.everyBars) {
    const { everyBars, stepBpm, targetBpm } = practice;
    if (bpm === targetBpm) parts.push(`Tempo ${bpm} · target reached`);
    else {
      const step = Math.min(stepBpm, Math.abs(targetBpm - bpm));
      const remaining = everyBars - ((bar - origin.ramp) % everyBars);
      parts.push(
        `Tempo ${bpm} → ${targetBpm} · ${bpm < targetBpm ? '+' : '−'}${step} in ${barCount(remaining)}`
      );
    }
  }
  if (practice.omitProbability)
    parts.push(
      `Random · ${Math.round(practice.omitProbability * 100)}% skipped`
    );
  return parts.join(' · ');
}

export function metronomeOptions({
  minutes: _minutes,
  volume,
  ...exercise
}: Settings): MetronomeOptions {
  return { ...exercise, volume: volume / 100 };
}

export function valid(settings: Settings) {
  try {
    createMetronome(metronomeOptions(settings));
    return (
      Array.isArray(settings.pattern) &&
      settings.pattern.every(
        row => Array.isArray(row) && row.every(beat => typeof beat === 'string')
      ) &&
      (settings.durationBars === undefined ||
        (sessionLengths.includes(settings.durationBars) &&
          !settings.minutes)) &&
      countIns.includes(settings.countInBars ?? 0) &&
      Number.isInteger(settings.bpm) &&
      settings.bpm >= minTempo &&
      settings.bpm <= maxTempo &&
      Number.isInteger(settings.volume) &&
      typeof settings.sound === 'string' &&
      settings.subdivision !== undefined &&
      Number.isInteger(settings.minutes) &&
      settings.minutes >= 0 &&
      settings.minutes <= 120
    );
  } catch {
    return false;
  }
}

// v1 stored only the first pattern. Reconstruct later bars from their meters.
function restore(
  input: Omit<Settings, 'subdivision'> & {
    subdivision: Settings['subdivision'] | 'swing' | 'shuffle';
    beats?: Pattern;
    alternateBeats?: number | readonly number[];
    crossBeats?: number;
  }
): Settings | undefined {
  try {
    const { beats, alternateBeats, crossBeats, subdivision, ...rest } = input;
    const settings: Settings = {
      ...rest,
      polyrhythm: rest.polyrhythm ?? crossBeats,
      subdivision: typeof subdivision === 'number' ? subdivision : 2,
    };
    if (subdivision === 'swing' || subdivision === 'shuffle')
      settings.swing ??= subdivision === 'swing' ? 0.6 : 2 / 3;
    else if (typeof subdivision !== 'number') return undefined;
    if (beats && !settings.pattern) {
      const first = beats.length + '/4';
      if (!settings.timeSignature) {
        const others =
          typeof alternateBeats === 'number'
            ? [alternateBeats]
            : alternateBeats;
        const legacy = patterns.find(
          p =>
            !p.beatUnit &&
            p.subdivision === settings.subdivision &&
            sameBeats(p.pattern[0]!, beats)
        );
        settings.timeSignature = others
          ? [first, ...others.map(n => n + '/4')]
          : (legacy?.timeSignature ?? first);
      }
      const { pattern } = meterSettings(
        settings.timeSignature,
        settings.beatUnit
      );
      pattern[0] = beats;
      settings.pattern = pattern;
    }
    if (settings.timeSignature && valid(settings)) return settings;
  } catch {
    // Ignore damaged records independently.
  }
  return undefined;
}

function load(): {
  settings: Settings;
  presets: Preset[];
  shortcuts: boolean;
  downbeatLight: boolean;
} {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && Array.isArray(saved.presets)) {
      return {
        settings: restore(saved.settings) ?? initial,
        shortcuts: saved.shortcuts !== false,
        downbeatLight: saved.downbeatLight !== false,
        presets: saved.presets.flatMap((p: Preset) => {
          const settings = restore(p?.settings);
          return settings && typeof p?.name === 'string'
            ? [{ name: p.name, settings }]
            : [];
        }),
      };
    }
  } catch {
    /* Private browsing or a damaged record. */
  }
  return {
    settings: initial,
    presets: [],
    shortcuts: true,
    downbeatLight: true,
  };
}

export function useSessions() {
  const [session, setSession] = useState(load);
  const [stored, setStored] = useState(true);
  const persisted = useRef(session);
  const change = useCallback((patch: Partial<Settings>) => {
    setSession(current => {
      const keys = Object.keys(patch) as (keyof Settings)[];
      if (keys.every(key => current.settings[key] === patch[key]))
        return current;
      return { ...current, settings: { ...current.settings, ...patch } };
    });
  }, []);
  const setShortcuts = useCallback(
    (shortcuts: boolean) => setSession(current => ({ ...current, shortcuts })),
    []
  );
  const setDownbeatLight = useCallback(
    (downbeatLight: boolean) =>
      setSession(current => ({ ...current, downbeatLight })),
    []
  );
  const savePreset = useCallback((name: string) => {
    setSession(current => ({
      ...current,
      presets: [...current.presets, { name, settings: current.settings }],
    }));
  }, []);
  const removePreset = useCallback((name: string) => {
    setSession(current => ({
      ...current,
      presets: current.presets.filter(item => item.name !== name),
    }));
  }, []);
  const recall = useCallback(
    (settings: Settings) => setSession(current => ({ ...current, settings })),
    []
  );
  useLayoutEffect(() => {
    // An idle tab must never overwrite a newer exercise on pagehide.
    if (session === persisted.current) return;
    function save() {
      clearTimeout(timer);
      try {
        localStorage.setItem(key, JSON.stringify(session));
        persisted.current = session;
        window.removeEventListener('pagehide', save);
        setStored(true);
      } catch {
        setStored(false);
      }
    }
    const timer = setTimeout(save, 150);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', save);
    };
  }, [session]);
  return {
    ...session,
    stored,
    change,
    savePreset,
    removePreset,
    recall,
    setShortcuts,
    setDownbeatLight,
  };
}
