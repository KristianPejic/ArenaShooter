/**
 * Game settings — volume, mute.
 * Persisted in localStorage.
 */

const STORAGE_KEY = 'sa_settings';

export interface GameSettings {
  masterVolume: number;  // 0–1
  mute: boolean;
}

const DEFAULTS: GameSettings = {
  masterVolume: 0.8,
  mute: false,
};

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      masterVolume: clamp(parsed.masterVolume ?? DEFAULTS.masterVolume, 0, 1),
      mute: Boolean(parsed.mute ?? DEFAULTS.mute),
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch { /* ignore */ }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
