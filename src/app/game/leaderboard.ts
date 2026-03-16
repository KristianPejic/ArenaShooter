/**
 * Local leaderboard — top scores for Hardcore mode.
 * Persisted in localStorage.
 */

const STORAGE_KEY = 'sa_leaderboard';
const MAX_ENTRIES = 10;

export interface LeaderboardEntry {
  rank: number;
  score: number;
  kills: number;
  wave: number;
  name: string;
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_ENTRIES).map((e: { score?: number; kills?: number; wave?: number; name?: string }, i: number) => ({
      rank: i + 1,
      score: Math.max(0, e.score ?? 0),
      kills: Math.max(0, e.kills ?? 0),
      wave: Math.max(1, e.wave ?? 1),
      name: String(e.name ?? 'Player').slice(0, 12),
    }));
  } catch {
    return [];
  }
}

export function saveLeaderboard(entries: LeaderboardEntry[]): void {
  try {
    const toSave = entries
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_ENTRIES)
      .map((e, i) => ({ ...e, rank: i + 1 }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
  } catch { /* ignore */ }
}

/** Add a run to the leaderboard if it qualifies. Returns new rank (1–10) or 0 if not on board. */
export function addRun(score: number, kills: number, wave: number, name = 'Player'): number {
  const entries = loadLeaderboard();
  const newEntry: LeaderboardEntry = {
    rank: 0,
    score,
    kills,
    wave,
    name: String(name).slice(0, 12),
  };
  const combined = [...entries, newEntry].sort((a, b) => b.score - a.score);
  const top = combined.slice(0, MAX_ENTRIES);
  const idx = top.findIndex(e => e.score === score && e.kills === kills && e.wave === wave);
  if (idx < 0) return 0;
  saveLeaderboard(top.map((e, i) => ({ ...e, rank: i + 1 })));
  return idx + 1;
}
