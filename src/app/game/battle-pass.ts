/**
 * Battle Pass — quests, points, tiers, rewards.
 * Persisted in localStorage.
 */

const STORAGE_KEY = 'sa_battlepass';

export interface BattlePassState {
  points: number;
  tier: number;           // 0–9, current tier (0 = none)
  unlockedRewards: string[];  // reward ids
}

export interface BattlePassTier {
  tier: number;
  pointsRequired: number;
  rewardId: string;
  rewardLabel: string;
  rewardIcon: string;   // emoji or symbol
}

export const BATTLE_PASS_TIERS: BattlePassTier[] = [
  { tier: 1,  pointsRequired: 100,  rewardId: 'skin-gold',    rewardLabel: 'Gun Skin: Gold',    rewardIcon: '🔫' },
  { tier: 2,  pointsRequired: 200,  rewardId: 'skin-blood',   rewardLabel: 'Gun Skin: Blood',   rewardIcon: '🔫' },
  { tier: 3,  pointsRequired: 300,  rewardId: 'skin-ice',     rewardLabel: 'Gun Skin: Ice',     rewardIcon: '🔫' },
  { tier: 4,  pointsRequired: 400,  rewardId: 'skin-toxic',   rewardLabel: 'Gun Skin: Toxic',   rewardIcon: '🔫' },
  { tier: 5,  pointsRequired: 500,  rewardId: 'skin-neon',    rewardLabel: 'Gun Skin: Neon',    rewardIcon: '🔫' },
  { tier: 6,  pointsRequired: 600,  rewardId: 'skin-steel',   rewardLabel: 'Gun Skin: Steel',   rewardIcon: '🔫' },
  { tier: 7,  pointsRequired: 700,  rewardId: 'skin-molten',  rewardLabel: 'Gun Skin: Molten',  rewardIcon: '🔫' },
  { tier: 8,  pointsRequired: 800,  rewardId: 'acc-bandana',  rewardLabel: 'Accessory: Bandana', rewardIcon: '🎀' },
  { tier: 9,  pointsRequired: 900,  rewardId: 'acc-badge',    rewardLabel: 'Accessory: Badge',   rewardIcon: '🏅' },
  { tier: 10, pointsRequired: 1000, rewardId: 'skin-legend', rewardLabel: 'Legendary Skin',    rewardIcon: '⭐' },
];

export interface HardcoreRunData {
  kills: number;
  wave: number;
  meleeKills: number;
  overdriveUsed: boolean;
}

export interface BattlePassQuest {
  id: string;
  label: string;
  check: (data: HardcoreRunData) => boolean;
  points: number;
}

export const HARDCORE_QUESTS: BattlePassQuest[] = [
  {
    id: 'kill100',
    label: 'Kill 100 enemies in one Hardcore run',
    check: d => d.kills >= 100,
    points: 100,
  },
  {
    id: 'wave5',
    label: 'Reach wave 5 in one run',
    check: d => d.wave >= 5,
    points: 50,
  },
  {
    id: 'melee3',
    label: 'Get 3 kills with melee in one run',
    check: d => d.meleeKills >= 3,
    points: 50,
  },
  {
    id: 'overdrive',
    label: 'Use Overdrive once in a run',
    check: d => d.overdriveUsed,
    points: 50,
  },
];

export function loadBattlePass(): BattlePassState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { points: 0, tier: 0, unlockedRewards: [] };
    const parsed = JSON.parse(raw) as BattlePassState;
    return {
      points: Math.max(0, parsed.points ?? 0),
      tier: Math.max(0, Math.min(10, parsed.tier ?? 0)),
      unlockedRewards: Array.isArray(parsed.unlockedRewards) ? parsed.unlockedRewards : [],
    };
  } catch {
    return { points: 0, tier: 0, unlockedRewards: [] };
  }
}

export function saveBattlePass(state: BattlePassState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
}

/** Process a completed Hardcore run. Returns total points earned this run. */
export function processHardcoreRun(data: HardcoreRunData): number {
  const state = loadBattlePass();
  let earned = 0;
  for (const q of HARDCORE_QUESTS) {
    if (q.check(data)) {
      state.points += q.points;
      earned += q.points;
    }
  }
  if (earned === 0) return 0;
  // Unlock any new tiers
  let newTier = state.tier;
  for (const t of BATTLE_PASS_TIERS) {
    if (state.points >= t.pointsRequired && !state.unlockedRewards.includes(t.rewardId)) {
      state.unlockedRewards.push(t.rewardId);
      newTier = Math.max(newTier, t.tier);
    }
  }
  state.tier = newTier;
  saveBattlePass(state);
  return earned;
}

/** Get current tier based on points (recompute from points). */
export function getTierFromPoints(points: number): number {
  let tier = 0;
  for (const t of BATTLE_PASS_TIERS) {
    if (points >= t.pointsRequired) tier = t.tier;
  }
  return tier;
}

/** Map reward IDs to weapon tint indices (for WEAPON_TINTS in StartScene). */
export const REWARD_TO_TINT_INDEX: Record<string, number> = {
  'skin-gold': 1, 'skin-blood': 2, 'skin-ice': 3, 'skin-toxic': 4,
  'skin-neon': 5, 'skin-steel': 6, 'skin-molten': 7, 'skin-legend': 7, // placeholder: uses molten
};
