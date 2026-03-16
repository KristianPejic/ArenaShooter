/**
 * Achievements — badges for milestones. Persisted in localStorage.
 */

import type { PlayerStats } from './stats';

const STORAGE_KEY = 'sa_achievements';

export interface LastRunData {
  kills?: number;
  score?: number;
  wave?: number;
  meleeKills?: number;
  overdriveUsed?: boolean;
  grenadeKills?: number;
  bossKills?: number;
}

export interface Achievement {
  id: string;
  label: string;
  description: string;
  icon: string;
  check: (stats: PlayerStats, lastRun: LastRunData) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first-game',
    label: 'First Blood',
    description: 'Complete your first Hardcore run',
    icon: '🎮',
    check: (s) => s.gamesPlayed >= 1,
  },
  {
    id: 'kill-10',
    label: 'Rookie Slayer',
    description: 'Get 10 total kills',
    icon: '🔫',
    check: (s) => s.totalKills >= 10,
  },
  {
    id: 'kill-100',
    label: 'Centurion',
    description: 'Get 100 total kills',
    icon: '💀',
    check: (s) => s.totalKills >= 100,
  },
  {
    id: 'wave-5',
    label: 'Survivor',
    description: 'Reach wave 5 in one run',
    icon: '🌊',
    check: (s, r) => (s.bestWave >= 5) || (r.wave ?? 0) >= 5,
  },
  {
    id: 'score-1000',
    label: 'High Scorer',
    description: 'Score 1000 in one run',
    icon: '⭐',
    check: (s, r) => (s.bestScore >= 1000) || (r.score ?? 0) >= 1000,
  },
  {
    id: 'kill-100-run',
    label: 'Massacre',
    description: 'Kill 100 enemies in one run',
    icon: '🔥',
    check: (_, r) => (r.kills ?? 0) >= 100,
  },
  {
    id: 'melee-3',
    label: 'Brawler',
    description: 'Get 3 melee kills in one run',
    icon: '⚔️',
    check: (_, r) => (r.meleeKills ?? 0) >= 3,
  },
  {
    id: 'overdrive',
    label: 'Overdrive',
    description: 'Use Overdrive in a run',
    icon: '⚡',
    check: (_, r) => Boolean(r.overdriveUsed),
  },
  {
    id: 'grenade-kill',
    label: 'Boom',
    description: 'Get a kill with a grenade',
    icon: '💣',
    check: (_, r) => (r.grenadeKills ?? 0) >= 1,
  },
  {
    id: 'boss-kill',
    label: 'Boss Slayer',
    description: 'Defeat a boss in Hardcore',
    icon: '👑',
    check: (_, r) => (r.bossKills ?? 0) >= 1,
  },
];

export function loadUnlockedIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUnlockedIds(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch { /* ignore */ }
}

/** Process a completed run. Returns newly unlocked achievement IDs. */
export function processRun(
  stats: PlayerStats,
  lastRun: LastRunData,
): string[] {
  const unlocked = loadUnlockedIds();
  const newlyUnlocked: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (unlocked.includes(a.id)) continue;
    if (a.check(stats, lastRun)) {
      unlocked.push(a.id);
      newlyUnlocked.push(a.id);
    }
  }
  if (newlyUnlocked.length > 0) saveUnlockedIds(unlocked);
  return newlyUnlocked;
}
