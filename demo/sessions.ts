import {
  createMetronome,
  type MetronomeOptions,
} from '@francoischalifour/metronome';
import { useCallback, useEffect, useState } from 'react';
export type Pattern = Exclude<MetronomeOptions['beats'], number | undefined>;

export function bar(length: number): Pattern {
  return Array.from({ length }, (_, i) => (i === 0 ? 'accent' : 'regular'));
}

export function cycle(pattern: Pattern, index: number): Pattern {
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
  beats: Pattern;
  subdivision: NonNullable<MetronomeOptions['subdivision']>;
  volume: number;
  practice?: MetronomeOptions['practice'];
  sound: NonNullable<MetronomeOptions['sound']>;
  alternateBeats?: MetronomeOptions['alternateBeats'];
  swing?: number;
  crossBeats?: number;
  minutes: number;
}

export const patterns: {
  name: string;
  beats: Pattern;
  subdivision: number;
  unit?: 'eighth' | 'dotted quarter';
}[] = [
  { name: 'Straight four', beats: bar(4), subdivision: 1 },
  {
    name: 'Jazz · 2 and 4',
    beats: ['silent', 'regular', 'silent', 'regular'],
    subdivision: 1,
  },
  {
    name: 'Beat one only',
    beats: ['accent', 'silent', 'silent', 'silent'],
    subdivision: 1,
  },
  {
    unit: 'dotted quarter',
    name: '6/8 · in two',
    beats: bar(2),
    subdivision: 3,
  },
  {
    unit: 'eighth',
    name: '7/8 · 2 + 2 + 3',
    beats: [
      'accent',
      'regular',
      'accent',
      'regular',
      'accent',
      'regular',
      'regular',
    ],
    subdivision: 1,
  },
  {
    unit: 'eighth',
    name: '7/8 · 3 + 2 + 2',
    beats: [
      'accent',
      'regular',
      'regular',
      'accent',
      'regular',
      'accent',
      'regular',
    ],
    subdivision: 1,
  },
];

export const bars = [1, 2, 3, 4, 6, 8, 12, 16];
export const steps = [1, 2, 3, 4, 5, 8, 10, 15, 20];
export const durations = [0, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120];
export const ratios = ['3:2', '4:3', '2:3', '3:4', '5:4'];

export function patternSettings({
  beats,
  subdivision,
}: (typeof patterns)[number]) {
  return {
    beats,
    subdivision,
    crossBeats: undefined,
    alternateBeats: undefined,
    swing: undefined,
  };
}
export function polyrhythm(value: string): Partial<Settings> {
  if (value === 'off') return { crossBeats: undefined };
  const [cross, base] = value.split(':');
  return {
    beats: bar(Number(base)),
    subdivision: 1,
    crossBeats: Number(cross),
    alternateBeats: undefined,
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
  beats: ['accent', 'regular', 'regular', 'regular'],
  subdivision: 1,
  volume: 70,
  sound: 'sine',
  minutes: 0,
};

export function valid(settings: Settings) {
  try {
    createMetronome({ ...settings, volume: settings.volume / 100 });
    return (
      Array.isArray(settings.beats) &&
      settings.beats.length <= 12 &&
      Number.isInteger(settings.bpm) &&
      settings.bpm >= 30 &&
      settings.bpm <= 300 &&
      Number.isInteger(settings.volume) &&
      settings.sound !== undefined &&
      settings.subdivision !== undefined &&
      Number.isInteger(settings.minutes) &&
      settings.minutes >= 0 &&
      settings.minutes <= 120
    );
  } catch {
    return false;
  }
}

function load(): {
  settings: Settings;
  presets: Preset[];
  shortcuts: boolean;
  downbeatLight: boolean;
} {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && valid(saved.settings) && Array.isArray(saved.presets)) {
      return {
        settings: saved.settings,
        shortcuts: saved.shortcuts !== false,
        downbeatLight: saved.downbeatLight !== false,
        presets: saved.presets.filter(
          (p: Preset) => typeof p?.name === 'string' && valid(p.settings)
        ),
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
  const change = useCallback((patch: Partial<Settings>) => {
    setSession(current => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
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
  useEffect(() => {
    // Coalesce dial drags, and flush even if the app immediately closes.
    function save() {
      try {
        localStorage.setItem(key, JSON.stringify(session));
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
