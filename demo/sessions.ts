import { useCallback, useEffect, useState } from 'react';

import { resolveRhythm, type MetronomeOptions } from '../src/rhythm';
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
  alternateBeats?: number;
  crossBeats?: number;
  minutes: number;
}

export type Change = (patch: Partial<Settings>) => void;
export interface Preset {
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

function valid(settings: Settings) {
  try {
    resolveRhythm({ ...settings, volume: settings.volume / 100 });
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

function load(): { settings: Settings; presets: Preset[]; shortcuts: boolean } {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && valid(saved.settings) && Array.isArray(saved.presets)) {
      return {
        settings: saved.settings,
        shortcuts: saved.shortcuts !== false,
        presets: saved.presets.filter(
          (p: Preset) => typeof p?.name === 'string' && valid(p.settings)
        ),
      };
    }
  } catch {
    /* Private browsing or a damaged record. */
  }
  return { settings: initial, presets: [], shortcuts: true };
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
  const setPresets = useCallback(
    (presets: Preset[]) => setSession(current => ({ ...current, presets })),
    []
  );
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
  return { ...session, stored, change, setPresets, recall, setShortcuts };
}
