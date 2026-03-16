/**
 * Player stats — total kills, games played, best wave, best score.
 * Persisted in localStorage.
 */

const STORAGE_KEY = 'sa_stats';

export interface PlayerStats {
  totalKills: number;
  gamesPlayed: number;
  bestWave: number;
  bestScore: number;
}

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { totalKills: 0, gamesPlayed: 0, bestWave: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      totalKills: Math.max(0, parsed.totalKills ?? 0),
      gamesPlayed: Math.max(0, parsed.gamesPlayed ?? 0),
      bestWave: Math.max(0, parsed.bestWave ?? 0),
      bestScore: Math.max(0, parsed.bestScore ?? 0),
    };
  } catch {
    return { totalKills: 0, gamesPlayed: 0, bestWave: 0, bestScore: 0 };
  }
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch { /* ignore */ }
}

/** Record a completed run. Updates cumulative stats and bests. */
export function recordRun(kills: number, score: number, wave: number): void {
  const s = loadStats();
  s.totalKills += kills;
  s.gamesPlayed += 1;
  s.bestWave = Math.max(s.bestWave, wave);
  s.bestScore = Math.max(s.bestScore, score);
  saveStats(s);
}
