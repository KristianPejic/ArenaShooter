import Phaser from 'phaser';
import {
  loadBattlePass,
  processHardcoreRun,
  BATTLE_PASS_TIERS,
  HARDCORE_QUESTS,
  REWARD_TO_TINT_INDEX,
} from './battle-pass';
import { loadLeaderboard, addRun } from './leaderboard';
import { loadSettings, saveSettings } from './settings';
import { loadStats, recordRun } from './stats';
import {
  processRun as processAchievements,
  loadUnlockedIds,
  ACHIEVEMENTS,
} from './achievements';

// ─── Customization palettes ────────────────────────────────────────────────

const BODY_COLORS = [
  { hex: 0x88aaff, name: 'BLUE'    },
  { hex: 0xff8855, name: 'ORANGE'  },
  { hex: 0x55dd88, name: 'GREEN'   },
  { hex: 0xff55aa, name: 'PINK'    },
  { hex: 0xffee44, name: 'YELLOW'  },
  { hex: 0xaa55ff, name: 'PURPLE'  },
  { hex: 0xffffff, name: 'WHITE'   },
  { hex: 0x44ccff, name: 'CYAN'    },
];

const EYE_COLORS = [
  { hex: 0xff2200, name: 'RED'     },
  { hex: 0x00ffaa, name: 'MINT'    },
  { hex: 0xffcc00, name: 'GOLD'    },
  { hex: 0xff00ff, name: 'MAGENTA' },
  { hex: 0x00ccff, name: 'ICE'     },
  { hex: 0xffffff, name: 'WHITE'   },
];

const WEAPON_TINTS = [
  { hex: 0xffffff, name: 'DEFAULT' },
  { hex: 0xffcc00, name: 'GOLD'    },
  { hex: 0xff3333, name: 'BLOOD'   },
  { hex: 0x33aaff, name: 'ICE'     },
  { hex: 0x33ff88, name: 'TOXIC'   },
  { hex: 0xff55cc, name: 'NEON'    },
  { hex: 0x888888, name: 'STEEL'   },
  { hex: 0xff6600, name: 'MOLTEN'  },
];

const WEAPON_KEYS   = ['pistol', 'smg', 'ak', 'sniper', 'shotgun'] as const;
type WKey           = (typeof WEAPON_KEYS)[number];
const WEAPON_LABELS: Record<WKey, string> = {
  pistol: 'PISTOL', smg: 'SMG', ak: 'AK-47', sniper: 'SNIPER', shotgun: 'SHOTGUN',
};

// Character preview geometry — all local to the custContainer (600, 300)
const PREVIEW_SCALE    = 0.82;
const PREVIEW_ORIGIN_Y = 0.699;
// Eye glow is offset above the sprite's ANCHOR point.
// Anchor is at 69.9% from sprite top.  Eyes are ~18% from sprite top.
// Delta = (0.699 - 0.18) * 256 * PREVIEW_SCALE ≈ 109px ABOVE anchor
const EYE_ABOVE_ANCHOR = 109;

// ─── Mode definitions ──────────────────────────────────────────────────────

interface ModeCard {
  id: string; name: string; tag: string;
  desc: string[]; accent: number; available: boolean;
}

const MODES: ModeCard[] = [
  {
    id: 'hardcore', name: 'HARDCORE', tag: 'PLAY NOW',
    desc: ['Survive endless waves', 'of enemies. How far', 'can you get?'],
    accent: 0xe94560, available: true,
  },
  {
    id: 'ranked', name: 'RANKED', tag: 'LOBBY',
    desc: ['1v1 competitive duels.', 'Climb the global', 'leaderboard.'],
    accent: 0xffd700, available: true,
  },
  {
    id: 'tdm', name: 'TEAM DEATHMATCH', tag: 'COMING SOON',
    desc: ['5v5 team battles.', 'Coordinate to', 'dominate.'],
    accent: 0x00aaff, available: false,
  },
  {
    id: 'br', name: 'BATTLE ROYALE', tag: 'COMING SOON',
    desc: ['Last one standing', 'wins. Drop in,', 'survive everything.'],
    accent: 0x00e676, available: false,
  },
];

// ─── Scene ─────────────────────────────────────────────────────────────────

export class StartScene extends Phaser.Scene {

  // ── Customization state ──────────────────────────────────────────────────
  private bodyIdx    = 0;
  private eyeIdx     = 0;
  private wepTintIdx = 0;
  private startWep: WKey = 'pistol';

  // Overlay (null when closed)
  private custContainer: Phaser.GameObjects.Container | null = null;
  private bpContainer: Phaser.GameObjects.Container | null = null;
  private lbContainer: Phaser.GameObjects.Container | null = null;
  private setContainer: Phaser.GameObjects.Container | null = null;
  private statsContainer: Phaser.GameObjects.Container | null = null;
  private achContainer: Phaser.GameObjects.Container | null = null;
  private tutorialContainer: Phaser.GameObjects.Container | null = null;
  private sidebarContainer: Phaser.GameObjects.Container | null = null;
  private sidebarDim: Phaser.GameObjects.Rectangle | null = null;
  private overlayDim: Phaser.GameObjects.Rectangle | null = null;
  private sidebarArrowTween: Phaser.Tweens.Tween | null = null;
  private sidebarBoundsCheck: (() => void) | null = null;
  private sidebarClosing = false;

  // Live preview refs (inside overlay)
  private previewSprite!: Phaser.GameObjects.Sprite;
  private previewEyeDot!: Phaser.GameObjects.Arc;

  // Data passed from GameScene (last run stats)
  private lastRunData: {
    kills?: number; score?: number; wave?: number; mode?: string;
    meleeKills?: number; overdriveUsed?: boolean; grenadeKills?: number; bossKills?: number;
  } = {};

  constructor() { super({ key: 'StartScene' }); }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  init(data: any): void {
    const d = data ?? {};
    this.lastRunData = {
      kills: d.lastRunKills,
      score: d.lastRunScore,
      wave: d.lastRunWave,
      meleeKills: d.lastRunMeleeKills,
      overdriveUsed: d.lastRunOverdriveUsed,
      grenadeKills: d.lastRunGrenadeKills,
      bossKills: d.lastRunBossKills,
      mode: d.mode,
    };
  }

  // ── Preload ─────────────────────────────────────────────────────────────

  preload(): void {
    // Sound effects — preload early so they're cached when GameScene runs
    const S = 'assets/sounds/';
    this.load.audio('sfx-gun-pistol',   [S + '803497__mahecic__pocket-pistol-gunshot-2-outside-of-room.wav']);
    this.load.audio('sfx-gun-smg',       [S + '249779__tehlordoswag420__smgshoot2.wav']);
    this.load.audio('sfx-gun-ak',       [S + '204949__tehlordoswag420__m4-carbine-improved.wav']);
    this.load.audio('sfx-gun-sniper',   [S + '370304__morganpurkis__single-gunshot-2.wav']);
    this.load.audio('sfx-gun-shotgun',  [S + '687399__ongiaunbg__shotgun-gunshot.mp3']);
    this.load.audio('sfx-reload',        [S + '88289__s_dij__whisk_reload_03.wav']);
    this.load.audio('sfx-melee-hit',     [S + '264062__paul368__melee-weapon-hit-with-male-moan-body-fall.wav']);
    this.load.audio('sfx-explosion',     [S + '234305__paulnorthyorks__gunshot.wav']);
    // Boss shockwave (same asset as explosion by default — replace file to customize)
    this.load.audio('sfx-boss-shockwave', [S + '234305__paulnorthyorks__gunshot.wav']);
    this.load.audio('sfx-enemy-death',   [S + '506584__mrthenoronha__kill-enemy-5-8-bit.wav']);
    this.load.audio('sfx-player-damage', [S + '731505__soundbitersfx__npcplayer-damage-grunts-male.wav']);
    this.load.audio('sfx-pickup',        [S + '470428__erokia__menu-ui-click-15.wav']);
    this.load.audio('sfx-ui-click',     [S + '470428__erokia__menu-ui-click-15.wav']);

    // Character idle frames — same texture keys as GameScene → shared cache
    for (let i = 0; i < 6; i++) {
      this.load.image(`char-idle-${i}`, `assets/chars/player/idle/idle_${i}.png`);
    }
    // Regular & alt gun sprites
    this.load.image('gun-pistol',      'assets/weapons/PNG/pistol.png');
    this.load.image('gun-smg',         'assets/weapons/PNG/smg.png');
    this.load.image('gun-ak',          'assets/weapons/PNG/assaultrifle.png');
    this.load.image('gun-sniper',      'assets/weapons/PNG/sniper.png');
    this.load.image('gun-shotgun',     'assets/weapons/PNG/shotgun.png');
    this.load.image('gun-pistol-alt',  'assets/weapons/PNG/pistol2.png');
    this.load.image('gun-smg-alt',     'assets/weapons/PNG/smg2.png');
    this.load.image('gun-ak-alt',      'assets/weapons/PNG/assaultrifle2.png');
    this.load.image('gun-sniper-alt',  'assets/weapons/PNG/sniper2.png');
    this.load.image('gun-shotgun-alt', 'assets/weapons/PNG/shotgun2.png');
  }

  // ── Create ──────────────────────────────────────────────────────────────

  create(): void {
    const W = 1200, H = 600;
    this.loadPreferences();
    // Process battle pass, leaderboard, and stats if returning from a Hardcore run
    if (this.lastRunData.mode === 'hardcore' && typeof this.lastRunData.kills === 'number') {
      const earned = processHardcoreRun({
        kills: this.lastRunData.kills,
        wave: this.lastRunData.wave ?? 1,
        meleeKills: this.lastRunData.meleeKills ?? 0,
        overdriveUsed: Boolean(this.lastRunData.overdriveUsed),
      });
      if (earned > 0) this.registry.set('bpPointsEarned', earned);
    }
    if (this.lastRunData.mode === 'hardcore' && typeof this.lastRunData.score === 'number') {
      const name = (() => { try { return localStorage.getItem('sa_username') ?? 'Player'; } catch { return 'Player'; } })();
      const rank = addRun(
        this.lastRunData.score,
        this.lastRunData.kills ?? 0,
        this.lastRunData.wave ?? 1,
        name,
      );
      if (rank > 0) this.registry.set('leaderboardRank', rank);
      recordRun(
        this.lastRunData.kills ?? 0,
        this.lastRunData.score,
        this.lastRunData.wave ?? 1,
      );
      const stats = loadStats();
      const newlyUnlocked = processAchievements(stats, {
        kills: this.lastRunData.kills,
        score: this.lastRunData.score,
        wave: this.lastRunData.wave,
        meleeKills: this.lastRunData.meleeKills,
        overdriveUsed: this.lastRunData.overdriveUsed,
        grenadeKills: this.lastRunData.grenadeKills,
        bossKills: this.lastRunData.bossKills,
      });
      if (newlyUnlocked.length > 0) this.registry.set('achievementsUnlocked', newlyUnlocked);
    }
    this.lastRunData = {};
    this.buildBackground(W, H);
    this.buildHeader(W);
    this.buildModeCards(W, H);
    this.buildWelcomeBadge(W);
    this.buildSidebarTrigger(W, H);
    this.buildFooter(W, H);
    if (!this.tutorialSeen()) this.showTutorialOverlay();
  }

  shutdown(): void {
    this.stopSidebarBoundsCheck();
    this.ensureSidebarDimCleaned();
    this.destroyOverlayDim();
  }

  // ── Preferences ─────────────────────────────────────────────────────────

  private loadPreferences(): void {
    try {
      const bi = parseInt(localStorage.getItem('sa_body')    ?? '0') || 0;
      const ei = parseInt(localStorage.getItem('sa_eye')     ?? '0') || 0;
      const wi = parseInt(localStorage.getItem('sa_weptint') ?? '0') || 0;
      this.bodyIdx    = Phaser.Math.Clamp(bi, 0, BODY_COLORS.length   - 1);
      this.eyeIdx     = Phaser.Math.Clamp(ei, 0, EYE_COLORS.length    - 1);
      this.wepTintIdx = Phaser.Math.Clamp(wi, 0, WEAPON_TINTS.length  - 1);
      const sw = localStorage.getItem('sa_wep') as WKey | null;
      this.startWep = (sw && (WEAPON_KEYS as readonly string[]).includes(sw)) ? sw as WKey : 'pistol';
    } catch (_) { /* storage unavailable */ }
  }

  savePreferences(): void {
    try {
      localStorage.setItem('sa_body',    this.bodyIdx.toString());
      localStorage.setItem('sa_eye',     this.eyeIdx.toString());
      localStorage.setItem('sa_weptint', this.wepTintIdx.toString());
      localStorage.setItem('sa_wep',     this.startWep);
    } catch (_) { /* ignore */ }
  }

  // ── Background ─────────────────────────────────────────────────────────

  private buildBackground(W: number, H: number): void {
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0a18);

    for (let i = 0; i < 140; i++) {
      const s = this.add.circle(
        Phaser.Math.Between(0, W), Phaser.Math.Between(0, H * 0.65),
        Phaser.Math.FloatBetween(0.4, 2.2), 0xffffff, Phaser.Math.FloatBetween(0.15, 0.85),
      );
      this.tweens.add({
        targets: s, alpha: { from: s.alpha, to: 0.05 },
        yoyo: true, repeat: -1,
        duration: Phaser.Math.Between(1200, 4500),
        delay:    Phaser.Math.Between(0, 2500),
      });
    }

    const cols = [
      [0, 160], [70, 200], [130, 140], [200, 220], [270, 170], [330, 240],
      [400, 130], [460, 195], [520, 160], [580, 230], [650, 145], [720, 210],
      [780, 175], [840, 250], [910, 135], [970, 200], [1040, 180], [1110, 215], [1160, 155],
    ];
    cols.forEach(([bx, bh]) => {
      const bw = Phaser.Math.Between(48, 82);
      this.add.rectangle(bx, H - bh / 2, bw, bh, 0x0d0d22);
      for (let wy = 18; wy < bh - 12; wy += 22) {
        for (let wx = 8; wx < bw - 8; wx += 14) {
          this.add.rectangle(bx - bw / 2 + wx, H - bh + wy, 6, 8,
            Math.random() > 0.42 ? 0xffcc44 : 0x08152e);
        }
      }
    });

    this.add.rectangle(W / 2, H - 10, W, 20, 0x111130);
    this.add.rectangle(W / 2, H - 19, W, 2, 0xe94560, 0.6);

    for (let i = 0; i < 3; i++) {
      const bx   = [200, 600, 1000][i];
      const beam = this.add.rectangle(bx, H / 2, 3, H, 0xe94560, 0.04);
      this.tweens.add({ targets: beam, alpha: 0.12, yoyo: true, repeat: -1, duration: 2000 + i * 700 });
    }
  }

  // ── Header ─────────────────────────────────────────────────────────────

  private buildHeader(W: number): void {
    this.add.text(W / 2, 46, 'SHOOTER', {
      fontSize: '72px', color: '#e94560', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 8,
    }).setOrigin(0.5);

    this.add.text(W / 2, 105, 'A R E N A', {
      fontSize: '28px', color: '#533483', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
      letterSpacing: 16,
    }).setOrigin(0.5);

    // Full-width rectangle, scaled from 0 so it grows symmetrically from centre
    const div = this.add.rectangle(W / 2, 135, 480, 2, 0xe94560, 0.6).setScale(0.001, 1);
    this.tweens.add({ targets: div, scaleX: 1, duration: 800, ease: 'Power2' });

    this.add.text(W / 2, 158, 'SELECT GAME MODE', {
      fontSize: '13px', color: '#444466', fontStyle: 'bold', letterSpacing: 4,
    }).setOrigin(0.5);
  }

  // ── Mode cards ─────────────────────────────────────────────────────────

  private buildModeCards(W: number, H: number): void {
    const cardW  = 248;
    const cardH  = 295;
    const gap    = 22;
    const totalW = MODES.length * cardW + (MODES.length - 1) * gap;
    const startX = (W - totalW) / 2;
    const cardY  = 178 + cardH / 2;

    MODES.forEach((mode, i) => {
      const cx = startX + i * (cardW + gap) + cardW / 2;
      this.buildCard(cx, cardY, cardW, cardH, mode);
    });
  }

  private buildCard(cx: number, cy: number, cw: number, ch: number, mode: ModeCard): void {
    const halfW   = cw / 2, halfH = ch / 2;
    const bgAlpha = mode.available ? 0.92 : 0.55;
    const bgColor = mode.available ? 0x12122a : 0x0c0c1e;
    const gfx     = this.add.graphics();

    if (mode.available) {
      gfx.fillStyle(mode.accent, 0.08);
      gfx.fillRoundedRect(cx - halfW - 6, cy - halfH - 6, cw + 12, ch + 12, 12);
    }
    gfx.fillStyle(bgColor, bgAlpha);
    gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
    gfx.lineStyle(mode.available ? 2 : 1, mode.accent, mode.available ? 0.9 : 0.25);
    gfx.strokeRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
    gfx.fillStyle(mode.accent, mode.available ? 1 : 0.3);
    gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, 4, { tl: 8, tr: 8, bl: 0, br: 0 });

    this.drawModeIcon(cx, cy - halfH + 52, mode);

    this.add.text(cx, cy - halfH + 108, mode.name, {
      fontSize: mode.name.length > 10 ? '16px' : '20px',
      color: mode.available ? '#ffffff' : '#44445a', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5);

    mode.desc.forEach((line, li) => {
      this.add.text(cx, cy - halfH + 138 + li * 20, line, {
        fontSize: '12px', color: mode.available ? '#9999bb' : '#333348',
      }).setOrigin(0.5);
    });

    const badgeY = cy + halfH - 36;
    if (mode.available) {
      this.buildPlayBadge(cx, badgeY, mode.accent, mode.id);
    } else {
      this.buildLockedBadge(cx, badgeY);
    }

    if (mode.available) {
      const hit = this.add.rectangle(cx, cy, cw, ch, 0, 0).setInteractive({ cursor: 'pointer' });
      hit.on('pointerover', () => {
        gfx.clear();
        gfx.fillStyle(mode.accent, 0.16);
        gfx.fillRoundedRect(cx - halfW - 8, cy - halfH - 8, cw + 16, ch + 16, 14);
        gfx.fillStyle(0x1a1a38, 0.95);
        gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
        gfx.lineStyle(2, mode.accent, 1);
        gfx.strokeRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
        gfx.fillStyle(mode.accent, 1);
        gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, 4, { tl: 8, tr: 8, bl: 0, br: 0 });
      });
      hit.on('pointerout', () => {
        gfx.clear();
        gfx.fillStyle(mode.accent, 0.08);
        gfx.fillRoundedRect(cx - halfW - 6, cy - halfH - 6, cw + 12, ch + 12, 12);
        gfx.fillStyle(bgColor, bgAlpha);
        gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
        gfx.lineStyle(2, mode.accent, 0.9);
        gfx.strokeRoundedRect(cx - halfW, cy - halfH, cw, ch, 8);
        gfx.fillStyle(mode.accent, 1);
        gfx.fillRoundedRect(cx - halfW, cy - halfH, cw, 4, { tl: 8, tr: 8, bl: 0, br: 0 });
      });
      hit.on('pointerdown', () => { this.sound.play('sfx-ui-click', { volume: 0.5 }); this.launchMode(mode.id); });
    }
  }

  private buildPlayBadge(cx: number, y: number, accent: number, _id: string): void {
    const glow = this.add.graphics();
    glow.fillStyle(accent, 0.35);
    glow.fillRoundedRect(cx - 72, y - 22, 144, 44, 10);
    this.tweens.add({ targets: glow, alpha: 0.15, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });
    const gfx   = this.add.graphics();
    gfx.fillStyle(accent, 1);
    gfx.fillRoundedRect(cx - 64, y - 16, 128, 32, 6);
    const label = this.add.text(cx, y, 'PLAY', {
      fontSize: '16px', color: '#000000', fontStyle: 'bold', letterSpacing: 4,
    }).setOrigin(0.5);
    this.tweens.add({ targets: [gfx, label], alpha: 0.6, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
  }

  private buildLockedBadge(cx: number, y: number): void {
    const gfx = this.add.graphics();
    gfx.fillStyle(0x222235, 1);
    gfx.fillRoundedRect(cx - 72, y - 15, 144, 30, 6);
    gfx.lineStyle(1, 0x333355, 1);
    gfx.strokeRoundedRect(cx - 72, y - 15, 144, 30, 6);
    this.add.text(cx, y, '🔒  COMING SOON', {
      fontSize: '12px', color: '#333355', fontStyle: 'bold',
    }).setOrigin(0.5);
  }

  private drawModeIcon(cx: number, cy: number, mode: ModeCard): void {
    const g   = this.add.graphics();
    const col = mode.available ? mode.accent : 0x333348;
    const a   = mode.available ? 1 : 0.4;

    if (mode.id === 'hardcore') {
      g.fillStyle(col, a);
      g.fillCircle(cx, cy - 2, 22);
      g.fillRect(cx - 14, cy + 10, 28, 14);
      g.fillStyle(0x0a0a18, 1);
      g.fillRect(cx - 12, cy + 16, 6, 8);
      g.fillRect(cx - 2, cy + 16, 6, 8);
      g.fillRect(cx + 8, cy + 16, 6, 8);
      g.fillCircle(cx - 8, cy - 4, 6);
      g.fillCircle(cx + 8, cy - 4, 6);
      g.fillStyle(0xff2200, mode.available ? 0.9 : 0.3);
      g.fillCircle(cx - 8, cy - 4, 3);
      g.fillCircle(cx + 8, cy - 4, 3);
      if (mode.available) {
        this.tweens.add({ targets: g, alpha: 0.7, yoyo: true, repeat: -1, duration: 700, ease: 'Sine' });
      }
    } else if (mode.id === 'ranked') {
      g.fillStyle(col, a);
      g.fillRect(cx - 18, cy - 24, 36, 28);
      g.fillCircle(cx - 18, cy - 10, 10);
      g.fillCircle(cx + 18, cy - 10, 10);
      g.fillRect(cx - 10, cy + 4, 20, 8);
      g.fillRect(cx - 18, cy + 12, 36, 6);
      g.lineStyle(2, 0xffffff, a * 0.5);
      g.beginPath(); g.moveTo(cx - 6, cy - 20); g.lineTo(cx - 6, cy - 6); g.strokePath();
    } else if (mode.id === 'tdm') {
      g.lineStyle(4, col, a);
      g.beginPath(); g.moveTo(cx - 20, cy - 20); g.lineTo(cx + 20, cy + 20); g.strokePath();
      g.beginPath(); g.moveTo(cx + 20, cy - 20); g.lineTo(cx - 20, cy + 20); g.strokePath();
      g.lineStyle(6, col, a * 0.7);
      g.beginPath(); g.moveTo(cx - 22, cy - 22); g.lineTo(cx - 14, cy - 14); g.strokePath();
      g.beginPath(); g.moveTo(cx + 22, cy - 22); g.lineTo(cx + 14, cy - 14); g.strokePath();
    } else {
      g.lineStyle(3, col, a);
      g.strokeCircle(cx, cy, 18);
      g.strokeCircle(cx, cy, 8);
      g.beginPath(); g.moveTo(cx - 26, cy); g.lineTo(cx - 21, cy); g.strokePath();
      g.beginPath(); g.moveTo(cx + 21, cy); g.lineTo(cx + 26, cy); g.strokePath();
      g.beginPath(); g.moveTo(cx, cy - 26); g.lineTo(cx, cy - 21); g.strokePath();
      g.beginPath(); g.moveTo(cx, cy + 21); g.lineTo(cx, cy + 26); g.strokePath();
    }
  }

  // ── Customize button ────────────────────────────────────────────────────

  private buildWelcomeBadge(W: number): void {
    // Try to read a saved username (placeholder for future login system)
    let username = 'GUEST';
    try {
      const saved = localStorage.getItem('sa_username');
      if (saved) username = saved.toUpperCase();
    } catch (_) { /* storage unavailable */ }

    // Avatar circle — top-right corner
    const ax = W - 28, ay = 30;
    const avatar = this.add.circle(ax, ay, 16, 0x1a1535, 1).setStrokeStyle(1.5, 0x6633aa, 0.8);
    const avatarIcon = this.add.text(ax, ay, '👤', { fontSize: '14px' }).setOrigin(0.5);

    // "WELCOME" label (right-aligned, left of avatar)
    this.add.text(ax - 24, ay - 9, 'WELCOME', {
      fontSize: '9px', color: '#555577', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(1, 0);

    // Username — will pulse gently (right-aligned, left of avatar)
    const nameText = this.add.text(ax - 24, ay + 4, username, {
      fontSize: '15px', color: '#cc99ff', fontStyle: 'bold',
    }).setOrigin(1, 0);
    this.tweens.add({
      targets: nameText, alpha: 0.65, yoyo: true, repeat: -1,
      duration: 2200, ease: 'Sine.easeInOut',
    });

    void W; void avatar; void avatarIcon; // used indirectly
  }

  // ── Sidebar (Stats, Achievements, Leaderboard, Battle Pass, Settings) ────
  // Hover over arrow tab on left edge to open; leaves sidebar area to close.

  private buildSidebarTrigger(W: number, H: number): void {
    const WIDTH = 1200;
    const HEIGHT = 600;
    const SIDEBAR_W = 220;
    const TAB_W = 24;
    const TAB_H = 70;

    const c = this.add.container(-SIDEBAR_W, 0).setDepth(200).setScrollFactor(0);
    this.sidebarContainer = c;

    // Arrow tab — sticks out from left when closed (at local x = SIDEBAR_W)
    const tabX = SIDEBAR_W;
    const tabY = HEIGHT / 2;
    const tabBg = this.add.graphics();
    const drawTab = (hover: boolean) => {
      tabBg.clear();
      tabBg.fillStyle(hover ? 0xe94560 : 0x1a1535, 1);
      tabBg.fillRoundedRect(tabX, tabY - TAB_H / 2, TAB_W, TAB_H, 6);
      tabBg.lineStyle(1.5, 0xe94560, hover ? 1 : 0.6);
      tabBg.strokeRoundedRect(tabX, tabY - TAB_H / 2, TAB_W, TAB_H, 6);
    };
    drawTab(false);
    c.add(tabBg);

    const arrow = this.add.text(tabX + TAB_W / 2, tabY, '›', {
      fontSize: '28px', color: '#e94560', fontStyle: 'bold',
    }).setOrigin(0.5);
    c.add(arrow);
    this.sidebarArrowTween = this.tweens.add({
      targets: arrow,
      x: arrow.x + 3,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Hit area for entire sidebar (panel + tab) — hover opens
    const sidebarHit = this.add.rectangle(SIDEBAR_W / 2 + TAB_W / 2, HEIGHT / 2, SIDEBAR_W + TAB_W, HEIGHT, 0, 0)
      .setInteractive({ cursor: 'pointer' });
    sidebarHit.on('pointerover', () => this.openSidebar());
    c.add(sidebarHit);

    const tabHit = this.add.rectangle(tabX + TAB_W / 2, tabY, TAB_W, TAB_H, 0, 0)
      .setInteractive({ cursor: 'pointer' });
    tabHit.on('pointerover', () => { drawTab(true); arrow.setColor('#ffffff'); this.openSidebar(); });
    tabHit.on('pointerout', () => { drawTab(false); arrow.setColor('#e94560'); });
    c.add(tabHit);

    // Sidebar panel
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRect(0, 0, SIDEBAR_W, HEIGHT);
    panel.lineStyle(2, 0xe94560, 0.6);
    panel.strokeRect(0, 0, SIDEBAR_W, HEIGHT);
    panel.fillStyle(0xe94560, 1);
    panel.fillRect(0, 0, SIDEBAR_W, 4);
    c.add(panel);

    const left = 24;
    const rowH = 44;
    const startY = 80;

    const items: { label: string; color: string; action: () => void }[] = [
      { label: 'STATS', color: '#00e676', action: () => { this.closeSidebar(); this.showStatsOverlay(); } },
      { label: 'ACHIEVEMENTS', color: '#ff9500', action: () => { this.closeSidebar(); this.showAchievementsOverlay(); } },
      { label: 'LEADERBOARD', color: '#00aaff', action: () => { this.closeSidebar(); this.showLeaderboardOverlay(); } },
      { label: 'BATTLE PASS', color: '#ffd700', action: () => { this.closeSidebar(); this.showBattlePassOverlay(); } },
      { label: 'SETTINGS', color: '#8888aa', action: () => { this.closeSidebar(); this.showSettingsOverlay(); } },
      { label: 'CONTROLS', color: '#666688', action: () => { this.closeSidebar(); this.showTutorialOverlay(); } },
    ];

    items.forEach((item, i) => {
      const y = startY + i * rowH;
      const txt = this.add.text(left, y, item.label, {
        fontSize: '14px', color: item.color, fontStyle: 'bold', letterSpacing: 1,
      }).setOrigin(0, 0.5).setInteractive({ cursor: 'pointer' });
      txt.on('pointerover', () => txt.setColor('#ffffff'));
      txt.on('pointerout', () => txt.setColor(item.color));
      txt.on('pointerdown', () => {
        this.sound.play('sfx-ui-click', { volume: 0.5 });
        item.action();
      });
      c.add(txt);
    });

    c.add(this.add.text(left, startY - 36, 'MENU', {
      fontSize: '12px', color: '#555566', fontStyle: 'bold', letterSpacing: 4,
    }).setOrigin(0, 0.5));

    const closeBtn = this.add.text(SIDEBAR_W - 20, 24, '✕', {
      fontSize: '18px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.closeSidebar();
    });
    c.add(closeBtn);

    void WIDTH;
  }

  private openSidebar(): void {
    if (!this.sidebarContainer) return;
    const c = this.sidebarContainer;
    if (c.x >= 0) return; // already open
    this.sidebarClosing = false;
    this.sidebarDim = this.add.rectangle(600, 300, 1200, 600, 0x000000, 0.4)
      .setDepth(199).setScrollFactor(0);
    this.tweens.add({ targets: c, x: 0, duration: 220, ease: 'Power2.Out' });
    this.startSidebarBoundsCheck();
  }

  private startSidebarBoundsCheck(): void {
    this.stopSidebarBoundsCheck();
    const check = (): void => {
      if (!this.sidebarContainer || this.sidebarClosing) return;
      const c = this.sidebarContainer;
      if (c.x < 0) return; // already closed
      const ptr = this.input.activePointer;
      const left = c.x;
      const right = c.x + 244;
      if (ptr.x < left || ptr.x > right || ptr.y < 0 || ptr.y > 600) {
        this.closeSidebar();
      }
    };
    this.sidebarBoundsCheck = check;
    this.input.on('pointermove', check);
  }

  private stopSidebarBoundsCheck(): void {
    if (this.sidebarBoundsCheck) {
      this.input.off('pointermove', this.sidebarBoundsCheck);
      this.sidebarBoundsCheck = null;
    }
  }

  private closeSidebar(): void {
    if (!this.sidebarContainer) return;
    const c = this.sidebarContainer;
    if (c.x < 0) return; // already closed
    if (this.sidebarClosing) return;
    this.sidebarClosing = true;
    this.stopSidebarBoundsCheck();
    if (this.sidebarDim) {
      this.sidebarDim.destroy();
      this.sidebarDim = null;
    }
    this.tweens.add({
      targets: c, x: -220, duration: 180, ease: 'Power2.In',
      onComplete: () => { this.sidebarClosing = false; },
    });
  }

  private hideSidebar(): void {
    this.closeSidebar();
  }

  private ensureSidebarDimCleaned(): void {
    if (this.sidebarDim) {
      this.sidebarDim.destroy();
      this.sidebarDim = null;
    }
  }

  /** Close all overlays and destroy their dims — prevents stacking. */
  private closeAllOverlays(): void {
    this.ensureSidebarDimCleaned();
    this.destroyOverlayDim();
    if (this.statsContainer) { this.statsContainer.destroy(); this.statsContainer = null; }
    if (this.achContainer) { this.achContainer.destroy(); this.achContainer = null; }
    if (this.lbContainer) { this.lbContainer.destroy(); this.lbContainer = null; }
    if (this.bpContainer) { this.bpContainer.destroy(); this.bpContainer = null; }
    if (this.setContainer) { this.setContainer.destroy(); this.setContainer = null; }
  }

  private destroyOverlayDim(): void {
    if (this.overlayDim) {
      this.overlayDim.destroy();
      this.overlayDim = null;
    }
  }

  private showLeaderboardOverlay(): void {
    this.closeAllOverlays();
    if (this.lbContainer) return;
    const W = 1200, H = 600;
    this.overlayDim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82)
      .setDepth(249).setScrollFactor(0).setInteractive();
    this.overlayDim.on('pointerdown', () => this.hideLeaderboardOverlay());
    const c = this.add.container(0, 0).setDepth(250).setScrollFactor(0);
    this.lbContainer = c;

    const PW = 560, PH = 420;
    const cx = W / 2, top = (H - PH) / 2 + 24;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0x00aaff, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0x00aaff, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    c.add(this.add.text(cx, top, 'LEADERBOARD', {
      fontSize: '22px', color: '#00aaff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    const closeBtn = this.add.text((W + PW) / 2 - 28, top, '✕', {
      fontSize: '20px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => this.hideLeaderboardOverlay());
    c.add(closeBtn);

    const newRank = this.registry.get('leaderboardRank') as number | undefined;
    if (newRank != null) {
      this.registry.remove('leaderboardRank');
      c.add(this.add.text(cx, top + 32, `You placed #${newRank}!`, {
        fontSize: '16px', color: '#00ff88', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    const entries = loadLeaderboard();
    const tableTop = top + (newRank != null ? 62 : 52);
    c.add(this.add.text(cx, tableTop - 6, 'HARDCORE — TOP 10', {
      fontSize: '11px', color: '#8888aa', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5));

    const colW = [50, 120, 80, 80, 180];
    const rowH = 32;
    const headerY = tableTop + 18;
    ['#', 'SCORE', 'KILLS', 'WAVE', 'NAME'].forEach((h, i) => {
      const hx = (W - PW) / 2 + 24 + colW.slice(0, i).reduce((a, b) => a + b, 0) + colW[i] / 2;
      c.add(this.add.text(hx, headerY, h, {
        fontSize: '11px', color: '#00aaff', fontStyle: 'bold',
      }).setOrigin(0.5));
    });

    if (entries.length === 0) {
      c.add(this.add.text(cx, headerY + 50, 'No scores yet. Play Hardcore to compete!', {
        fontSize: '14px', color: '#666688',
      }).setOrigin(0.5));
    } else {
      entries.forEach((e, i) => {
        const rowY = headerY + 24 + (i + 1) * rowH;
        const rankCol = (e.rank <= 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'] : ['#8888aa'])[Math.min(e.rank - 1, 3)];
        c.add(this.add.text((W - PW) / 2 + 24 + colW[0] / 2, rowY, `${e.rank}`, {
          fontSize: '14px', color: rankCol, fontStyle: e.rank <= 3 ? 'bold' : 'normal',
        }).setOrigin(0.5));
        c.add(this.add.text((W - PW) / 2 + 24 + colW[0] + colW[1] / 2, rowY, `${e.score}`, {
          fontSize: '13px', color: '#ffffff',
        }).setOrigin(0.5));
        c.add(this.add.text((W - PW) / 2 + 24 + colW[0] + colW[1] + colW[2] / 2, rowY, `${e.kills}`, {
          fontSize: '13px', color: '#aaaaaa',
        }).setOrigin(0.5));
        c.add(this.add.text((W - PW) / 2 + 24 + colW[0] + colW[1] + colW[2] + colW[3] / 2, rowY, `${e.wave}`, {
          fontSize: '13px', color: '#aaaaaa',
        }).setOrigin(0.5));
        c.add(this.add.text((W - PW) / 2 + 24 + colW[0] + colW[1] + colW[2] + colW[3] + colW[4] / 2, rowY, e.name, {
          fontSize: '12px', color: '#cccccc',
        }).setOrigin(0.5));
      });
    }

  }

  private hideLeaderboardOverlay(): void {
    if (!this.lbContainer) return;
    this.sound.play('sfx-ui-click', { volume: 0.5 });
    this.destroyOverlayDim();
    const c = this.lbContainer;
    this.lbContainer = null;
    c.destroy();
  }

  private showStatsOverlay(): void {
    this.closeAllOverlays();
    if (this.statsContainer) return;
    const W = 1200, H = 600;
    this.overlayDim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82)
      .setDepth(249).setScrollFactor(0).setInteractive();
    this.overlayDim.on('pointerdown', () => this.hideStatsOverlay());
    const c = this.add.container(0, 0).setDepth(250).setScrollFactor(0);
    this.statsContainer = c;

    const PW = 420, PH = 320;
    const cx = W / 2, top = (H - PH) / 2 + 24;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0x00e676, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0x00e676, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    c.add(this.add.text(cx, top, 'PLAYER STATS', {
      fontSize: '22px', color: '#00e676', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    const closeBtn = this.add.text((W + PW) / 2 - 28, top, '✕', {
      fontSize: '20px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => this.hideStatsOverlay());
    c.add(closeBtn);

    const stats = loadStats();
    const left = (W - PW) / 2 + 40;
    const rowH = 44;
    const rows = [
      { label: 'Games played', value: stats.gamesPlayed.toString(), icon: '🎮' },
      { label: 'Total kills', value: stats.totalKills.toLocaleString(), icon: '💀' },
      { label: 'Best wave', value: stats.bestWave.toString(), icon: '🌊' },
      { label: 'Best score', value: stats.bestScore.toLocaleString(), icon: '⭐' },
    ];
    rows.forEach((r, i) => {
      const y = top + 56 + i * rowH;
      c.add(this.add.text(left, y, r.icon, { fontSize: '22px' }).setOrigin(0, 0.5));
      c.add(this.add.text(left + 36, y, r.label, {
        fontSize: '14px', color: '#8888aa',
      }).setOrigin(0, 0.5));
      c.add(this.add.text(left + 220, y, r.value, {
        fontSize: '18px', color: '#00e676', fontStyle: 'bold',
      }).setOrigin(1, 0.5));
    });

  }

  private showAchievementsOverlay(): void {
    this.closeAllOverlays();
    if (this.achContainer) return;
    const W = 1200, H = 600;
    this.overlayDim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82)
      .setDepth(249).setScrollFactor(0).setInteractive();
    this.overlayDim.on('pointerdown', () => this.hideAchievementsOverlay());
    const c = this.add.container(0, 0).setDepth(250).setScrollFactor(0);
    this.achContainer = c;

    const PW = 560, PH = 480;
    const cx = W / 2, top = (H - PH) / 2 + 24;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0xff9500, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0xff9500, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    c.add(this.add.text(cx, top, 'ACHIEVEMENTS', {
      fontSize: '22px', color: '#ff9500', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    const closeBtn = this.add.text((W + PW) / 2 - 28, top, '✕', {
      fontSize: '20px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => this.hideAchievementsOverlay());
    c.add(closeBtn);

    const newlyUnlocked = this.registry.get('achievementsUnlocked') as string[] | undefined;
    if (newlyUnlocked?.length) {
      this.registry.remove('achievementsUnlocked');
      c.add(this.add.text(cx, top + 36, `Unlocked ${newlyUnlocked.length} achievement(s)!`, {
        fontSize: '16px', color: '#00ff88', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    const unlocked = loadUnlockedIds();
    const left = (W - PW) / 2 + 32;
    const rowH = 42;
    const startY = top + (newlyUnlocked?.length ? 68 : 56);

    ACHIEVEMENTS.forEach((a, i) => {
      const y = startY + i * rowH;
      const isUnlocked = unlocked.includes(a.id);
      c.add(this.add.text(left, y, a.icon, { fontSize: '24px' }).setOrigin(0, 0.5));
      c.add(this.add.text(left + 40, y - 8, a.label, {
        fontSize: '14px', color: isUnlocked ? '#ffffff' : '#555566', fontStyle: 'bold',
      }).setOrigin(0, 0.5));
      c.add(this.add.text(left + 40, y + 10, a.description, {
        fontSize: '11px', color: isUnlocked ? '#aaaaaa' : '#444455',
      }).setOrigin(0, 0.5));
      c.add(this.add.text(left + PW - 64, y, isUnlocked ? '✓' : '—', {
        fontSize: '18px', color: isUnlocked ? '#00ff88' : '#333355',
      }).setOrigin(0.5, 0.5));
    });

  }

  private hideAchievementsOverlay(): void {
    if (!this.achContainer) return;
    this.sound.play('sfx-ui-click', { volume: 0.5 });
    this.destroyOverlayDim();
    const c = this.achContainer;
    this.achContainer = null;
    c.destroy();
  }

  private hideStatsOverlay(): void {
    if (!this.statsContainer) return;
    this.sound.play('sfx-ui-click', { volume: 0.5 });
    this.destroyOverlayDim();
    const c = this.statsContainer;
    this.statsContainer = null;
    c.destroy();
  }

  // ── Tutorial (first-run) ────────────────────────────────────────────────

  private tutorialSeen(): boolean {
    try {
      return localStorage.getItem('sa_tutorial_seen') === '1';
    } catch {
      return true;
    }
  }

  private setTutorialSeen(): void {
    try {
      localStorage.setItem('sa_tutorial_seen', '1');
    } catch { /* ignore */ }
  }

  private showTutorialOverlay(): void {
    if (this.tutorialContainer) return;
    const W = 1200, H = 600;
    const c = this.add.container(0, 0).setDepth(260).setScrollFactor(0);
    this.tutorialContainer = c;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.88);
    dim.setInteractive();
    c.add(dim);

    const PW = 480, PH = 400;
    const cx = W / 2, top = (H - PH) / 2 + 20;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0x00e676, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0x00e676, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    c.add(this.add.text(cx, top, 'WELCOME TO SHOOTER ARENA', {
      fontSize: '22px', color: '#00e676', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    c.add(this.add.text(cx, top + 32, 'Quick controls:', {
      fontSize: '14px', color: '#8888aa', fontStyle: 'bold',
    }).setOrigin(0.5));

    const left = (W - PW) / 2 + 48;
    const rowH = 28;
    const hints = [
      ['A / D', 'Move left / right'],
      ['W / Space', 'Jump (double jump)'],
      ['Mouse', 'Aim & shoot'],
      ['1–5', 'Switch weapons'],
      ['6', 'Melee attack'],
      ['G', 'Throw grenade'],
      ['Q', 'Overdrive (when charged)'],
      ['S / ↓', 'Drop through platform'],
    ];
    hints.forEach(([key, desc], i) => {
      const y = top + 58 + i * rowH;
      c.add(this.add.text(left, y, key, {
        fontSize: '13px', color: '#00e676', fontStyle: 'bold',
      }).setOrigin(0, 0.5));
      c.add(this.add.text(left + 120, y, desc, {
        fontSize: '12px', color: '#aaaaaa',
      }).setOrigin(0, 0.5));
    });

    const btnY = top + 58 + hints.length * rowH + 24;
    const btnBg = this.add.graphics();
    btnBg.fillStyle(0x00e676, 1);
    btnBg.fillRoundedRect(cx - 70, btnY - 18, 140, 36, 8);
    c.add(btnBg);
    const btnLabel = this.add.text(cx - 40, btnY, 'GOT IT', {
      fontSize: '16px', color: '#000000', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    btnLabel.on('pointerover', () => btnBg.setAlpha(0.85));
    btnLabel.on('pointerout', () => btnBg.setAlpha(1));
    btnLabel.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.setTutorialSeen();
      this.hideTutorialOverlay();
    });
    c.add(btnLabel);

    const skipLabel = this.add.text(cx + 55, btnY, 'Skip', {
      fontSize: '12px', color: '#666688',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    skipLabel.on('pointerover', () => skipLabel.setColor('#9999aa'));
    skipLabel.on('pointerout', () => skipLabel.setColor('#666688'));
    skipLabel.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.setTutorialSeen();
      this.hideTutorialOverlay();
    });
    c.add(skipLabel);

    dim.on('pointerdown', () => { /* require button click */ });
  }

  private hideTutorialOverlay(): void {
    if (!this.tutorialContainer) return;
    const c = this.tutorialContainer;
    this.tutorialContainer = null;
    this.tweens.add({
      targets: c, alpha: 0, duration: 180,
      onComplete: () => c.destroy(),
    });
  }

  // ── Settings ───────────────────────────────────────────────────────────

  private applySettings(): void {
    const s = loadSettings();
    this.sound.volume = s.mute ? 0 : s.masterVolume;
    this.sound.mute = s.mute;
  }

  private showSettingsOverlay(): void {
    this.closeAllOverlays();
    if (this.setContainer) return;
    const W = 1200, H = 600;
    this.overlayDim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82)
      .setDepth(249).setScrollFactor(0).setInteractive();
    this.overlayDim.on('pointerdown', () => this.hideSettingsOverlay());
    const c = this.add.container(0, 0).setDepth(250).setScrollFactor(0);
    this.setContainer = c;

    const PW = 420, PH = 280;
    const cx = W / 2, top = (H - PH) / 2 + 24;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0x00aaff, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0x00aaff, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    c.add(this.add.text(cx, top, 'SETTINGS', {
      fontSize: '22px', color: '#00aaff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    const closeBtn = this.add.text((W + PW) / 2 - 28, top, '✕', {
      fontSize: '20px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => this.hideSettingsOverlay());
    c.add(closeBtn);

    let settings = loadSettings();
    const left = (W - PW) / 2 + 32;
    const rowY = top + 56;

    // Mute toggle
    c.add(this.add.text(left, rowY, 'Mute all sound', {
      fontSize: '14px', color: '#ffffff',
    }).setOrigin(0, 0.5));
    const muteBg = this.add.graphics();
    const drawMute = (on: boolean) => {
      muteBg.clear();
      muteBg.fillStyle(on ? 0x00aa44 : 0x333355, 1);
      muteBg.fillRoundedRect(left + 180, rowY - 12, 44, 24, 6);
      muteBg.lineStyle(1, on ? 0x00ff88 : 0x555566, 1);
      muteBg.strokeRoundedRect(left + 180, rowY - 12, 44, 24, 6);
      muteBg.fillStyle(0xffffff, 1);
      muteBg.fillCircle(left + 180 + (on ? 30 : 14), rowY, 8);
    };
    drawMute(settings.mute);
    c.add(muteBg);
    const muteHit = this.add.rectangle(left + 202, rowY, 44, 24, 0, 0)
      .setInteractive({ cursor: 'pointer' });
    muteHit.on('pointerdown', () => {
      settings.mute = !settings.mute;
      saveSettings(settings);
      this.applySettings();
      drawMute(settings.mute);
      this.sound.play('sfx-ui-click', { volume: 0.5 });
    });
    c.add(muteHit);

    // Volume slider (clickable bar)
    const volY = rowY + 52;
    c.add(this.add.text(left, volY, 'Volume', {
      fontSize: '14px', color: '#ffffff',
    }).setOrigin(0, 0.5));
    const SLIDER_W = 220, SLIDER_H = 16;
    const trackBg = this.add.graphics();
    trackBg.fillStyle(0x222244, 1);
    trackBg.fillRoundedRect(left + 80, volY - SLIDER_H / 2, SLIDER_W, SLIDER_H, 4);
    c.add(trackBg);
    const fillBg = this.add.graphics();
    const drawVol = () => {
      fillBg.clear();
      fillBg.fillStyle(0x00aaff, 0.8);
      fillBg.fillRoundedRect(left + 80, volY - SLIDER_H / 2, SLIDER_W * (settings.mute ? 0 : settings.masterVolume), SLIDER_H, 4);
    };
    drawVol();
    c.add(fillBg);
    const volHit = this.add.rectangle(left + 80 + SLIDER_W / 2, volY, SLIDER_W, SLIDER_H + 12, 0, 0)
      .setInteractive({ cursor: 'pointer' });
    const volPctText = this.add.text(left + 80 + SLIDER_W + 12, volY, `${Math.round(settings.masterVolume * 100)}%`, {
      fontSize: '12px', color: '#8888aa',
    }).setOrigin(0, 0.5);
    c.add(volPctText);
    volHit.on('pointerdown', (ptr: Phaser.Input.Pointer) => {
      if (settings.mute) return;
      const localX = ptr.x - (left + 80);
      settings.masterVolume = Phaser.Math.Clamp(localX / SLIDER_W, 0, 1);
      saveSettings(settings);
      this.applySettings();
      drawVol();
      volPctText.setText(`${Math.round(settings.masterVolume * 100)}%`);
      this.sound.play('sfx-ui-click', { volume: 0.5 });
    });
    c.add(volHit);

    // Test sound button
    const testY = volY + 28;
    const testBtn = this.add.text(left, testY, 'Test sound', {
      fontSize: '12px', color: '#00aaff',
    }).setOrigin(0, 0.5).setInteractive({ cursor: 'pointer' });
    testBtn.on('pointerover', () => testBtn.setColor('#66ccff'));
    testBtn.on('pointerout', () => testBtn.setColor('#00aaff'));
    testBtn.on('pointerdown', () => {
      if (!settings.mute) this.sound.play('sfx-ui-click', { volume: settings.masterVolume });
    });
    c.add(testBtn);

    const tutorialLinkY = testY + 32;
    const tutorialLink = this.add.text(left, tutorialLinkY, 'Show tutorial again', {
      fontSize: '12px', color: '#00aaff',
    }).setOrigin(0, 0.5).setInteractive({ cursor: 'pointer' });
    tutorialLink.on('pointerover', () => tutorialLink.setColor('#66ccff'));
    tutorialLink.on('pointerout', () => tutorialLink.setColor('#00aaff'));
    tutorialLink.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.hideSettingsOverlay();
      this.time.delayedCall(200, () => this.showTutorialOverlay());
    });
    c.add(tutorialLink);

  }

  private hideSettingsOverlay(): void {
    if (!this.setContainer) return;
    this.sound.play('sfx-ui-click', { volume: 0.5 });
    this.destroyOverlayDim();
    const c = this.setContainer;
    this.setContainer = null;
    c.destroy();
  }

  private showBattlePassOverlay(): void {
    this.closeAllOverlays();
    if (this.bpContainer) return;
    const W = 1200, H = 600;
    const c = this.add.container(0, 0).setDepth(250).setScrollFactor(0);
    this.bpContainer = c;

    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.82);
    dim.setInteractive();
    c.add(dim);

    const PW = 720, PH = 480;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d21, 0.98);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.lineStyle(2, 0xffd700, 0.8);
    panel.strokeRoundedRect((W - PW) / 2, (H - PH) / 2, PW, PH, 14);
    panel.fillStyle(0xffd700, 1);
    panel.fillRoundedRect((W - PW) / 2, (H - PH) / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panel);

    const cx = W / 2, top = (H - PH) / 2 + 24;
    c.add(this.add.text(cx, top, 'BATTLE PASS', {
      fontSize: '24px', color: '#ffd700', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5));

    const closeBtn = this.add.text((W + PW) / 2 - 32, top, '✕', {
      fontSize: '22px', color: '#888899',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover', () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout', () => closeBtn.setColor('#888899'));
    closeBtn.on('pointerdown', () => this.hideBattlePassOverlay());
    c.add(closeBtn);

    const state = loadBattlePass();
    const earned = this.registry.get('bpPointsEarned') as number | undefined;
    if (earned != null) {
      this.registry.remove('bpPointsEarned');
      c.add(this.add.text(cx, top + 36, `+${earned} points earned!`, {
        fontSize: '16px', color: '#00ff88', fontStyle: 'bold',
      }).setOrigin(0.5));
    }

    // Quest section — list all quests
    const qy = top + (earned != null ? 68 : 52);
    c.add(this.add.text(cx, qy, 'QUESTS', {
      fontSize: '12px', color: '#8888aa', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5));
    const QUEST_ROW_H = 28;
    HARDCORE_QUESTS.forEach((q, i) => {
      const rowY = qy + 22 + i * QUEST_ROW_H;
      c.add(this.add.text(cx - 180, rowY, q.label, {
        fontSize: '13px', color: '#ffffff',
      }).setOrigin(0, 0.5));
      c.add(this.add.text(cx + 160, rowY, `${q.points} BP`, {
        fontSize: '12px', color: '#00ff88',
      }).setOrigin(1, 0.5));
    });

    // Tiers — horizontal slider (left to right)
    const tierStartY = qy + 22 + HARDCORE_QUESTS.length * QUEST_ROW_H + 24;
    c.add(this.add.text(cx, tierStartY - 8, 'MILESTONES', {
      fontSize: '12px', color: '#8888aa', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5));

    const CARD_W = 62, CARD_H = 78, CARD_GAP = 6;
    const totalTierW = BATTLE_PASS_TIERS.length * CARD_W + (BATTLE_PASS_TIERS.length - 1) * CARD_GAP;
    const tierLeft = cx - totalTierW / 2;

    // Connector line between cards (slider track)
    const trackY = tierStartY + 20 + CARD_H - 2;
    const trackG = this.add.graphics();
    trackG.lineStyle(2, 0x333355, 0.6);
    trackG.beginPath();
    trackG.moveTo(tierLeft, trackY);
    trackG.lineTo(tierLeft + totalTierW, trackY);
    trackG.strokePath();
    c.add(trackG);

    BATTLE_PASS_TIERS.forEach((t, i) => {
      const tx = tierLeft + i * (CARD_W + CARD_GAP) + CARD_W / 2;
      const ty = tierStartY + 20 + CARD_H / 2;
      const unlocked = state.unlockedRewards.includes(t.rewardId);

      const cardBg = this.add.graphics();
      cardBg.fillStyle(unlocked ? 0x1a3322 : 0x151525, 1);
      cardBg.fillRoundedRect(tx - CARD_W / 2, ty - CARD_H / 2, CARD_W, CARD_H, 6);
      if (unlocked) {
        cardBg.lineStyle(1, 0x00ff88, 0.6);
        cardBg.strokeRoundedRect(tx - CARD_W / 2, ty - CARD_H / 2, CARD_W, CARD_H, 6);
      }
      c.add(cardBg);

      c.add(this.add.text(tx, ty - 26, t.rewardIcon, { fontSize: '20px' }).setOrigin(0.5));
      c.add(this.add.text(tx, ty - 6, `${t.tier}`, {
        fontSize: '11px', color: unlocked ? '#00ff88' : '#666688', fontStyle: 'bold',
      }).setOrigin(0.5));
      c.add(this.add.text(tx, ty + 10, `${t.pointsRequired}`, {
        fontSize: '10px', color: unlocked ? '#66cc99' : '#555566',
      }).setOrigin(0.5));
      if (unlocked) {
        c.add(this.add.text(tx, ty + 28, '✓', { fontSize: '14px', color: '#00ff88' }).setOrigin(0.5));
      }
    });

    c.add(this.add.text(cx, tierStartY + 20 + CARD_H + 24, `Your progress: ${state.points} / 1000 points`, {
      fontSize: '14px', color: '#ffd700',
    }).setOrigin(0.5));

  }

  private hideBattlePassOverlay(): void {
    if (!this.bpContainer) return;
    this.sound.play('sfx-ui-click', { volume: 0.5 });
    this.destroyOverlayDim();
    const c = this.bpContainer;
    this.bpContainer = null;
    c.destroy();
  }

  // ── Footer ─────────────────────────────────────────────────────────────

  private buildFooter(W: number, H: number): void {
    const footerDepth = 25;
    // Dark bar behind footer to prevent bleed-through
    this.add.rectangle(W / 2, H - 38, W, 75, 0x080818, 0.92)
      .setDepth(footerDepth);
    this.add.text(W / 2, H - 52, 'More modes coming soon — stay tuned!', {
      fontSize: '12px', color: '#4a4a6a',
    }).setOrigin(0.5).setDepth(footerDepth + 1);

    const controls = [
      'WASD / ←→: Move  |  W / Space: Jump  |  S: Drop  |  Double-tap A/D: Slide',
      'Mouse: Aim & Shoot  |  R: Reload  |  G: Grenade  |  Scroll: Weapons  |  ESC: Pause',
    ];
    controls.forEach((line, i) => {
      this.add.text(W / 2, H - 36 + i * 14, line, {
        fontSize: '10px', color: '#3a3a5a',
      }).setOrigin(0.5).setDepth(footerDepth + 1);
    });

    this.add.text(W - 10, H - 5, 'v0.3', {
      fontSize: '10px', color: '#2a2a4a',
    }).setOrigin(1, 1).setDepth(footerDepth + 1);
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  CUSTOMIZE OVERLAY
  // ══════════════════════════════════════════════════════════════════════════

  private showCustomizeOverlay(): void {
    if (this.custContainer) return;

    // ── Panel geometry ────────────────────────────────────────────────────
    // Container lives at world (600, 300).  All child positions are LOCAL.
    const PCX = 600, PCY = 300;
    const PW  = 780, PH  = 500;   // wide enough for tiles + preview

    const c = this.add.container(PCX, PCY).setDepth(200).setAlpha(0);
    this.custContainer = c;

    // ── Full-screen dim ───────────────────────────────────────────────────
    const dim = this.add.rectangle(0, 0, 1200, 600, 0x000000, 0.78);
    dim.setInteractive();   // eat pointer events
    c.add(dim);

    // ── Panel bg ──────────────────────────────────────────────────────────
    const panelBg = this.add.graphics();
    panelBg.fillStyle(0x0d0d21, 0.97);
    panelBg.fillRoundedRect(-PW / 2, -PH / 2, PW, PH, 14);
    panelBg.lineStyle(1.5, 0x5522aa, 0.85);
    panelBg.strokeRoundedRect(-PW / 2, -PH / 2, PW, PH, 14);
    // purple accent top bar
    panelBg.fillStyle(0x7733cc, 1);
    panelBg.fillRoundedRect(-PW / 2, -PH / 2, PW, 5, { tl: 14, tr: 14, bl: 0, br: 0 });
    c.add(panelBg);

    // ── Header strip ──────────────────────────────────────────────────────
    const HY = -PH / 2 + 32;    // center of header row

    c.add(this.add.text(0, HY, 'CUSTOMIZE YOUR CHARACTER', {
      fontSize: '18px', color: '#cc99ff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5));

    const closeBtn = this.add.text(PW / 2 - 26, HY, '✕', {
      fontSize: '22px', color: '#555577',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    closeBtn.on('pointerover',  () => closeBtn.setColor('#ff5577'));
    closeBtn.on('pointerout',   () => closeBtn.setColor('#555577'));
    closeBtn.on('pointerdown',  () => this.hideCustomizeOverlay());
    c.add(closeBtn);

    // thin divider below header
    const hdiv = this.add.graphics();
    hdiv.lineStyle(1, 0x252545, 1);
    hdiv.beginPath();
    hdiv.moveTo(-PW / 2 + 16, -PH / 2 + 58);
    hdiv.lineTo( PW / 2 - 16, -PH / 2 + 58);
    hdiv.strokePath();
    c.add(hdiv);

    // ── Two-column layout ─────────────────────────────────────────────────
    // Left column: character preview (x from -390 to -120, center -255)
    // Vertical divider at x = -110
    // Right column: customization options (x from -95 to 390)

    const DIVX      = -110;
    const charCX    = -255;           // center of preview column
    const optLeft   = DIVX + 15;     // left edge of options = -95
    const ctTop     = -PH / 2 + 66;  // content top (below header divider)

    // vertical divider
    const vdiv = this.add.graphics();
    vdiv.lineStyle(1, 0x252545, 1);
    vdiv.beginPath();
    vdiv.moveTo(DIVX, ctTop);
    vdiv.lineTo(DIVX, PH / 2 - 20);
    vdiv.strokePath();
    c.add(vdiv);

    this.buildPreview(c, charCX, ctTop);
    this.buildOptions(c, optLeft, ctTop, PH);

    // SAVE button — centered in right column, pinned near panel bottom
    const saveBtnX = (optLeft + (PW / 2 - 20)) / 2;  // mid-point of right column
    this.buildSaveBtn(c, saveBtnX, PH / 2 - 28);

    // fade in
    this.tweens.add({ targets: c, alpha: 1, duration: 240, ease: 'Power2' });
  }

  // ── Preview column ─────────────────────────────────────────────────────

  private buildPreview(
    c: Phaser.GameObjects.Container,
    charCX: number,
    ctTop: number,
  ): void {
    // "CHARACTER" section label
    c.add(this.add.text(charCX, ctTop + 10, 'CHARACTER', {
      fontSize: '10px', color: '#3a3a5a', fontStyle: 'bold', letterSpacing: 3,
    }).setOrigin(0.5));

    // Preview background
    const bgGfx = this.add.graphics();
    bgGfx.fillStyle(0x14103a, 0.55);
    bgGfx.fillRoundedRect(charCX - 95, ctTop + 26, 190, 270, 12);
    bgGfx.lineStyle(1, 0x2a2060, 0.6);
    bgGfx.strokeRoundedRect(charCX - 95, ctTop + 26, 190, 270, 12);
    c.add(bgGfx);

    // Animated idle sprite
    // Sprite is placed so its anchor (body-centre, 69.9% from top) sits at spriteAnchorY.
    // We pick spriteAnchorY so the CHARACTER appears vertically centred in the preview box.
    // Preview box: from ctTop+26 to ctTop+296. Centre = ctTop+161.
    // At PREVIEW_SCALE=0.82 and 256px sprite:
    //   visual top offset from anchor = PREVIEW_ORIGIN_Y * 256 * PREVIEW_SCALE = 147px (above anchor)
    //   visual bot offset from anchor = (1-PREVIEW_ORIGIN_Y) * 256 * PREVIEW_SCALE = 63px (below anchor)
    //   visual height = 210px, visual centre offset from anchor = (63-147)/2 = -42px above anchor
    //   => place anchor at preview-box-centre + 42 = ctTop + 161 + 42 = ctTop + 203
    const spriteAnchorY = ctTop + 203;
    if (!this.anims.exists('lobby-idle')) {
      this.anims.create({
        key:       'lobby-idle',
        frames:    Array.from({ length: 6 }, (_, i) => ({ key: `char-idle-${i}` })),
        frameRate: 8, repeat: -1,
      });
    }

    this.previewSprite = this.add.sprite(charCX, spriteAnchorY, 'char-idle-0');
    this.previewSprite.setOrigin(0.5, PREVIEW_ORIGIN_Y).setScale(PREVIEW_SCALE);
    this.previewSprite.setTint(BODY_COLORS[this.bodyIdx].hex);
    this.previewSprite.play('lobby-idle');
    c.add(this.previewSprite);

    // Eye glow dot — exactly EYE_ABOVE_ANCHOR px above the sprite anchor
    // (anchor is the body-centre; eyes are further up by that amount)
    this.previewEyeDot = this.add.circle(
      charCX,
      spriteAnchorY - EYE_ABOVE_ANCHOR,
      5,
      EYE_COLORS[this.eyeIdx].hex,
      0.92,
    );
    this.tweens.add({
      targets: this.previewEyeDot,
      alpha:   0.25, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut',
    });
    c.add(this.previewEyeDot);

    // Weapon preview — at hand level (a little right of body, at ~waist height)
    const wepKey = `gun-${this.startWep}`;
    const wepImg = this.add.image(charCX + 34, spriteAnchorY + 10, wepKey)
      .setScale(0.21).setOrigin(0.1, 0.5).setRotation(-0.25)
      .setTint(WEAPON_TINTS[this.wepTintIdx].hex);
    c.add(wepImg);

    // Username pill
    const nameY = ctTop + 307;
    const nameBg = this.add.graphics();
    nameBg.fillStyle(0x161636, 1);
    nameBg.fillRoundedRect(charCX - 76, nameY - 15, 152, 30, 8);
    nameBg.lineStyle(1, 0x333355, 1);
    nameBg.strokeRoundedRect(charCX - 76, nameY - 15, 152, 30, 8);
    c.add(nameBg);
    c.add(this.add.text(charCX, nameY, 'GUEST', {
      fontSize: '13px', color: '#4a4a6a', fontStyle: 'bold',
    }).setOrigin(0.5));

    // Login lock notice
    const lockY = nameY + 28;
    const lockTxt = this.add.text(charCX, lockY, '🔒  Login to save profile', {
      fontSize: '10px', color: '#282848',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    lockTxt.on('pointerover', () => lockTxt.setColor('#6655bb'));
    lockTxt.on('pointerout',  () => lockTxt.setColor('#282848'));
    c.add(lockTxt);
  }

  // ── Options column ─────────────────────────────────────────────────────
  //
  // Layout uses LOCAL container coordinates.
  // optLeft is the LEFT EDGE of the first tile column.
  //
  // Tiles:  56 × 56 px, 8 px gap, step = 64
  //   4 per row  → row span = 3*64 + 56 = 248 px   (fits in ~480 px available)
  // ───────────────────────────────────────────────────────────────────────

  private buildOptions(
    c: Phaser.GameObjects.Container,
    optLeft: number,
    ctTop: number,
    PH: number,
  ): void {
    const TILE  = 56;    // tile size (px)
    const GAP   = 8;
    const STEP  = TILE + GAP;   // 64
    const R     = 10;   // corner radius for tiles

    let rowY = ctTop + 10;

    // ── HAIR ──────────────────────────────────────────────────────────────
    rowY = this.sectionHeader(c, optLeft, rowY, 'HAIR');
    // Capture rowY NOW (before it advances to the next section) so the closure
    // always draws the ring at the correct Y even when called from a click handler.
    const bodyTilesY = rowY;

    const bodyRing = this.add.graphics();
    c.add(bodyRing);
    const refreshBodySel = (idx: number) => {
      bodyRing.clear();
      bodyRing.lineStyle(3, 0xffffff, 0.95);
      const col = Math.floor(idx % 4);
      const row = Math.floor(idx / 4);
      const tx  = optLeft + col * STEP + TILE / 2;
      const ty  = bodyTilesY + row * STEP + TILE / 2;
      bodyRing.strokeRoundedRect(tx - TILE / 2 - 3, ty - TILE / 2 - 3, TILE + 6, TILE + 6, R + 3);
    };

    BODY_COLORS.forEach((col, i) => {
      const tx = optLeft + (i % 4) * STEP;
      const ty = rowY    + Math.floor(i / 4) * STEP;

      // tile background
      const bg = this.add.graphics();
      bg.fillStyle(0x111128, 1);
      bg.fillRoundedRect(tx, ty, TILE, TILE, R);
      c.add(bg);

      // mini character sprite with this tint
      const mini = this.add.sprite(tx + TILE / 2, ty + TILE / 2 + 6, 'char-idle-0');
      mini.setOrigin(0.5, PREVIEW_ORIGIN_Y)
          .setScale(0.175)
          .setTint(col.hex);
      c.add(mini);

      // tile border
      const border = this.add.graphics();
      border.lineStyle(1.5, col.hex, 0.45);
      border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      c.add(border);

      // hit zone
      const hit = this.add.rectangle(tx + TILE / 2, ty + TILE / 2, TILE, TILE, 0, 0)
        .setInteractive({ cursor: 'pointer' });
      c.add(hit);

      hit.on('pointerdown', () => {
        this.bodyIdx = i;
        refreshBodySel(i);
        this.previewSprite.setTint(col.hex);
      });
      hit.on('pointerover', () => {
        border.clear();
        border.lineStyle(2, col.hex, 0.95);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
      hit.on('pointerout', () => {
        border.clear();
        border.lineStyle(1.5, col.hex, 0.45);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
    });

    refreshBodySel(this.bodyIdx);
    rowY += Math.ceil(BODY_COLORS.length / 4) * STEP + GAP;

    // ── EYE GLOW ──────────────────────────────────────────────────────────
    rowY = this.sectionHeader(c, optLeft, rowY, 'EYE GLOW');
    const eyeTilesY = rowY;

    const eyeRing = this.add.graphics();
    c.add(eyeRing);
    const refreshEyeSel = (idx: number) => {
      eyeRing.clear();
      eyeRing.lineStyle(3, 0xffffff, 0.95);
      const tx = optLeft + idx * STEP + TILE / 2;
      eyeRing.strokeRoundedRect(tx - TILE / 2 - 3, eyeTilesY - 3, TILE + 6, TILE + 6, R + 3);
    };

    EYE_COLORS.forEach((col, i) => {
      const tx = optLeft + i * STEP;
      const ty = rowY;

      // glow bloom behind tile
      const bloom = this.add.graphics();
      bloom.fillStyle(col.hex, 0.12);
      bloom.fillRoundedRect(tx - 4, ty - 4, TILE + 8, TILE + 8, R + 4);
      c.add(bloom);

      const bg = this.add.graphics();
      bg.fillStyle(0x080818, 1);
      bg.fillRoundedRect(tx, ty, TILE, TILE, R);
      c.add(bg);

      // large glowing circle inside tile
      const eyeCirc = this.add.circle(tx + TILE / 2, ty + TILE / 2, 18, col.hex, 0.9);
      c.add(eyeCirc);
      // inner bright pupil
      c.add(this.add.circle(tx + TILE / 2, ty + TILE / 2, 7, 0xffffff, 0.55));

      const border = this.add.graphics();
      border.lineStyle(1.5, col.hex, 0.5);
      border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      c.add(border);

      const hit = this.add.rectangle(tx + TILE / 2, ty + TILE / 2, TILE, TILE, 0, 0)
        .setInteractive({ cursor: 'pointer' });
      c.add(hit);

      hit.on('pointerdown', () => {
        this.eyeIdx = i;
        refreshEyeSel(i);
        this.previewEyeDot.setFillStyle(col.hex);
      });
      hit.on('pointerover', () => {
        border.clear();
        border.lineStyle(2, col.hex, 1);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
      hit.on('pointerout', () => {
        border.clear();
        border.lineStyle(1.5, col.hex, 0.5);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
    });

    refreshEyeSel(this.eyeIdx);
    rowY += STEP + GAP;

    // ── WEAPON TINT ───────────────────────────────────────────────────────
    rowY = this.sectionHeader(c, optLeft, rowY, 'WEAPON TINT');
    const tintTilesY = rowY;

    // Unlocked tints: default (0) + battle pass rewards
    const bpState = loadBattlePass();
    const unlockedTintIndices = [0];
    bpState.unlockedRewards.forEach(rid => {
      const idx = REWARD_TO_TINT_INDEX[rid];
      if (idx != null && !unlockedTintIndices.includes(idx)) unlockedTintIndices.push(idx);
    });
    unlockedTintIndices.sort((a, b) => a - b);
    if (!unlockedTintIndices.includes(this.wepTintIdx)) this.wepTintIdx = 0;

    const tintRing = this.add.graphics();
    c.add(tintRing);
    const refreshTintSel = (idx: number) => {
      tintRing.clear();
      const pos = unlockedTintIndices.indexOf(idx);
      if (pos < 0) return;
      tintRing.lineStyle(3, 0xffffff, 0.95);
      const col = pos % 4;
      const row = Math.floor(pos / 4);
      const tx  = optLeft + col * STEP + TILE / 2;
      const ty  = tintTilesY + row * STEP + TILE / 2;
      tintRing.strokeRoundedRect(tx - TILE / 2 - 3, ty - TILE / 2 - 3, TILE + 6, TILE + 6, R + 3);
    };

    unlockedTintIndices.forEach((tintIdx, displayPos) => {
      const col = WEAPON_TINTS[tintIdx];
      const tx = optLeft + (displayPos % 4) * STEP;
      const ty = rowY    + Math.floor(displayPos / 4) * STEP;

      const bg = this.add.graphics();
      bg.fillStyle(0x111128, 1);
      bg.fillRoundedRect(tx, ty, TILE, TILE, R);
      c.add(bg);

      // gun silhouette drawn in the tint colour
      const gunGfx = this.add.graphics();
      gunGfx.fillStyle(col.hex === 0xffffff ? 0xcccccc : col.hex, 1);
      // barrel
      gunGfx.fillRect(tx + 12, ty + 22, 30, 8);
      // body
      gunGfx.fillRoundedRect(tx + 12, ty + 18, 20, 14, 3);
      // grip
      gunGfx.fillRect(tx + 22, ty + 30, 10, 12);
      c.add(gunGfx);

      const border = this.add.graphics();
      border.lineStyle(1.5, col.hex === 0xffffff ? 0x666666 : col.hex, 0.5);
      border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      c.add(border);

      const hit = this.add.rectangle(tx + TILE / 2, ty + TILE / 2, TILE, TILE, 0, 0)
        .setInteractive({ cursor: 'pointer' });
      c.add(hit);

      hit.on('pointerdown', () => {
        this.wepTintIdx = tintIdx;
        refreshTintSel(tintIdx);
      });
      hit.on('pointerover', () => {
        border.clear();
        border.lineStyle(2, col.hex === 0xffffff ? 0x999999 : col.hex, 1);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
      hit.on('pointerout', () => {
        border.clear();
        border.lineStyle(1.5, col.hex === 0xffffff ? 0x666666 : col.hex, 0.5);
        border.strokeRoundedRect(tx, ty, TILE, TILE, R);
      });
    });

    refreshTintSel(this.wepTintIdx);
    rowY += Math.ceil(unlockedTintIndices.length / 4) * STEP + GAP;

    // ── STARTING WEAPON ───────────────────────────────────────────────────
    rowY = this.sectionHeader(c, optLeft, rowY, 'STARTING WEAPON');

    const BTN_W = 70, BTN_H = 32, BTN_GAP = 8;
    const wepGfxArr: Phaser.GameObjects.Graphics[] = [];

    const redrawWepBtns = () => {
      wepGfxArr.forEach((g, j) => {
        const bx  = optLeft + j * (BTN_W + BTN_GAP);
        const sel = this.startWep === WEAPON_KEYS[j];
        g.clear();
        g.fillStyle(sel ? 0xe94560 : 0x111128, sel ? 1 : 0.85);
        g.fillRoundedRect(bx, rowY, BTN_W, BTN_H, 6);
        g.lineStyle(1.5, sel ? 0xff8899 : 0x333355, 1);
        g.strokeRoundedRect(bx, rowY, BTN_W, BTN_H, 6);
      });
    };

    WEAPON_KEYS.forEach((wkey, i) => {
      const bx  = optLeft + i * (BTN_W + BTN_GAP);
      const gfx = this.add.graphics();
      wepGfxArr.push(gfx);
      c.add(gfx);

      c.add(this.add.text(bx + BTN_W / 2, rowY + BTN_H / 2, WEAPON_LABELS[wkey], {
        fontSize: '10px', color: '#cc8899', fontStyle: 'bold',
      }).setOrigin(0.5));

      const hit = this.add.rectangle(bx + BTN_W / 2, rowY + BTN_H / 2, BTN_W, BTN_H, 0, 0)
        .setInteractive({ cursor: 'pointer' });
      c.add(hit);
      hit.on('pointerdown', () => { this.startWep = wkey; redrawWepBtns(); });
    });
    redrawWepBtns();

    // Unused right-column height sanity check → (rowY + BTN_H) should be < PH/2 - 56
    // That's checked implicitly by the panel size chosen above.
  }

  // ── Section header helper ───────────────────────────────────────────────
  // Returns the Y position tiles should start at.

  private sectionHeader(
    c: Phaser.GameObjects.Container,
    optLeft: number,
    y: number,
    label: string,
  ): number {
    const labelTxt = this.add.text(optLeft, y + 9, label, {
      fontSize: '11px', color: '#5a5a7a', fontStyle: 'bold', letterSpacing: 3,
    }).setOrigin(0, 0.5);
    c.add(labelTxt);

    // horizontal rule after the label
    const lineGfx = this.add.graphics();
    lineGfx.lineStyle(1, 0x2a2a4a, 1);
    lineGfx.beginPath();
    // estimate label text width: ~7px per char + letterSpacing
    const approxLabelW = label.length * 8 + 14;
    lineGfx.moveTo(optLeft + approxLabelW, y + 9);
    lineGfx.lineTo(optLeft + 370, y + 9);  // extend to near right edge of column
    lineGfx.strokePath();
    c.add(lineGfx);

    return y + 24;  // return Y where tiles should begin
  }

  // ── Save button ─────────────────────────────────────────────────────────

  private buildSaveBtn(c: Phaser.GameObjects.Container, cx: number, y: number): void {
    const BW = 210, BH = 38;
    const gfx = this.add.graphics();

    const normal = () => {
      gfx.clear();
      gfx.fillStyle(0x5522aa, 1);
      gfx.fillRoundedRect(cx - BW / 2, y - BH / 2, BW, BH, 9);
      gfx.lineStyle(1.5, 0xaa77cc, 1);
      gfx.strokeRoundedRect(cx - BW / 2, y - BH / 2, BW, BH, 9);
    };
    const hover = () => {
      gfx.clear();
      gfx.fillStyle(0x7733cc, 1);
      gfx.fillRoundedRect(cx - BW / 2, y - BH / 2, BW, BH, 9);
      gfx.lineStyle(1.5, 0xddaaff, 1);
      gfx.strokeRoundedRect(cx - BW / 2, y - BH / 2, BW, BH, 9);
    };
    normal();
    c.add(gfx);

    c.add(this.add.text(cx, y, 'SAVE  &  CLOSE', {
      fontSize: '15px', color: '#eeddff', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5));

    const hit = this.add.rectangle(cx, y, BW, BH, 0, 0).setInteractive({ cursor: 'pointer' });
    c.add(hit);
    hit.on('pointerover',  hover);
    hit.on('pointerout',   normal);
    hit.on('pointerdown',  () => this.hideCustomizeOverlay());
  }

  // ── Close overlay ───────────────────────────────────────────────────────

  private hideCustomizeOverlay(): void {
    if (!this.custContainer) return;
    this.savePreferences();
    const cont = this.custContainer;
    this.custContainer = null;
    this.tweens.add({
      targets: cont, alpha: 0, duration: 200,
      onComplete: () => cont.destroy(),
    });
  }

  // ── Launch ─────────────────────────────────────────────────────────────

  private launchMode(modeId: string): void {
    this.savePreferences();
    this.cameras.main.fadeOut(350, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      if (modeId === 'hardcore') {
        this.scene.start('ChampionSelectScene');
      } else if (modeId === 'ranked' || modeId === 'tdm') {
        this.scene.start('MultiplayerLobbyScene', { mode: modeId });
      } else {
        this.scene.start('GameScene', { mode: modeId });
      }
    });
  }
}
