import Phaser from 'phaser';

// ─── Weapon definitions ────────────────────────────────────────────────────

// gunOffset  = distance from player centre to gun handle (origin point)
// gunTipDist = distance from player centre to barrel tip  (bullet spawn point)
const BASE_WEAPONS = {
  pistol:  { name: 'Pistol',   damage: 28, fireRate: 350,  bulletSpeed: 720,  bulletColor: 0xffff00, bulletSize: 5, spread: 0,    pellets: 1, key: '1', sprite: 'gun-pistol',  altSprite: 'gun-pistol-alt',  gunScale: 0.28, gunOffset:  6, gunTipDist:  32 },
  smg:     { name: 'SMG',      damage: 10, fireRate: 75,   bulletSpeed: 860,  bulletColor: 0xffaa00, bulletSize: 4, spread: 0.07, pellets: 1, key: '2', sprite: 'gun-smg',     altSprite: 'gun-smg-alt',     gunScale: 0.19, gunOffset:  6, gunTipDist:  68 },
  ak:      { name: 'AK-47',    damage: 22, fireRate: 130,  bulletSpeed: 920,  bulletColor: 0xff6600, bulletSize: 4, spread: 0.05, pellets: 1, key: '3', sprite: 'gun-ak',      altSprite: 'gun-ak-alt',      gunScale: 0.20, gunOffset:  6, gunTipDist:  71 },
  sniper:  { name: 'Sniper',   damage: 95, fireRate: 1300, bulletSpeed: 1900, bulletColor: 0x00ffff, bulletSize: 6, spread: 0,    pellets: 1, key: '4', sprite: 'gun-sniper',  altSprite: 'gun-sniper-alt',  gunScale: 0.17, gunOffset:  6, gunTipDist:  70 },
  shotgun: { name: 'Shotgun',  damage: 16, fireRate: 700,  bulletSpeed: 580,  bulletColor: 0xff4455, bulletSize: 4, spread: 0.18, pellets: 6, key: '5', sprite: 'gun-shotgun', altSprite: 'gun-shotgun-alt', gunScale: 0.19, gunOffset:  6, gunTipDist:  79 },
};
type WeaponKey = keyof typeof BASE_WEAPONS;

// ─── Melee weapon definitions ──────────────────────────────────────────────

type MeleeKey = 'knife' | 'axe' | 'hammer';

// All three melee weapons are vertical images (blade/head at top, handle at bottom).
// rotationOffset = +PI/2 rotates the head to face the aim direction.
// originY near 1.0 sets the pivot at the handle tip so the head extends toward the cursor.
const MELEE_WEAPONS: Record<MeleeKey, {
  name: string; damage: number; range: number; cooldown: number;
  arcDeg: number; sprite: string; scale: number; color: number; key: string;
  rotationOffset: number; originX: number; originY: number;
}> = {
  knife: {
    name: 'Kunai',  damage: 55,  range: 72,  cooldown: 220, arcDeg: 100,
    sprite: 'melee-knife',  scale: 0.14, color: 0xddddff, key: '6',
    rotationOffset: Math.PI / 2, originX: 0.5, originY: 0.88,
  },
  axe: {
    name: 'Axe',    damage: 110, range: 82,  cooldown: 550, arcDeg: 110,
    sprite: 'melee-axe',    scale: 0.16, color: 0xffcc44, key: '6',
    rotationOffset: Math.PI / 2, originX: 0.5, originY: 0.90,
  },
  hammer: {
    name: 'Hammer', damage: 175, range: 78,  cooldown: 900, arcDeg: 90,
    sprite: 'melee-hammer', scale: 0.15, color: 0xff8844, key: '6',
    rotationOffset: Math.PI / 2, originX: 0.5, originY: 0.95,
  },
};

// Vertical drop of the gun pivot below the player's container origin (hand position)
const GUN_Y_OFFSET = 8;

// ─── Grenade constants ─────────────────────────────────────────────────────
const GRENADE_FUSE     = 3000;  // ms until explosion
const GRENADE_RADIUS   = 140;   // AOE radius in pixels
const GRENADE_DAMAGE   = 80;    // max damage (falls off with distance)
const GRENADE_COOLDOWN = 2000;  // ms between throws

// ─── Supply definitions ────────────────────────────────────────────────────

type SupplyType = 'damage' | 'firerate' | 'health' | 'maxhealth' | 'triplejump' | 'ammo';
const SUPPLY_DEFS: Record<SupplyType, { color: number; label: string; symbol: string }> = {
  damage:     { color: 0xff4455, label: 'DMG+',  symbol: '★'  },
  firerate:   { color: 0xffaa00, label: 'SPD+',  symbol: '⚡'  },
  health:     { color: 0x00ff88, label: 'HP+',   symbol: '+'  },
  maxhealth:  { color: 0x00ccff, label: 'MAX+',  symbol: '▲'  },
  triplejump: { color: 0xcc44ff, label: '3JMP',  symbol: '∧∧' },
  ammo:       { color: 0xddaa44, label: 'AMMO',  symbol: '▣'  },
};
const SUPPLY_TYPES = Object.keys(SUPPLY_DEFS) as SupplyType[];

// ─── Interfaces ────────────────────────────────────────────────────────────

interface Bullet extends Phaser.GameObjects.Rectangle { damage: number; shooterId?: 1 | 2; }

type EnemyType = 'normal' | 'ogre' | 'berserker' | 'boss';

interface Enemy extends Phaser.GameObjects.Container {
  hp: number; maxHp: number;
  hpBar: Phaser.GameObjects.Rectangle;
  body: Phaser.Physics.Arcade.Body;
  isDead: boolean; moveTimer: number;
  sprite: Phaser.GameObjects.Sprite;
  enemyType: EnemyType;
  baseTint: number;
  enemyColliders: Phaser.Physics.Arcade.Collider[];
  droppingThrough: boolean;
  lastDropTime: number;
  // berserker-specific
  isCharging: boolean;
  chargeTimer: number;
  chargeCooldown: number;
  // grapple stun
  stunUntil: number;
  // boss shockwave ability
  bossShockCd: number;
}

interface GrenadeData {
  circle:    Phaser.GameObjects.Arc;
  body:      Phaser.Physics.Arcade.Body;
  countText: Phaser.GameObjects.Text;
  birthTime: number;
  lastCount: number;
  colliders: Phaser.Physics.Arcade.Collider[];
}

interface Supply extends Phaser.GameObjects.Container {
  supplyType: SupplyType;
  collected: boolean;
}

const PLAYER_RADIUS = 20;
const ENEMY_RADIUS  = 20;
const SUPPLY_RADIUS = 14;
/** Kill zone below stage — deep enough to grapple under main platform */
const VOID_KILL_Y = 600;

// ─── Brawlhalla-style movement constants ───────────────────────────────────
const BASE_GRAVITY_Y         = 800;
const FAST_FALL_GRAVITY_MULT = 2.5;
const FAST_FALL_MAX_VY       = 1200;
const AIR_FRICTION           = 0.92;
const WALK_SPEED             = 260;
const WALL_SLIDE_SPEED       = 100;
const WALL_JUMP_VX           = 420;
const WALL_JUMP_VY           = -550;
const BRAWL_CAM_ZOOM_MIN     = 0.85;
const BRAWL_CAM_ZOOM_MAX     = 1.1;

// ─── Weapon weight: speed multiplier per weapon ────────────────────────────
const WEAPON_SPEED_MULT: Record<string, number> = {
  pistol: 1.05, smg: 1.0, ak: 0.92, sniper: 0.85, shotgun: 0.92,
  knife: 1.05, axe: 0.90, hammer: 0.85,
};

// Trim long sounds — play only first N seconds via Phaser markers
const SOUND_TRIM: Record<string, number> = {
  'sfx-player-damage': 0.8,   // grunt only (file ~30s)
  'sfx-gun-smg':       0.15,   // short burst (file ~2s, rapid fire)
  'sfx-gun-ak':       0.12,   // short burst (file ~4s)
  'sfx-melee-hit':    0.45,   // hit impact (file has long body-fall)
  'sfx-boss-shockwave': 0.55,
};
const CHAR_SCALE    = 0.9;   // scale for 256×256 character frames
// Origin Y puts character body-centre on the Container origin (calc: 1432/2048)
const CHAR_ORIGIN_Y = 0.699;

// ─── Scene ─────────────────────────────────────────────────────────────────

export class GameScene extends Phaser.Scene {

  // selected champion (passed from LoadoutScene/ChampionSelectScene or defaulted)
  private champSpriteKey = 'char1';
  private champBodyTint  = 0x88aaff;
  private champEyeColor  = 0x00ccff;
  private champId        = 'wraith';

  // ── Loadout (from LoadoutScene) ───────────────────────────────────────────
  private primaryWeapon: WeaponKey = 'ak';
  private sidearmWeapon: WeaponKey = 'pistol';

  // ── Per-champion ability state ─────────────────────────────────────────────
  // PHANTOM — ghost mode
  private isGhostMode    = false;
  private ghostTimer:    Phaser.Time.TimerEvent | null = null;
  private phaseTimer:    Phaser.Time.TimerEvent | null = null;
  private ghostAura:     Phaser.GameObjects.Arc | null = null;
  // TITAN — rockets (reuse rockets as a physics group)
  private rockets!:      Phaser.Physics.Arcade.Group;
  // VIPER — laser cooldown flag
  private laserActive   = false;

  // player
  private player!: Phaser.GameObjects.Container;
  private playerBody!: Phaser.Physics.Arcade.Body;
  private playerSprite!: Phaser.GameObjects.Sprite;
  private playerGun!: Phaser.GameObjects.Image;
  private facingRight = true;

  // PvP: player 2
  private player2: Phaser.GameObjects.Container | null = null;
  private player2Body: Phaser.Physics.Arcade.Body | null = null;
  private player2Sprite: Phaser.GameObjects.Sprite | null = null;
  private player2Gun: Phaser.GameObjects.Image | null = null;
  private player2FacingRight = false;
  private p2Stats = { health: 100, maxHealth: 100 };
  private p2Kills = 0;
  private p2LastFired = -9999;
  private p2RespawnAt = 0;
  private p1Kills = 0;
  private p1RespawnAt = 0;
  private pvpWinKills = 3;
  private p2Keys!: { up: Phaser.Input.Keyboard.Key; left: Phaser.Input.Keyboard.Key; right: Phaser.Input.Keyboard.Key; shoot: Phaser.Input.Keyboard.Key };

  // slide / dash
  private isSliding       = false;
  private slideDir        = 0;
  private lastSlideTime   = -9999;
  private lastLeftTapTime = -9999;
  private lastRightTapTime = -9999;
  private readonly SLIDE_SPEED    = 930;   // noticeably faster than 260 walk
  private readonly SLIDE_DURATION = 300;   // short & punchy
  private readonly SLIDE_COOLDOWN = 800;

  // physics groups
  private groundGroup!:    Phaser.Physics.Arcade.StaticGroup;
  private platformGroup!:  Phaser.Physics.Arcade.StaticGroup;
  private bullets!:        Phaser.Physics.Arcade.Group;
  private enemies!:        Phaser.Physics.Arcade.Group;
  private suppliesGroup!:  Phaser.GameObjects.Group;

  // grenades
  private grenades:         GrenadeData[] = [];
  private grenadeKey!:      Phaser.Input.Keyboard.Key;
  private lastGrenadeTime = -9999;

  // pause
  private isPaused         = false;
  private escKey!:           Phaser.Input.Keyboard.Key;
  private pauseOverlay:      Phaser.GameObjects.Container | null = null;

  // juice / feel
  private lastDustTime       = 0;
  private wasOnGround        = true;
  private lastLandVy         = 0;
  private isSlowMo           = false;
  private recoilState        = { offset: 0 };
  private lastAfterimageTime = 0;
  private damageVignette!:   Phaser.GameObjects.Graphics;

  // ── Platforming feel ──────────────────────────────────────────────────────
  private coyoteTimer               = -9999;  // last time player was grounded
  private readonly COYOTE_DURATION  = 120;    // ms after leaving edge to still jump
  private jumpBufferTimer           = -9999;  // last time jump was pressed
  private readonly JUMP_BUFFER_DURATION = 150; // ms before landing that still jumps

  // ── Brawlhalla-style movement state ──────────────────────────────────────
  private isFastFalling  = false;
  private isWallSliding  = false;
  private wallSlideDir   = 0;   // 1 = right wall, -1 = left wall
  private cameraTarget!: Phaser.GameObjects.Rectangle;

  // ── Grappling hook state (Advanced Physics Hook) ─────────────────────────
  private isGrappling        = false;
  private grappleLine:       Phaser.GameObjects.Graphics | null = null;
  private grappleTarget      = { x: 0, y: 0 };
  private grappleTargetEnemy: Enemy | null = null;
  private grappleProgress    = 0;
  private grappleRopeLength  = 0;
  private grappleVelX        = 0;
  private grappleVelY        = 0;
  private readonly GRAPPLE_SPEED       = 1200;
  private readonly GRAPPLE_MAX_DIST    = 500;
  private readonly GRAPPLE_COOLDOWN   = 800;
  private readonly GRAPPLE_SPRING_K    = 0.35;
  private readonly GRAPPLE_DAMPING    = 0.88;
  private readonly GRAPPLE_SWING_FORCE = 420;
  private readonly GRAPPLE_ENEMY_PULL  = 380;
  private readonly GRAPPLE_STUN_MS    = 700;
  private lastGrappleTime    = -9999;
  /** True when hook latched to terrain (Tarzan swing toward ledge) */
  private grappleTarzan      = false;

  // ── Wall-Walking (Sticky Terrain) ──────────────────────────────────────
  private isWallWalking     = false;
  private wallWalkDir       = 0;  // 1 = right wall, -1 = left wall
  private wallWalkTimer     = 0;
  private readonly WALL_WALK_DURATION = 600;  // ms of wall-run before detaching
  private readonly WALL_WALK_SPEED    = 200;  // vertical speed during wall-run

  // ── Ghosting after-image ─────────────────────────────────────────────────
  private lastGhostTime     = 0;
  private readonly GHOST_INTERVAL = 50;

  // ── Hit pause (Dead Cells-style) ──────────────────────────────────────────
  private isHitPausing = false;

  // ── Kill streak ───────────────────────────────────────────────────────────
  private killStreak    = 0;
  private lastKillTime  = -9999;
  private readonly STREAK_WINDOW = 3500; // ms window for consecutive kills

  // ── Superpower: OVERDRIVE ──────────────────────────────────────────────────
  private powerCharge          = 0;
  private readonly MAX_POWER   = 100;
  private isOverdrive          = false;
  private overdriveTimer:       Phaser.Time.TimerEvent | null = null;
  private ultimateKey!:         Phaser.Input.Keyboard.Key;
  private powerBarFill!:        Phaser.GameObjects.Rectangle;
  private powerReadyText!:      Phaser.GameObjects.Text;
  private playerAura:           Phaser.GameObjects.Arc | null = null;
  private playerAuraOuter:      Phaser.GameObjects.Arc | null = null;

  // player customization (read from localStorage set by StartScene)
  private gunTint          = 0xffffff;
  private useAltGun        = false;
  private playerEyeGlow!:  Phaser.GameObjects.Arc;

  // input
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'up'|'left'|'right'|'down', Phaser.Input.Keyboard.Key>;
  private weaponKeys!: Record<string, Phaser.Input.Keyboard.Key>;

  // player stats
  private stats = {
    health:          100,
    maxHealth:       100,
    damageMulti:     1.0,
    fireRateMulti:   1.0,
    maxJumps:        3,
    buffs:           [] as SupplyType[],
    invincibleUntil: 0,   // timestamp; contact damage blocked until this time
  };
  private jumpCount       = 0;
  private droppingThrough = false;

  // weapon
  private currentWeapon: WeaponKey = 'pistol';
  private lastFired = 0;

  // ── Melee ─────────────────────────────────────────────────────────────────
  private isMeleeMode      = false;
  private currentMelee: MeleeKey = 'hammer';
  private lastMeleeTime    = -9999;
  private isMeleeSwinging  = false;
  private meleeKey6!:       Phaser.Input.Keyboard.Key;

  // ammo — mag + reserve system
  private readonly MAG_SIZE:    Record<WeaponKey, number> = { pistol: 8,  smg: 25, ak: 20, sniper: 5, shotgun: 6  };
  private readonly MAX_RESERVE: Record<WeaponKey, number> = { pistol: 24, smg: 75, ak: 60, sniper: 15, shotgun: 18 };
  private magAmmo:     Record<WeaponKey, number> = { pistol: 8,  smg: 25, ak: 20, sniper: 5,  shotgun: 6  };
  private reserveAmmo: Record<WeaponKey, number> = { pistol: 24, smg: 75, ak: 60, sniper: 15, shotgun: 18 };
  private isReloading   = false;
  private reloadTween:  Phaser.Tweens.Tween | null = null;
  private reloadTimer:  Phaser.Time.TimerEvent | null = null;
  private reloadKey!:   Phaser.Input.Keyboard.Key;
  private reloadShadow!: Phaser.GameObjects.Image;

  // ammo HUD
  private ammoCountText!:   Phaser.GameObjects.Text;
  private reloadBarBg!:     Phaser.GameObjects.Rectangle;
  private reloadBarFill!:   Phaser.GameObjects.Rectangle;
  private reloadLabel!:     Phaser.GameObjects.Text;

  // wave
  private wave              = 1;
  private waveKills         = 0;
  private killsPerWave      = 5;
  private enemySpawnTimer   = 0;
  private enemySpawnInterval = 3000;
  private score = 0;
  private kills = 0;
  private runMeleeKills    = 0;
  private runOverdriveUsed = false;
  private runGrenadeKills  = 0;
  private runBossKills     = 0;

  // supply spawning
  private supplySpawnTimer    = 0;
  private supplySpawnInterval = 10000;

  // platform spawn points (x, y) for supplies — matches Brawlhalla-style layout
  private readonly platformPoints = [
    { x: 500, y: 500 }, { x: 700, y: 500 }, { x: 250, y: 380 },
    { x: 600, y: 360 }, { x: 950, y: 380 }, { x: 400, y: 240 },
    { x: 800, y: 240 }, { x: 600, y: 130 }, { x: 80, y: 320 },
    { x: 1120, y: 320 },
  ];

  // UI elements
  private healthBar!:   Phaser.GameObjects.Rectangle;
  /** Horde-only: boss shockwave telegraph under HP */
  private bossShockWarnBg!:   Phaser.GameObjects.Rectangle;
  private bossShockWarnFill!: Phaser.GameObjects.Rectangle;
  private bossShockWarnTxt!:  Phaser.GameObjects.Text;
  private scoreText!:   Phaser.GameObjects.Text;
  private killsText!:   Phaser.GameObjects.Text;
  private waveText!:    Phaser.GameObjects.Text;
  private pvpScoreText!: Phaser.GameObjects.Text;
  private weaponText!:  Phaser.GameObjects.Text;
  private ammoText!:    Phaser.GameObjects.Text;
  private waveAnnounce!: Phaser.GameObjects.Text;
  private crosshair!:   Phaser.GameObjects.Graphics;

  // stats panel
  private statsPanel!:     Phaser.GameObjects.Container;
  private statsLines:      Phaser.GameObjects.Text[] = [];
  private buffIcons:       Phaser.GameObjects.Text[] = [];

  private readonly GAME_W = 1200;
  private readonly GAME_H = 600;

  // VFX budget — keeps particle count bounded so the game never crashes long-term
  private vfxCount    = 0;
  private readonly MAX_VFX = 100;
  private lastDustSpawnTime = 0;
  private lastCasingTime    = 0;

  constructor() { super({ key: 'GameScene' }); }

  // ── Lifecycle ──────────────────────────────────────────────────────────────

  private gameMode: 'hardcore' | 'pvp' = 'hardcore';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  init(data: any): void {
    if (data?.mode === 'pvp') this.gameMode = 'pvp';
    if (data?.spriteKey)      this.champSpriteKey = data.spriteKey;
    if (data?.bodyTint)       this.champBodyTint  = data.bodyTint;
    if (data?.eyeColor)       this.champEyeColor  = data.eyeColor;
    if (data?.championId)     this.champId        = data.championId;
    if (data?.primaryWeapon)  this.primaryWeapon  = data.primaryWeapon as WeaponKey;
    if (data?.sidearmWeapon)  this.sidearmWeapon  = data.sidearmWeapon as WeaponKey;
    if (data?.meleeWeapon)    this.currentMelee   = data.meleeWeapon   as MeleeKey;
  }

  shutdown(): void {
    // Kill every tween and timer so no callback fires on a destroyed object
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.input.mouse?.releasePointerLock();
  }

  preload(): void {
    this.load.image('gun-pistol',       'assets/weapons/PNG/pistol.png');
    this.load.image('gun-smg',          'assets/weapons/PNG/smg.png');
    this.load.image('gun-ak',           'assets/weapons/PNG/assaultrifle.png');
    this.load.image('gun-sniper',       'assets/weapons/PNG/sniper.png');
    this.load.image('gun-shotgun',      'assets/weapons/PNG/shotgun.png');
    this.load.image('gun-pistol-alt',   'assets/weapons/PNG/pistol2.png');
    this.load.image('gun-smg-alt',      'assets/weapons/PNG/smg2.png');
    this.load.image('gun-ak-alt',       'assets/weapons/PNG/assaultrifle2.png');
    this.load.image('gun-sniper-alt',   'assets/weapons/PNG/sniper2.png');
    this.load.image('gun-shotgun-alt',  'assets/weapons/PNG/shotgun2.png');
    this.load.image('ammobox',          'assets/weapons/PNG/ammobox.png');
    this.load.image('grenade',          'assets/weapons/PNG/grenade.png');
    this.load.image('rocket',           'assets/weapons/PNG/large_bullet.png');
    this.load.image('melee-knife',  'assets/weapons/melee/shuriken.png');
    this.load.image('melee-axe',    'assets/weapons/melee/axe.png');
    this.load.image('melee-hammer', 'assets/weapons/melee/hammer.png');

    // Character animation frames (256×256 PNG per frame)
    const ANIM_COUNTS: Record<string, number> = {
      idle: 6, walk: 8, jumpStart: 2, jumpEnd: 3, fall: 5, hit: 3, death: 10, roll: 5,
    };
    for (const [anim, count] of Object.entries(ANIM_COUNTS)) {
      for (let i = 0; i < count; i++) {
        // Legacy key — kept so any cached references still work
        this.load.image(`char-${anim}-${i}`,   `assets/chars/player/${anim}/${anim}_${i}.png`);
        // All 4 playable champion sprite sets (flat folder layout like enemies)
        for (const cn of ['char1', 'char2', 'char3', 'char4']) {
          this.load.image(`${cn}-${anim}-${i}`, `assets/chars/${cn}/${anim}_${i}.png`);
        }
        this.load.image(`enemy-${anim}-${i}`,  `assets/chars/enemy/${anim}_${i}.png`);
        this.load.image(`enemy2-${anim}-${i}`, `assets/chars/enemy2/${anim}_${i}.png`);
        this.load.image(`enemy4-${anim}-${i}`, `assets/chars/enemy4/${anim}_${i}.png`);
      }
    }
  }

  create(): void {
    this.resetStats();
    this.createCharacterAnimations();
    this.createBackground();
    this.createPlatforms();
    this.createPlayer();
    if (this.gameMode === 'pvp') {
      this.createPlayer2();
      this.player.x = 300;
      this.player2!.x = this.GAME_W * 2 - 300;
    }
    this.createBullets();
    this.createRockets();
    this.createEnemies();
    this.createSupplies();
    this.createUI();
    this.updatePowerBarUI();
    this.createStatsPanel();
    this.createCrosshair();
    this.setupInput();
    this.setupColliders();
    this.setupCamera();

    if (this.gameMode === 'hardcore') {
      this.spawnEnemy();
      this.spawnEnemy();
      this.spawnSupply();
    } else {
      this.updatePvPHUD();
    }

    this.cameras.main.fadeIn(400, 0, 0, 0);
  }

  private resetStats(): void {
    // ── Pause / overlay ──
    // physics.resume() is safe to call even if not paused
    this.physics?.resume();
    this.isPaused    = false;
    this.pauseOverlay?.destroy();
    this.pauseOverlay = null;

    // ── Grenades (stale refs from previous run) ──
    this.grenades = [];

    // ── Slide / movement timers ──
    // time.now resets to ~0 on scene.restart(), so large positive values from
    // the previous run would make cooldowns fire incorrectly.
    this.isSliding        = false;
    this.slideDir         = 0;
    this.lastSlideTime    = -9999;
    this.lastLeftTapTime  = -9999;
    this.lastRightTapTime = -9999;
    this.lastGrenadeTime  = -9999;
    this.lastDustTime     = 0;
    this.wasOnGround      = true;
    this.lastLandVy       = 0;
    this.isSlowMo         = false;
    this.recoilState      = { offset: 0 };
    this.physics?.world && (this.physics.world.timeScale = 1);

    // ── Platforming / feel ──
    this.coyoteTimer      = -9999;
    this.jumpBufferTimer  = -9999;
    this.isHitPausing     = false;
    this.killStreak       = 0;
    this.lastKillTime     = -9999;
    this.isFastFalling    = false;
    this.isWallSliding    = false;
    this.wallSlideDir     = 0;
    this.isGrappling      = false;
    this.grappleTargetEnemy = null;
    this.grappleLine?.destroy();
    this.grappleLine      = null;
    this.lastGrappleTime   = -9999;
    this.grappleTarzan     = false;
    this.isWallWalking     = false;
    this.wallWalkDir       = 0;
    this.wallWalkTimer     = 0;

    // ── Overdrive ──
    this.powerCharge      = 0;
    this.isOverdrive      = false;
    this.overdriveTimer?.remove(false);
    this.overdriveTimer   = null;
    this.playerAura       = null;
    this.playerAuraOuter  = null;

    // ── Ghost mode (Phantom) ──
    this.isGhostMode = false;
    this.phaseTimer?.remove(false);
    this.phaseTimer  = null;
    this.ghostTimer?.remove(false);
    this.ghostTimer  = null;
    this.ghostAura?.destroy();
    this.ghostAura   = null;

    // ── Laser (Viper) ──
    this.laserActive = false;

    // ── VFX budget / rate-limit timers ──
    // time.now resets to ~0 on scene.restart(); large stale values would block
    // all effects for up to 45 s in the new session.
    this.vfxCount         = 0;
    this.lastDustSpawnTime = 0;
    this.lastCasingTime    = 0;
    this.lastAfterimageTime = 0;

    // ── Reload refs (already killed by shutdown/tweens.killAll, null them out) ──
    this.reloadTween = null;
    this.reloadTimer = null;

    // ── Player customization (read fresh each restart) ──
    const prefs        = this.readCustomization();
    this.gunTint       = prefs.weaponTint;
    this.useAltGun     = prefs.useAltGun;
    // Start with the loadout primary weapon
    this.currentWeapon = this.primaryWeapon;

    // ── Player stats ──
    this.stats = {
      health: 100, maxHealth: 100,
      damageMulti: 1.0, fireRateMulti: 1.0,
      maxJumps: 3, buffs: [],
      invincibleUntil: 0,
    };
    this.jumpCount = 0; this.droppingThrough = false;
    this.wave = 1; this.waveKills = 0; this.killsPerWave = 5;
    this.enemySpawnTimer = 0; this.enemySpawnInterval = 3000;
    this.score = 0; this.kills = 0;
    this.runMeleeKills = 0; this.runOverdriveUsed = false; this.runGrenadeKills = 0; this.runBossKills = 0;
    this.supplySpawnTimer = 0;
    this.lastFired = 0;
    this.facingRight  = true;
    this.isReloading     = false;
    this.magAmmo         = { pistol: 8,  smg: 25, ak: 20, sniper: 5,  shotgun: 6  };
    this.reserveAmmo     = { pistol: 24, smg: 75, ak: 60, sniper: 15, shotgun: 18 };
    this.isMeleeMode     = false;
    this.lastMeleeTime   = -9999;
    this.isMeleeSwinging = false;
  }

  // ── Customization helpers ──────────────────────────────────────────────────

  private readCustomization(): {
    bodyColor: number; eyeColor: number; weaponTint: number;
    useAltGun: boolean; startWeapon: string;
  } {
    const BODY  = [0x88aaff, 0xff8855, 0x55dd88, 0xff55aa, 0xffee44, 0xaa55ff, 0xffffff, 0x44ccff];
    const EYE   = [0xff2200, 0x00ffaa, 0xffcc00, 0xff00ff, 0x00ccff, 0xffffff];
    const TINTS = [0xffffff, 0xffcc00, 0xff3333, 0x33aaff, 0x33ff88, 0xff55cc, 0x888888, 0xff6600];
    const WKEYS = ['pistol', 'smg', 'ak', 'sniper', 'shotgun'];
    try {
      const bi  = Phaser.Math.Clamp(parseInt(localStorage.getItem('sa_body')    ?? '0') || 0, 0, BODY.length  - 1);
      const ei  = Phaser.Math.Clamp(parseInt(localStorage.getItem('sa_eye')     ?? '0') || 0, 0, EYE.length   - 1);
      const ti  = Phaser.Math.Clamp(parseInt(localStorage.getItem('sa_weptint') ?? '0') || 0, 0, TINTS.length - 1);
      const alt = localStorage.getItem('sa_altgun') === '1';
      const sw  = localStorage.getItem('sa_wep') ?? 'pistol';
      return {
        bodyColor:   BODY[bi],
        eyeColor:    EYE[ei],
        weaponTint:  TINTS[ti],
        useAltGun:   alt,
        startWeapon: WKEYS.includes(sw) ? sw : 'pistol',
      };
    } catch (_) {
      return { bodyColor: 0x88aaff, eyeColor: 0xff2200, weaponTint: 0xffffff, useAltGun: false, startWeapon: 'pistol' };
    }
  }

  private weaponSprite(wk: WeaponKey): string {
    return this.useAltGun ? BASE_WEAPONS[wk].altSprite : BASE_WEAPONS[wk].sprite;
  }

  // ── Background ─────────────────────────────────────────────────────────────

  private createBackground(): void {
    this.add.rectangle(this.GAME_W, this.GAME_H / 2, this.GAME_W * 2, this.GAME_H, 0x1a1a2e).setScrollFactor(0.1);
    for (let i = 0; i < 20; i++) {
      const bx = Phaser.Math.Between(0, this.GAME_W * 2);
      const bh = Phaser.Math.Between(80, 250);
      const bw = Phaser.Math.Between(40, 100);
      this.add.rectangle(bx, this.GAME_H - bh / 2, bw, bh, 0x16213e).setScrollFactor(0.3);
      for (let wy = 20; wy < bh; wy += 25) {
        for (let wx = 10; wx < bw - 10; wx += 18) {
          this.add.rectangle(bx - bw / 2 + wx, this.GAME_H - bh + wy, 8, 10,
            Math.random() > 0.5 ? 0xffd700 : 0x0f3460).setScrollFactor(0.3);
        }
      }
    }
    for (let i = 0; i < 80; i++) {
      this.add.circle(
        Phaser.Math.Between(0, this.GAME_W * 2), Phaser.Math.Between(0, this.GAME_H * 0.6),
        Phaser.Math.FloatBetween(0.5, 2), 0xffffff, Phaser.Math.FloatBetween(0.3, 1)
      ).setScrollFactor(0.05);
    }

    // ── Ambient floating embers / dust ─────────────────────────────────────
    const emberColors = [0xff8833, 0xffcc44, 0xff4422, 0xdddddd, 0xaaaaff];
    for (let i = 0; i < 28; i++) {
      const startX = Phaser.Math.Between(0, this.GAME_W * 2);
      const startY = Phaser.Math.Between(80, this.GAME_H - 60);
      const color  = emberColors[i % emberColors.length];
      const ember  = this.add.circle(startX, startY,
        Phaser.Math.FloatBetween(1, 2.5), color,
        Phaser.Math.FloatBetween(0.1, 0.35),
      ).setScrollFactor(Phaser.Math.FloatBetween(0.15, 0.45)).setDepth(1);

      this.tweens.add({
        targets:     ember,
        y:           startY - Phaser.Math.Between(55, 130),
        x:           startX + Phaser.Math.Between(-40, 40),
        alpha:       0,
        duration:    Phaser.Math.Between(2800, 5500),
        delay:       Phaser.Math.Between(0, 4000),
        ease:        'Sine.easeInOut',
        repeat:      -1,
        repeatDelay: Phaser.Math.Between(300, 1800),
        onRepeat:    () => {
          ember.setPosition(
            Phaser.Math.Between(0, this.GAME_W * 2),
            Phaser.Math.Between(80, this.GAME_H - 60),
          ).setAlpha(Phaser.Math.FloatBetween(0.1, 0.35));
        },
      });
    }
  }

  // ── Platforms ──────────────────────────────────────────────────────────────

  private createPlatforms(): void {
    this.groundGroup   = this.physics.add.staticGroup();
    this.platformGroup = this.physics.add.staticGroup();

    // Brawlhalla-style: NO solid ground — all platforms are floating & one-way.
    // A main stage platform sits near the bottom; you can fall off the edges.
    const STAGE: Array<{ x: number; y: number; w: number; main?: boolean }> = [
      // Main stage (wide central platform)
      { x: 600,  y: 520, w: 2000, main: true },
      // Mid-tier platforms
      { x: 250,  y: 400, w: 180 }, { x: 600,  y: 380, w: 200 }, { x: 950,  y: 400, w: 180 },
      // Upper platforms
      { x: 400,  y: 260, w: 160 }, { x: 800,  y: 260, w: 160 },
      // Top platform
      { x: 600,  y: 150, w: 140 },
      // Side ledges (narrow, reward risky play)
      { x: 80,   y: 340, w: 100 }, { x: 1120, y: 340, w: 100 },
    ];

    STAGE.forEach(p => {
      const thickness = p.main ? 20 : 14;
      const plat = this.add.rectangle(p.x, p.y, p.w, thickness, 0x16213e);
      if (p.main) plat.setData('isMain', true);
      this.physics.add.existing(plat, true);
      this.platformGroup.add(plat);
      // Accent stripe
      const stripeColor = p.main ? 0xe94560 : 0x4a6fa5;
      this.add.rectangle(p.x, p.y - thickness / 2 - 1, p.w, 3, stripeColor);
    });
  }

  // ── Player ─────────────────────────────────────────────────────────────────

  private createPlayer(): void {
    const prefs = this.readCustomization();
    // Champion tint/eye override if selected from champion select
    const bodyTint = this.champBodyTint || prefs.bodyColor;
    const eyeColor = this.champEyeColor || prefs.eyeColor;
    const spKey    = this.champSpriteKey;

    this.player = this.add.container(500, 400);
    this.playerSprite = this.add.sprite(0, 0, `${spKey}-idle-0`);
    this.playerSprite.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(CHAR_SCALE);
    this.playerSprite.setTint(bodyTint);

    // Eye glow — (0.699 - 0.18) * 256 * CHAR_SCALE above the anchor = ~119px
    this.playerEyeGlow = this.add.circle(0, -119, 4, eyeColor, 0.88).setDepth(1);
    this.tweens.add({
      targets: this.playerEyeGlow,
      alpha:   0.22, yoyo: true, repeat: -1, duration: 1400, ease: 'Sine.easeInOut',
    });
    this.player.add(this.playerEyeGlow);

    const w = BASE_WEAPONS[this.currentWeapon];
    this.playerGun = this.add.image(PLAYER_RADIUS, 0, this.weaponSprite(this.currentWeapon));
    this.playerGun.setOrigin(0.1, 0.5).setScale(w.gunScale);
    this.playerGun.setTint(this.gunTint);

    // Second copy of the gun sprite used as a dark overlay during reload
    this.reloadShadow = this.add.image(PLAYER_RADIUS, 0, this.weaponSprite(this.currentWeapon));
    this.reloadShadow.setOrigin(0.1, 0.5).setScale(w.gunScale);
    this.reloadShadow.setTint(0x112244).setAlpha(0.82).setVisible(false);

    this.player.add([this.playerSprite, this.playerGun, this.reloadShadow]);

    this.physics.add.existing(this.player);
    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setCircle(PLAYER_RADIUS, -PLAYER_RADIUS, -2);
    this.playerBody.setGravityY(BASE_GRAVITY_Y);
    this.playerBody.setMaxVelocity(WALK_SPEED + 20, 900);
    this.playerBody.setCollideWorldBounds(false);
  }

  private createPlayer2(): void {
    const p2 = this.add.container(this.GAME_W * 2 - 300, 400);
    const spr = this.add.sprite(0, 0, 'char2-idle-0');
    spr.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(CHAR_SCALE);
    spr.setTint(0xff6655); // distinct red/orange
    const gun = this.add.image(PLAYER_RADIUS, 0, this.weaponSprite('pistol'));
    const w = BASE_WEAPONS.pistol;
    gun.setOrigin(0.1, 0.5).setScale(w.gunScale).setTint(0xff4444);
    p2.add([spr, gun]);
    this.physics.add.existing(p2);
    const body = p2.body as Phaser.Physics.Arcade.Body;
    body.setCircle(PLAYER_RADIUS, -PLAYER_RADIUS, -2);
    body.setGravityY(BASE_GRAVITY_Y);
    body.setMaxVelocity(WALK_SPEED + 20, 900);
    body.setCollideWorldBounds(false);
    this.player2 = p2;
    this.player2Body = body;
    this.player2Sprite = spr;
    this.player2Gun = gun;
  }

  // ── Character animations ──────────────────────────────────────────────────

  private createCharacterAnimations(): void {
    const COUNTS: Record<string, number> = {
      idle: 6, walk: 8, jumpStart: 2, jumpEnd: 3, fall: 5, hit: 3, death: 10, roll: 5,
    };
    const RATES: Record<string, number> = {
      idle: 8, walk: 10, jumpStart: 12, jumpEnd: 10, fall: 10, hit: 16, death: 10, roll: 16,
    };
    const REPEAT: Record<string, number> = {
      idle: -1, walk: -1, jumpStart: 0, jumpEnd: 0, fall: -1, hit: 0, death: 0, roll: 0,
    };

    for (const prefix of ['char', 'char1', 'char2', 'char3', 'char4', 'enemy', 'enemy2', 'enemy4']) {
      for (const [anim, count] of Object.entries(COUNTS)) {
        const key = `${prefix}-${anim}`;
        if (this.anims.exists(key)) continue;
        this.anims.create({
          key,
          frames:    Array.from({ length: count }, (_, i) => ({ key: `${prefix}-${anim}-${i}` })),
          frameRate: RATES[anim],
          repeat:    REPEAT[anim],
        });
      }
    }
  }

  private updatePlayerAnimation(): void {
    const vx = Math.abs(this.playerBody.velocity.x);
    const vy = this.playerBody.velocity.y;
    const onGround = this.playerBody.blocked.down;
    const sp = this.champSpriteKey;

    let key: string;
    if (this.isSliding)              key = `${sp}-roll`;
    else if (this.isWallSliding)     key = `${sp}-fall`;
    else if (!onGround && vy < 0)    key = `${sp}-jumpStart`;
    else if (!onGround && vy >= 0)   key = `${sp}-fall`;
    else if (vx > 20)                key = `${sp}-walk`;
    else                             key = `${sp}-idle`;

    if (this.playerSprite.anims.currentAnim?.key !== key) {
      this.playerSprite.play(key);
    }
    // When wall-sliding, face away from the wall (toward jump direction)
    if (this.isWallSliding) {
      this.playerSprite.setFlipX(this.wallSlideDir > 0);
    } else {
      this.playerSprite.setFlipX(!this.facingRight);
    }
  }

  // ── VFX helpers ────────────────────────────────────────────────────────────

  /** Returns false when the VFX budget is full — caller should skip spawning. */
  private vfxAllowed(slots = 1): boolean {
    return this.vfxCount + slots <= this.MAX_VFX;
  }

  /** Create a short-lived circle that self-destructs and decrements the budget. */
  private vfxCircle(x: number, y: number, r: number, color: number, alpha = 1, depth = 50): Phaser.GameObjects.Arc {
    this.vfxCount++;
    const c = this.add.circle(x, y, r, color, alpha).setDepth(depth);
    return c;
  }

  /** Create a short-lived rectangle that self-destructs and decrements the budget. */
  private vfxRect(x: number, y: number, w: number, h: number, color: number, depth = 50): Phaser.GameObjects.Rectangle {
    this.vfxCount++;
    return this.add.rectangle(x, y, w, h, color).setDepth(depth);
  }

  /** Must be called when a vfxCircle / vfxRect is destroyed. */
  private vfxDone(): void {
    this.vfxCount = Math.max(0, this.vfxCount - 1);
  }

  private playSound(key: string, opts?: { volume?: number; rate?: number }): void {
    try {
      if (!this.cache.audio.exists(key)) return;
      const vol  = opts?.volume ?? 1;
      const rate = opts?.rate ?? 1;
      const trim = SOUND_TRIM[key];
      if (trim != null) {
        this.sound.play(key, { name: 'trim', start: 0, duration: trim, config: { volume: vol, rate } });
      } else {
        this.sound.play(key, { volume: vol, rate });
      }
    } catch { /* ignore */ }
  }

  private enemyAnimPrefix(enemy: Enemy): string {
    if (enemy.enemyType === 'ogre')      return 'enemy2';
    if (enemy.enemyType === 'berserker') return 'enemy4';
    if (enemy.enemyType === 'boss')      return 'enemy2';
    return 'enemy';
  }

  private updateEnemyAnimation(enemy: Enemy): void {
    if (!enemy.sprite || enemy.isDead) return;
    const px = this.enemyAnimPrefix(enemy);
    const current = enemy.sprite.anims.currentAnim?.key ?? '';
    if (current === `${px}-hit` || current === `${px}-death`) return;

    const vx = Math.abs((enemy.body as Phaser.Physics.Arcade.Body).velocity.x);
    const key = vx > 20 ? `${px}-walk` : `${px}-idle`;
    if (current !== key) enemy.sprite.play(key);
    enemy.sprite.setFlipX(this.player.x < enemy.x);
  }

  // ── Bullets ────────────────────────────────────────────────────────────────

  private createBullets(): void {
    this.bullets = this.physics.add.group({ maxSize: 100 });
  }

  private createRockets(): void {
    this.rockets = this.physics.add.group({ maxSize: 12 });
  }

  // ── Enemies ────────────────────────────────────────────────────────────────

  private createEnemies(): void {
    this.enemies = this.physics.add.group();
  }

  // ── Supplies ───────────────────────────────────────────────────────────────

  private createSupplies(): void {
    this.suppliesGroup = this.add.group();
  }

  private spawnSupply(): void {
    const type = SUPPLY_TYPES[Phaser.Math.Between(0, SUPPLY_TYPES.length - 1)];
    const def  = SUPPLY_DEFS[type];
    const pt   = this.platformPoints[Phaser.Math.Between(0, this.platformPoints.length - 1)];

    const container = this.add.container(pt.x, pt.y - 30) as unknown as Supply;
    container.supplyType = type;
    container.collected  = false;

    // Glow ring (same for all types)
    const ring = this.add.circle(0, 0, SUPPLY_RADIUS + 4, def.color, 0.25);

    let visualItems: Phaser.GameObjects.GameObject[];
    if (type === 'ammo') {
      // Use the real ammobox sprite
      const box = this.add.image(0, 0, 'ammobox').setScale(0.32);
      const glow = this.add.circle(0, 0, SUPPLY_RADIUS);
      glow.setStrokeStyle(2, def.color, 0.7);
      visualItems = [ring, box, glow];
    } else {
      const body   = this.add.circle(0, 0, SUPPLY_RADIUS, def.color, 1);
      const outline = this.add.circle(0, 0, SUPPLY_RADIUS);
      outline.setStrokeStyle(2, 0xffffff, 0.6);
      const symbol = this.add.text(0, 0, def.symbol, {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
      }).setOrigin(0.5);
      visualItems = [ring, body, outline, symbol];
    }

    container.add(visualItems);

    // Float animation
    this.tweens.add({
      targets: container, y: container.y - 10, yoyo: true,
      repeat: -1, duration: 900, ease: 'Sine.easeInOut',
    });
    // Pulse ring
    this.tweens.add({
      targets: ring, scale: { from: 1, to: 1.4 }, alpha: { from: 0.25, to: 0 },
      yoyo: false, repeat: -1, duration: 1200,
    });

    // No physics body — tween drives position, proximity check handles pickup
    this.suppliesGroup.add(container);
  }

  // ── UI ─────────────────────────────────────────────────────────────────────

  private createUI(): void {
    const D = 100;
    const W = this.GAME_W;

    // Pause button (top-center)
    const pauseBtnGfx = this.add.graphics().setScrollFactor(0).setDepth(D);
    const drawPauseBtn = (hover: boolean) => {
      pauseBtnGfx.clear();
      pauseBtnGfx.fillStyle(0x000000, hover ? 0.75 : 0.5);
      pauseBtnGfx.fillRoundedRect(W / 2 - 28, 6, 56, 24, 5);
      pauseBtnGfx.lineStyle(1, hover ? 0xffffff : 0x444466, 1);
      pauseBtnGfx.strokeRoundedRect(W / 2 - 28, 6, 56, 24, 5);
    };
    drawPauseBtn(false);
    this.add.text(W / 2, 18, '⏸  ESC', { fontSize: '11px', color: '#555577' })
      .setScrollFactor(0).setDepth(D + 1).setOrigin(0.5);
    const pauseHit = this.add.rectangle(W / 2, 18, 56, 24, 0, 0)
      .setScrollFactor(0).setDepth(D + 2).setInteractive({ cursor: 'pointer' });
    pauseHit.on('pointerover',  () => drawPauseBtn(true));
    pauseHit.on('pointerout',   () => drawPauseBtn(false));
    pauseHit.on('pointerdown',  () => { if (this.stats.health > 0) this.togglePause(); });

    // HP bar
    this.add.rectangle(120, 28, 202, 20, 0x333333).setScrollFactor(0).setDepth(D);
    this.healthBar = this.add.rectangle(120, 28, 200, 18, 0x00e676).setScrollFactor(0).setDepth(D);
    this.add.rectangle(120, 28, 202, 20).setScrollFactor(0).setDepth(D).setStrokeStyle(2, 0xffffff);
    this.add.text(20, 20, 'HP', { fontSize: '14px', color: '#ffffff', fontStyle: 'bold' }).setScrollFactor(0).setDepth(D);

    // Boss shockwave telegraph (horde only — hidden until a boss is charging shock)
    this.bossShockWarnBg = this.add.rectangle(120, 42, 200, 10, 0x1a0518, 0.92)
      .setStrokeStyle(1, 0xaa3366).setScrollFactor(0).setDepth(D).setVisible(false);
    this.bossShockWarnFill = this.add.rectangle(20, 42, 2, 6, 0xff3366, 1)
      .setOrigin(0, 0.5).setScrollFactor(0).setDepth(D + 1).setVisible(false);
    this.bossShockWarnTxt = this.add.text(120, 42, '⚠ BOSS SHOCKWAVE', {
      fontSize: '11px', color: '#ffaaccee', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(D + 2).setOrigin(0.5, 0.5).setVisible(false);

    this.scoreText = this.add.text(20, 52, 'Score: 0', { fontSize: '15px', color: '#ffd700', fontStyle: 'bold' }).setScrollFactor(0).setDepth(D);
    this.killsText = this.add.text(20, 73, 'Kills: 0',  { fontSize: '13px', color: '#ffffff' }).setScrollFactor(0).setDepth(D);
    this.waveText  = this.add.text(20, 92, 'Wave: 1',   { fontSize: '13px', color: '#00ffff' }).setScrollFactor(0).setDepth(D);
    this.pvpScoreText = this.add.text(W / 2, 24, 'P1: 0  |  P2: 0', {
      fontSize: '22px', color: '#ffffff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setScrollFactor(0).setDepth(D).setOrigin(0.5);
    this.pvpScoreText.setVisible(this.gameMode === 'pvp');
    if (this.gameMode === 'pvp') {
      this.scoreText.setVisible(false);
      this.killsText.setVisible(false);
      this.waveText.setVisible(false);
      this.add.text(W / 2, 52, 'P1: WASD + Mouse  |  P2: Arrows + M  |  Right-click: Grapple', {
        fontSize: '11px', color: '#666688',
      }).setScrollFactor(0).setDepth(D).setOrigin(0.5);
    }

    this.weaponText    = this.add.text(W - 18, 18, '', { fontSize: '17px', color: '#ff6600', fontStyle: 'bold', align: 'right' }).setScrollFactor(0).setDepth(D).setOrigin(1, 0);
    this.ammoText      = this.add.text(W - 18, 42, '', { fontSize: '12px', color: '#aaaaaa', align: 'right' }).setScrollFactor(0).setDepth(D).setOrigin(1, 0);
    this.ammoCountText = this.add.text(W - 18, 60, '', { fontSize: '20px', color: '#ffffff', fontStyle: 'bold', align: 'right' }).setScrollFactor(0).setDepth(D).setOrigin(1, 0);

    // Reload bar (hidden until reloading)
    const rbX = W - 158, rbY = 88;
    this.reloadBarBg   = this.add.rectangle(rbX, rbY, 140, 6, 0x333333).setScrollFactor(0).setDepth(D).setOrigin(0, 0.5).setAlpha(0);
    this.reloadBarFill = this.add.rectangle(rbX, rbY, 0, 6, 0xff6600).setScrollFactor(0).setDepth(D).setOrigin(0, 0.5).setAlpha(0);
    this.reloadLabel   = this.add.text(W - 18, 96, '', { fontSize: '11px', color: '#ff6600', align: 'right' }).setScrollFactor(0).setDepth(D).setOrigin(1, 0).setAlpha(0);

    // ── Power / Overdrive bar ────────────────────────────────────────────────
    const PBY = 118;
    this.add.rectangle(120, PBY, 202, 12, 0x110022).setScrollFactor(0).setDepth(D);
    this.powerBarFill = this.add.rectangle(120, PBY, 200, 10, 0x661133)
      .setScrollFactor(0).setDepth(D).setScale(0, 1).setX(20);
    this.add.rectangle(120, PBY, 202, 12).setScrollFactor(0).setDepth(D)
      .setStrokeStyle(1, 0x9955cc);
    this.add.text(20, PBY - 8, 'PWR', {
      fontSize: '13px', color: '#cc77ff', fontStyle: 'bold',
    }).setScrollFactor(0).setDepth(D);
    const powerLabel = this.getPowerLabel();
    this.powerReadyText = this.add.text(120, PBY + 8, `⚡  Q  —  ${powerLabel}  ⚡`, {
      fontSize: '12px', color: '#ffdd00', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(D).setOrigin(0.5, 0).setAlpha(0);

    this.add.text(W / 2, this.GAME_H - 6,
      'WASD  |  W: Jump/WallRun  |  S: FastFall  |  RMB: Grapple  |  Dash  |  1-5  |  R/G/Q  |  Boss: pink bar under HP = shock incoming',
      { fontSize: '9px', color: '#444444' }
    ).setScrollFactor(0).setDepth(D).setOrigin(0.5, 1);

    this.waveAnnounce = this.add.text(W / 2, this.GAME_H / 2, '', {
      fontSize: '48px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 6,
    }).setScrollFactor(0).setDepth(D + 10).setOrigin(0.5).setAlpha(0);

    // Damage edge vignette — 4 red strips around the viewport, normally invisible
    const VD = 495, VT = 28;
    this.damageVignette = this.add.graphics().setScrollFactor(0).setDepth(VD).setAlpha(0);
    this.damageVignette.fillStyle(0xcc0000, 1);
    this.damageVignette.fillRect(0,          0,              W,  VT);             // top
    this.damageVignette.fillRect(0,          this.GAME_H-VT, W,  VT);             // bottom
    this.damageVignette.fillRect(0,          0,              VT, this.GAME_H);    // left
    this.damageVignette.fillRect(W - VT,     0,              VT, this.GAME_H);    // right

    this.updateWeaponUI();
  }

  // ── Stats panel ────────────────────────────────────────────────────────────

  private createStatsPanel(): void {
    const D = 100;
    const panelX = this.GAME_W - 148;
    const panelY = 197; // sits below the ammo / reload-bar HUD
    const pw = 140, ph = 164;

    this.statsPanel = this.add.container(panelX, panelY).setScrollFactor(0).setDepth(D);

    const bg = this.add.rectangle(0, 0, pw, ph, 0x000000, 0.55);
    bg.setStrokeStyle(1, 0x333355);
    const title = this.add.text(0, -(ph / 2) + 12, 'PLAYER STATS', {
      fontSize: '11px', color: '#aaaacc', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.statsPanel.add([bg, title]);
    this.statsLines = [];

    const labels = ['HP', 'DMG', 'SPD', 'JUMPS', 'WAVE', 'BUFFS'];
    labels.forEach((_, i) => {
      const t = this.add.text(-(pw / 2) + 8, -(ph / 2) + 28 + i * 20, '', {
        fontSize: '11px', color: '#cccccc',
      });
      this.statsPanel.add(t);
      this.statsLines.push(t);
    });

    this.updateStatsPanel();
  }

  private updateStatsPanel(): void {
    if (!this.statsLines.length) return;
    const s = this.stats;
    const dmgStr  = s.damageMulti  === 1 ? '1.0x' : `${s.damageMulti.toFixed(1)}x ✓`;
    const spdStr  = s.fireRateMulti === 1 ? '1.0x' : `${s.fireRateMulti.toFixed(1)}x ✓`;
    const jmpStr  = s.maxJumps <= 2 ? '2  (double)' : s.maxJumps === 3 ? '3  (triple)' : `${s.maxJumps}  (quad!)`;
    const buffStr = s.buffs.length === 0 ? 'none' : s.buffs.map(b => SUPPLY_DEFS[b].label).join(' ');
    const lines = [
      `HP:    ${s.health} / ${s.maxHealth}`,
      `DMG:   ${dmgStr}`,
      `SPD:   ${spdStr}`,
      `JUMPS: ${jmpStr}`,
      `WAVE:  ${this.wave}`,
      `BUFFS: ${buffStr}`,
    ];
    const colors = ['#00ff88', '#ff4455', '#ffaa00', '#cc44ff', '#00ccff', '#ffffff'];
    lines.forEach((txt, i) => {
      this.statsLines[i].setText(txt).setColor(colors[i]);
    });
  }

  // ── Crosshair ──────────────────────────────────────────────────────────────

  private createCrosshair(): void {
    this.crosshair = this.add.graphics().setDepth(1000);
    this.drawCrosshairShape(0xffffff);
    this.input.setDefaultCursor('none');
  }

  private drawCrosshairShape(color: number): void {
    this.crosshair.clear();
    this.crosshair.lineStyle(2, color, 1);
    this.crosshair.strokeCircle(0, 0, 10);
    this.crosshair.lineBetween(-18, 0, -6, 0);
    this.crosshair.lineBetween(  6, 0, 18, 0);
    this.crosshair.lineBetween(0, -18, 0, -6);
    this.crosshair.lineBetween(0,   6, 0, 18);
  }

  // ── Input ──────────────────────────────────────────────────────────────────

  private setupInput(): void {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = {
      up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      down:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
    };
    this.reloadKey    = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);
    this.grenadeKey   = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G);
    this.ultimateKey  = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.escKey       = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.weaponKeys = {
      '1': this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
      '2': this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
      '3': this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
      '4': this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR),
      '5': this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FIVE),
    };
    this.meleeKey6 = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SIX);

    // Grapple: right-click fires grappling hook
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) this.fireGrapple();
    });
    // Disable browser context menu so right-click works
    this.input.mouse?.disableContextMenu();

    if (this.gameMode === 'pvp') {
      this.p2Keys = {
        up:    this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
        left:  this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
        shoot: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.M),
      };
    }

    // Scroll wheel cycles only between the two equipped ranged weapons
    this.input.on('wheel',
      (_ptr: unknown, _objs: unknown, _dx: number, deltaY: number) => {
        const order: WeaponKey[] = [this.primaryWeapon, this.sidearmWeapon];
        // If currently in melee mode, scroll exits back to primary
        if (this.isMeleeMode) { this.switchWeapon(this.primaryWeapon); return; }
        const idx  = order.indexOf(this.currentWeapon);
        const next = deltaY > 0
          ? order[(idx + 1) % order.length]
          : order[(idx - 1 + order.length) % order.length];
        this.switchWeapon(next);
      },
    );
  }

  private switchWeapon(wk: WeaponKey): void {
    if (!this.isMeleeMode && wk === this.currentWeapon) return;
    this.playSound('sfx-ui-click', { volume: 0.5 });
    this.cancelMeleeSwing();
    this.cancelReload();
    this.isMeleeMode   = false;
    this.currentWeapon = wk;
    const w   = BASE_WEAPONS[wk];
    const spr = this.weaponSprite(wk);
    this.playerGun.setTexture(spr).setOrigin(0.1, 0.5).setScale(w.gunScale).setTint(this.gunTint);
    this.reloadShadow.setTexture(spr).setScale(w.gunScale);
    this.updateWeaponUI();
    this.updateAmmoHUD();
  }

  // ── Colliders ──────────────────────────────────────────────────────────────

  private setupColliders(): void {
    // No ground collider — Brawlhalla style open edges.
    // All platforms are one-way (land from above, pass through from below).
    this.physics.add.collider(this.player, this.platformGroup, undefined,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (_player: any, plat: any) => {
        const vy = (this.player.body as Phaser.Physics.Arcade.Body).velocity.y;
        const isMain = plat.getData ? plat.getData('isMain') : false;
        if (isMain) return vy >= 0; // main platform: never pass through
        return !this.droppingThrough && vy >= 0;
      }, this);

    this.physics.add.collider(this.enemies, this.platformGroup, undefined,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (eo: any, plat: any) => {
        const vy = (eo.body as Phaser.Physics.Arcade.Body).velocity.y;
        const isMain = plat.getData ? plat.getData('isMain') : false;
        const enemy = eo as unknown as Enemy;
        if (isMain) return vy >= 0;
        return !enemy.droppingThrough && vy >= 0;
      }, this);

    this.physics.add.overlap(
      this.bullets, this.enemies,
      this.onBulletHitEnemy as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback, undefined, this);

    this.physics.add.overlap(
      this.rockets, this.enemies,
      this.onRocketHitEnemy as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback, undefined, this);

    this.physics.add.overlap(
      this.player, this.enemies,
      this.onPlayerHitEnemy as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback, undefined, this);

    if (this.gameMode === 'pvp') {
      this.physics.add.overlap(
        this.bullets, this.player,
        this.onBulletHitPlayer as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback, undefined, this);
      this.physics.add.overlap(
        this.bullets, this.player2!,
        this.onBulletHitPlayer as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback, undefined, this);
      this.physics.add.collider(this.player2!, this.platformGroup, undefined,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (po: any) => (po.body as Phaser.Physics.Arcade.Body).velocity.y >= 0, this);
    }

    // Supply pickup handled via distance check in update loop (no physics body on supplies)
  }

  private updatePvPHUD(): void {
    if (this.pvpScoreText) this.pvpScoreText.setText(`P1: ${this.p1Kills}  |  P2: ${this.p2Kills}`);
  }

  // ── Camera (Dynamic Brawl Camera) ──────────────────────────────────────────

  private setupCamera(): void {
    // Expanded bounds so the camera can follow the player past the visible stage edges
    const PAD = 400;
    this.cameras.main.setBounds(-PAD, -PAD, this.GAME_W * 2 + PAD * 2, this.GAME_H + PAD * 2 + VOID_KILL_Y);
    // Physics world much larger so player can fall off-screen before the death zone kills them
    this.physics.world.setBounds(-600, -600, this.GAME_W * 2 + 1200, this.GAME_H + 1200 + VOID_KILL_Y);

    // Invisible point that the camera actually follows; we lerp it toward
    // the midpoint between the player and the nearest enemy each frame.
    this.cameraTarget = this.add.rectangle(this.player.x, this.player.y, 1, 1, 0, 0);
    this.cameras.main.startFollow(this.cameraTarget, true, 0.08, 0.08);
  }

  /**
   * Brawl camera: track midpoint between player and nearest threat,
   * zoom out when far apart, zoom in when close.
   */
  private updateBrawlCamera(): void {
    // ── Find nearest threat ──
    let nearestX    = this.player.x;
    let nearestY    = this.player.y;
    let nearestDist = Infinity;

    if (this.gameMode === 'pvp' && this.player2) {
      nearestX = this.player2.x;
      nearestY = this.player2.y;
      nearestDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, nearestX, nearestY);
    } else {
      this.enemies.getChildren().forEach(obj => {
        const enemy = obj as unknown as Enemy;
        if (enemy.isDead) return;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestX = enemy.x;
          nearestY = enemy.y;
        }
      });
    }

    // ── Calculate camera target midpoint ──
    let midX: number;
    let midY: number;
    if (nearestDist < 800) {
      midX = (this.player.x + nearestX) / 2;
      midY = (this.player.y + nearestY) / 2;
    } else {
      midX = this.player.x;
      midY = this.player.y;
    }

    // Camera leash: 100px look-ahead in move direction
    const vx = this.playerBody?.velocity.x ?? 0;
    midX += (vx / WALK_SPEED) * 100;
    midY -= 15; // slight upward bias

    // ── Lerp the invisible target toward the midpoint ──
    this.cameraTarget.x = Phaser.Math.Linear(this.cameraTarget.x, midX, 0.06);
    this.cameraTarget.y = Phaser.Math.Linear(this.cameraTarget.y, midY, 0.06);

    // ── Dynamic zoom based on distance to nearest threat ──
    const zoomDist   = Phaser.Math.Clamp(nearestDist, 0, 800);
    const targetZoom = Phaser.Math.Linear(BRAWL_CAM_ZOOM_MAX, BRAWL_CAM_ZOOM_MIN, zoomDist / 800);
    this.cameras.main.zoom = Phaser.Math.Linear(this.cameras.main.zoom, targetZoom, 0.04);
  }

  // ── Update ─────────────────────────────────────────────────────────────────

  override update(time: number, delta: number): void {
    if (Phaser.Input.Keyboard.JustDown(this.escKey) && this.stats.health > 0) this.togglePause();
    this.updateCrosshair();
    if (this.isPaused) return;

    if (this.gameMode === 'pvp') {
      this.handlePvPRespawn(time);
      if (this.p1Kills >= this.pvpWinKills || this.p2Kills >= this.pvpWinKills) return;
    } else if (this.stats.health <= 0) return;

    if (!this.isGrappling && !this.isWallWalking) this.handleMovement();
    this.updateGrapple(delta);
    this.checkFallOffDeath();
    this.updateGhostTrail();
    this.updatePlayerAnimation();
    this.updateGunAim();
    this.handleShooting(time);
    this.handleMeleeAttack(time);
    this.handleWeaponSwitch();
    if (Phaser.Input.Keyboard.JustDown(this.reloadKey) && !this.isOverdrive) this.startReload();
    if (Phaser.Input.Keyboard.JustDown(this.grenadeKey)) this.throwGrenade();
    if (Phaser.Input.Keyboard.JustDown(this.ultimateKey)
        && this.powerCharge >= this.MAX_POWER
        && !this.isOverdrive && !this.isGhostMode && !this.laserActive) {
      this.activateChampionPower();
    }
    this.updateGrenades(time);
    this.updateEnemies(delta);
    this.updateBossShockWarning();
    this.checkSupplyPickups();
    this.updateBrawlCamera();
    this.cleanupBullets();

    if (this.gameMode === 'pvp') {
      this.handleP2Movement();
      this.handleP2Shooting(time);
      this.updateP2Animation();
      this.updateP2GunAim();
    } else {
      this.updateSpawner(delta);
      this.updateSupplySpawner(delta);
    }
  }

  private handlePvPRespawn(time: number): void {
    if (time >= this.p1RespawnAt && this.p1RespawnAt > 0) {
      this.p1RespawnAt = 0;
      this.stats.health = this.stats.maxHealth;
      this.playerBody.enable = true;
      this.player.setAlpha(1);
      this.player.x = 300;
      this.player.y = 400;
      this.updateHealthBar();
    }
    if (time >= this.p2RespawnAt && this.p2RespawnAt > 0) {
      this.p2RespawnAt = 0;
      this.p2Stats.health = this.p2Stats.maxHealth;
      (this.player2!.body as Phaser.Physics.Arcade.Body).enable = true;
      this.player2!.setAlpha(1);
      this.player2!.x = this.GAME_W * 2 - 300;
      this.player2!.y = 400;
    }
  }

  private handleP2Movement(): void {
    if (!this.player2Body || this.p2RespawnAt > 0) return;
    const left  = this.p2Keys.left.isDown;
    const right = this.p2Keys.right.isDown;
    const up    = this.p2Keys.up.isDown;
    if (left)  { this.player2Body.setVelocityX(-260); this.player2FacingRight = false; }
    else if (right) { this.player2Body.setVelocityX(260); this.player2FacingRight = true; }
    else this.player2Body.setVelocityX(this.player2Body.velocity.x * 0.8);
    if (up && this.player2Body.blocked.down) this.player2Body.setVelocityY(-650);
  }

  private updateP2Animation(): void {
    if (!this.player2Sprite || !this.player2Body) return;
    const vx = Math.abs(this.player2Body.velocity.x);
    const vy = this.player2Body.velocity.y;
    const onGround = this.player2Body.blocked.down;
    let key: string;
    if (!onGround && vy < 0)  key = 'char2-jumpStart';
    else if (!onGround && vy >= 0) key = 'char2-fall';
    else if (vx > 20) key = 'char2-walk';
    else key = 'char2-idle';
    if (this.player2Sprite.anims.currentAnim?.key !== key) this.player2Sprite.play(key);
    this.player2Sprite.setFlipX(this.player2FacingRight);
  }

  private updateP2GunAim(): void {
    if (!this.player2Gun) return;
    const angle = this.player2FacingRight ? 0 : Math.PI;
    this.player2Gun.setRotation(angle);
    this.player2Gun.setPosition(this.player2FacingRight ? PLAYER_RADIUS : -PLAYER_RADIUS, 0);
    this.player2Gun.setFlipX(!this.player2FacingRight);
  }

  private handleP2Shooting(time: number): void {
    if (!this.p2Keys.shoot.isDown || this.p2RespawnAt > 0) return;
    const w = BASE_WEAPONS.pistol;
    if (time - this.p2LastFired < w.fireRate) return;
    this.p2LastFired = time;
    const angle = this.player2FacingRight ? 0 : Math.PI;
    const tipDist = w.gunTipDist;
    const bx = this.player2!.x + Math.cos(angle) * tipDist;
    const by = this.player2!.y + GUN_Y_OFFSET + Math.sin(angle) * tipDist;
    const bullet = this.add.rectangle(bx, by, w.bulletSize * 3, w.bulletSize, 0xff4444) as unknown as Bullet;
    bullet.setRotation(angle);
    bullet.damage = w.damage;
    bullet.shooterId = 2;
    this.bullets.add(bullet);
    const body = bullet.body as Phaser.Physics.Arcade.Body;
    body.allowGravity = false;
    body.setVelocity(Math.cos(angle) * w.bulletSpeed, Math.sin(angle) * w.bulletSpeed);
    this.playSound('sfx-gun-pistol', { volume: 0.5 });
  }

  // ── Movement ───────────────────────────────────────────────────────────────

  private handleMovement(): void {
    const onGround    = this.playerBody.blocked.down;
    const onWallLeft  = this.playerBody.blocked.left;
    const onWallRight = this.playerBody.blocked.right;
    const now         = this.time.now;

    // ── Double-tap slide (must be on ground, not already sliding) ──────────
    const justLeft  = Phaser.Input.Keyboard.JustDown(this.wasd.left)  || Phaser.Input.Keyboard.JustDown(this.cursors.left);
    const justRight = Phaser.Input.Keyboard.JustDown(this.wasd.right) || Phaser.Input.Keyboard.JustDown(this.cursors.right);

    if (justLeft) {
      if (onGround && !this.isSliding && now - this.lastLeftTapTime < 400 && now - this.lastSlideTime > this.SLIDE_COOLDOWN) {
        this.startSlide(-1);
      }
      if (!this.isSliding) this.lastLeftTapTime = now;
    }
    if (justRight) {
      if (onGround && !this.isSliding && now - this.lastRightTapTime < 400 && now - this.lastSlideTime > this.SLIDE_COOLDOWN) {
        this.startSlide(1);
      }
      if (!this.isSliding) this.lastRightTapTime = now;
    }

    // ── Slide: ease-in (first 15%) then ease-out (rest) ────────────────────
    if (this.isSliding) {
      const elapsed  = now - this.lastSlideTime;
      const progress = elapsed / this.SLIDE_DURATION;
      if (progress >= 1) {
        this.endSlide();
      } else {
        const speedMult = 1.0 - progress;
        this.playerBody.setVelocityX(this.slideDir * this.SLIDE_SPEED * Math.max(0, speedMult));
        if (now - this.lastAfterimageTime > 55) {
          this.lastAfterimageTime = now;
          this.spawnSlideAfterimage();
        }
      }
      return;
    }

    // ── Input reads ────────────────────────────────────────────────────────
    const left  = this.cursors.left.isDown  || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const jumpPressed = Phaser.Input.Keyboard.JustDown(this.cursors.up)    ||
                        Phaser.Input.Keyboard.JustDown(this.cursors.space) ||
                        Phaser.Input.Keyboard.JustDown(this.wasd.up);
    const downHeld = this.wasd.down.isDown || this.cursors.down.isDown;

    // ── Coyote time ────────────────────────────────────────────────────────
    if (onGround && this.jumpCount === 0) this.coyoteTimer = now;
    if (jumpPressed) this.jumpBufferTimer = now;

    // ── Landing detection ──────────────────────────────────────────────────
    const justLanded = !this.wasOnGround && onGround;
    if (justLanded) this.onPlayerLand(this.lastLandVy);
    if (!onGround)  this.lastLandVy = this.playerBody.velocity.y;
    this.wasOnGround = onGround;

    // ── Ground reset ───────────────────────────────────────────────────────
    if (onGround) {
      this.jumpCount = 0;
      if (this.isFastFalling) {
        this.isFastFalling = false;
        this.playerBody.setGravityY(BASE_GRAVITY_Y);
        this.playerBody.setMaxVelocityY(900);
      }
      this.isWallSliding = false;
    }

    // ── Wall-slide detection (only while falling, not fast-falling) ────────
    const touchingWall = !onGround && (onWallLeft || onWallRight);
    const falling      = this.playerBody.velocity.y > 0;
    if (touchingWall && falling && !this.isFastFalling && !this.isWallWalking) {
      if (!this.isWallSliding) {
        this.isWallSliding = true;
        this.wallSlideDir  = onWallRight ? 1 : -1;
        this.jumpCount     = Math.min(this.jumpCount, 1);
      }
      this.playerBody.velocity.y = Math.min(this.playerBody.velocity.y, WALL_SLIDE_SPEED);
      if (now - this.lastDustTime > 120) {
        this.lastDustTime = now;
        const wx = this.player.x + this.wallSlideDir * PLAYER_RADIUS;
        this.spawnWallSlideDust(wx, this.player.y);
      }
    } else if (!touchingWall) {
      this.isWallSliding = false;
    }

    // ── Wall-Walking (Sticky Terrain) ────────────────────────────────────
    // Activate: touching wall + moving toward it + moving upward (W/Up held)
    const holdingUp     = this.cursors.up.isDown || this.wasd.up.isDown;
    const movingIntoWall = (onWallLeft && left) || (onWallRight && right);
    if (touchingWall && holdingUp && movingIntoWall && !this.isWallWalking && !onGround) {
      this.isWallWalking  = true;
      this.wallWalkDir    = onWallRight ? 1 : -1;
      this.wallWalkTimer  = 0;
      this.isWallSliding  = false;
      this.playerBody.setAllowGravity(false);
      this.playerBody.setVelocity(0, -this.WALL_WALK_SPEED);
      // Rotate sprite to face the wall
      this.tweens.killTweensOf(this.playerSprite);
      this.playerSprite.setRotation(this.wallWalkDir * Math.PI * 0.5);
    }
    if (this.isWallWalking) {
      this.wallWalkTimer += this.game.loop.delta;
      const stillOnWall = (this.wallWalkDir > 0 ? onWallRight : onWallLeft);
      if (!stillOnWall || !holdingUp || this.wallWalkTimer > this.WALL_WALK_DURATION) {
        this.exitWallWalk(jumpPressed);
      } else {
        this.playerBody.setVelocityY(-this.WALL_WALK_SPEED);
        this.playerBody.setVelocityX(this.wallWalkDir * 20);
        if (now - this.lastDustTime > 80) {
          this.lastDustTime = now;
          this.spawnWallSlideDust(this.player.x + this.wallWalkDir * PLAYER_RADIUS, this.player.y);
        }
        // Jump off wall during wall-walk for diagonal speed boost
        if (jumpPressed) {
          this.exitWallWalk(true);
          return;
        }
        return; // skip normal movement while wall-walking
      }
    }

    // ── Wall-jump ──────────────────────────────────────────────────────────
    if (this.isWallSliding && jumpPressed) {
      this.playerBody.setVelocity(-this.wallSlideDir * WALL_JUMP_VX, WALL_JUMP_VY);
      this.isWallSliding = false;
      this.jumpCount     = 1;
      this.jumpBufferTimer = -9999;
      this.tweens.killTweensOf(this.playerSprite);
      this.tweens.add({
        targets: this.playerSprite,
        scaleX: CHAR_SCALE * 0.72, scaleY: CHAR_SCALE * 1.38,
        duration: 75, yoyo: true, ease: 'Power2',
        onComplete: () => this.playerSprite.setScale(CHAR_SCALE),
      });
      this.spawnDoubleJumpEffect();
      return;
    }

    // ── Horizontal movement (weapon weight affects speed) ───────────────
    const weightKey = this.isMeleeMode ? this.currentMelee : this.currentWeapon;
    const speedMod  = WEAPON_SPEED_MULT[weightKey] ?? 1.0;
    const moveSpeed = WALK_SPEED * speedMod;
    if (!this.isWallSliding) {
      if (left)       this.playerBody.setVelocityX(-moveSpeed);
      else if (right) this.playerBody.setVelocityX(moveSpeed);
      else if (onGround) this.playerBody.setVelocityX(this.playerBody.velocity.x * 0.8);
      else this.playerBody.setVelocityX(this.playerBody.velocity.x * AIR_FRICTION);
    }

    // ── Running dust ──────────────────────────────────────────────────────
    if (onGround && Math.abs(this.playerBody.velocity.x) > 90 && !this.isSliding) {
      if (now - this.lastDustTime > 75) {
        this.lastDustTime = now;
        this.spawnRunDust();
      }
    }

    // ── Fast fall (hold down while airborne) ──────────────────────────────
    if (!onGround && downHeld && !this.isWallSliding) {
      if (!this.isFastFalling) {
        this.isFastFalling = true;
        this.playerBody.setGravityY(BASE_GRAVITY_Y * FAST_FALL_GRAVITY_MULT);
        this.playerBody.setMaxVelocityY(FAST_FALL_MAX_VY);
        this.playerBody.setVelocityY(Math.max(this.playerBody.velocity.y, 800));
      }
    }
    if (this.isFastFalling && (onGround || (!downHeld && !this.isWallSliding))) {
      this.isFastFalling = false;
      this.playerBody.setGravityY(BASE_GRAVITY_Y);
      this.playerBody.setMaxVelocityY(900);
    }

    // ── Jump with coyote time + jump buffer ───────────────────────────────
    const coyoteAvail  = !onGround && this.jumpCount === 0 && (now - this.coyoteTimer < this.COYOTE_DURATION);
    const bufferedJump = now - this.jumpBufferTimer < this.JUMP_BUFFER_DURATION;

    const doFirstJump = bufferedJump && (onGround || coyoteAvail) && this.jumpCount === 0;
    const doExtraJump = jumpPressed  && this.jumpCount >= 1 && this.jumpCount < this.stats.maxJumps;

    if (doFirstJump || doExtraJump) {
      const isFirst = this.jumpCount === 0;
      this.playerBody.setVelocityY(isFirst ? -650 : -550);
      this.jumpCount = isFirst ? 1 : this.jumpCount + 1;
      this.jumpBufferTimer = -9999;
      if (this.isFastFalling) {
        this.isFastFalling = false;
        this.playerBody.setGravityY(BASE_GRAVITY_Y);
        this.playerBody.setMaxVelocityY(900);
      }
      this.tweens.killTweensOf(this.playerSprite);
      this.tweens.add({
        targets: this.playerSprite,
        scaleX: CHAR_SCALE * 0.72, scaleY: CHAR_SCALE * 1.38,
        duration: 75, yoyo: true, ease: 'Power2',
        onComplete: () => this.playerSprite.setScale(CHAR_SCALE),
      });
      isFirst ? this.spawnJumpEffect() : this.spawnDoubleJumpEffect();
    }

    // ── Soft platform drop-through (hold Down while on a platform) ────────
    // Block drop on main platform to prevent suicide
    if (downHeld && onGround && !this.droppingThrough && !this.isOnMainPlatform()) {
      this.droppingThrough = true;
      this.playerBody.setVelocityY(200);
      this.time.delayedCall(200, () => { this.droppingThrough = false; });
    }
  }

  private exitWallWalk(withJump: boolean): void {
    this.isWallWalking = false;
    this.playerBody.setAllowGravity(true);
    // Smoothly un-rotate the sprite
    this.tweens.killTweensOf(this.playerSprite);
    this.tweens.add({
      targets: this.playerSprite, rotation: 0,
      duration: 120, ease: 'Power2',
    });
    if (withJump) {
      // Diagonal speed boost off the wall
      const boostVX = -this.wallWalkDir * (WALL_JUMP_VX * 1.3);
      const boostVY = WALL_JUMP_VY * 0.9;
      this.playerBody.setVelocity(boostVX, boostVY);
      this.jumpCount = 1;
      this.spawnDoubleJumpEffect();
    }
  }

  private isOnMainPlatform(): boolean {
    if (!this.playerBody.blocked.down) return false;
    const x = this.player.x;
    const y = this.player.y;
    // Main platform: center 600, width 2000 → x in [-400, 1600], top ~510
    return x >= -400 && x <= 1600 && y >= 400 && y <= 560;
  }

  private spawnWallSlideDust(x: number, y: number): void {
    if (!this.vfxAllowed(2)) return;
    for (let i = 0; i < 2; i++) {
      const spark = this.vfxCircle(
        x + Phaser.Math.Between(-3, 3),
        y + Phaser.Math.Between(-8, 8),
        Phaser.Math.Between(2, 4), 0xccccdd, 0.7, 10,
      );
      this.tweens.add({
        targets: spark,
        x: spark.x - this.wallSlideDir * Phaser.Math.Between(8, 18),
        y: spark.y + Phaser.Math.Between(4, 12),
        alpha: 0, scale: 0,
        duration: Phaser.Math.Between(150, 280),
        onComplete: () => { spark.destroy(); this.vfxDone(); },
      });
    }
  }

  private startSlide(dir: number): void {
    this.isSliding     = true;
    this.slideDir      = dir;
    this.lastSlideTime = this.time.now;
    this.facingRight   = dir > 0;
    this.playerBody.setMaxVelocityX(this.SLIDE_SPEED + 80);
    this.playerBody.setVelocityX(dir * this.SLIDE_SPEED);
    // I-frames: 100ms invulnerability at slide start
    this.stats.invincibleUntil = Math.max(this.stats.invincibleUntil, this.time.now + 100);
    this.cameras.main.flash(70, 200, 210, 255, false);
    const feetY = this.player.y + PLAYER_RADIUS + 2;
    for (let i = 0; i < 6; i++) {
      const dx = dir * Phaser.Math.Between(30, 80);
      const d  = this.add.circle(this.player.x, feetY, Phaser.Math.Between(4, 9), 0xddddff, 0.7).setDepth(10);
      this.tweens.add({ targets: d, x: d.x + dx, y: d.y - Phaser.Math.Between(8, 20), alpha: 0, scale: 0, duration: Phaser.Math.Between(200, 360), onComplete: () => d.destroy() });
    }
  }

  private endSlide(): void {
    this.isSliding = false;
    this.playerBody.setMaxVelocityX(WALK_SPEED + 20);
  }

  // ── Grappling hook ───────────────────────────────────────────────────────

  /** Hook line / ray origin (from player “hand” toward crosshair) */
  private getGrappleMuzzleWorld(): { x: number; y: number } {
    const pointer = this.input.activePointer;
    const pivotY = this.player.y + GUN_Y_OFFSET;
    const ang = Math.atan2(pointer.worldY - pivotY, pointer.worldX - this.player.x);
    const d = 34;
    return { x: this.player.x + Math.cos(ang) * d, y: pivotY + Math.sin(ang) * d };
  }

  private fireGrapple(): void {
    const now = this.time.now;
    if (this.isGrappling || now - this.lastGrappleTime < this.GRAPPLE_COOLDOWN) return;
    if (this.stats.health <= 0) return;

    const pointer = this.input.activePointer;
    const tx = pointer.worldX;
    const ty = pointer.worldY;
    const muzzle = this.getGrappleMuzzleWorld();
    const dist = Phaser.Math.Distance.Between(muzzle.x, muzzle.y, tx, ty);
    if (dist > this.GRAPPLE_MAX_DIST || dist < 30) return;

    const px = muzzle.x;
    const py = muzzle.y;
    const dx = tx - px;
    const dy = ty - py;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    // ── Enemy check: if hook hits an Enemy-tagged target along the ray ───────
    let hitEnemy: Enemy | null = null;
    let hitDist = 9999;
    for (const obj of this.enemies.getChildren()) {
      const enemy = obj as unknown as Enemy;
      if (enemy.isDead || !enemy.getData?.('Enemy')) continue;
      const ex = enemy.x;
      const ey = enemy.y;
      const toEnemy = Phaser.Math.Distance.Between(px, py, ex, ey);
      if (toEnemy > this.GRAPPLE_MAX_DIST || toEnemy < 10) continue;
      const proj = (ex - px) * ux + (ey - py) * uy;
      if (proj < 0) continue;
      const perp = Math.abs((ex - px) * uy - (ey - py) * ux);
      if (perp < ENEMY_RADIUS + 12 && proj < hitDist) {
        hitDist = proj;
        hitEnemy = enemy;
      }
    }

    if (hitEnemy) {
      const e = hitEnemy;
      this.grappleTarget.x = e.x;
      this.grappleTarget.y = e.y;
      this.grappleTargetEnemy = e;
      e.stunUntil = now + this.GRAPPLE_STUN_MS;
      const eb = e.body as Phaser.Physics.Arcade.Body;
      const pullX = (px - e.x) / Math.max(1, Math.hypot(px - e.x, py - e.y)) * this.GRAPPLE_ENEMY_PULL;
      const pullY = (py - e.y) / Math.max(1, Math.hypot(px - e.x, py - e.y)) * this.GRAPPLE_ENEMY_PULL;
      eb.setVelocity(pullX, pullY);
      if (e.sprite) {
        e.sprite.setTint(0xffffaa);
        this.time.delayedCall(this.GRAPPLE_STUN_MS, () => {
          if (e.active && !e.isDead) e.sprite?.setTint(e.baseTint);
        });
      }
    } else {
      this.grappleTargetEnemy = null;
      let bestPlatX = tx;
      let bestPlatY = ty;
      let bestDist  = 80;
      let foundPlatform = false;
      this.platformGroup.getChildren().forEach(obj => {
        const p = obj as Phaser.GameObjects.Rectangle;
        const body = p.body as Phaser.Physics.Arcade.StaticBody;
        const bpX = body.center.x;
        const bpY = body.center.y;
        const d = Phaser.Math.Distance.Between(tx, ty, bpX, bpY);
        if (d < bestDist) {
          bestDist = d;
          bestPlatX = bpX;
          bestPlatY = bpY - 20;
          foundPlatform = true;
        }
      });
      this.grappleTarget.x = foundPlatform ? bestPlatX : tx;
      this.grappleTarget.y = foundPlatform ? bestPlatY : ty;
      this.grappleTarzan   = foundPlatform;
    }

    if (hitEnemy) this.grappleTarzan = false;
    this.grappleRopeLength = Phaser.Math.Distance.Between(px, py, this.grappleTarget.x, this.grappleTarget.y);
    this.grappleVelX = 0;
    this.grappleVelY = 0;
    this.isGrappling     = true;
    this.grappleProgress = 0;
    this.lastGrappleTime = now;

    if (this.isFastFalling) {
      this.isFastFalling = false;
      this.playerBody.setGravityY(BASE_GRAVITY_Y);
      this.playerBody.setMaxVelocityY(900);
    }
    this.isWallSliding = false;
    this.playerBody.setAllowGravity(false);

    if (!this.grappleLine) this.grappleLine = this.add.graphics().setDepth(55);
    this.playSound('sfx-ui-click', { volume: 0.3 });
  }

  private updateGrapple(delta: number): void {
    if (!this.isGrappling) return;

    if (this.grappleTargetEnemy && !this.grappleTargetEnemy.isDead && this.grappleTargetEnemy.active) {
      this.grappleTarget.x = this.grappleTargetEnemy.x;
      this.grappleTarget.y = this.grappleTargetEnemy.y;
      const eb = this.grappleTargetEnemy.body as Phaser.Physics.Arcade.Body;
      const pdx = this.player.x - this.grappleTargetEnemy.x;
      const pdy = this.player.y - this.grappleTargetEnemy.y;
      const plen = Math.hypot(pdx, pdy) || 1;
      eb.setVelocity(
        (pdx / plen) * this.GRAPPLE_ENEMY_PULL * 0.15,
        (pdy / plen) * this.GRAPPLE_ENEMY_PULL * 0.15,
      );
    } else if (this.grappleTargetEnemy) {
      this.endGrapple();
      return;
    }

    const ax = this.grappleTarget.x;
    const ay = this.grappleTarget.y;
    const dx = ax - this.player.x;
    const dy = ay - this.player.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 20) { this.endGrapple(); return; }

    const dt = delta / 1000;
    const nx = dx / dist;
    const ny = dy / dist;
    const left  = this.cursors.left.isDown  || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const tangentX = -ny;
    const tangentY = nx;
    const tarzanMult = this.grappleTarzan ? 1.22 : 1;

    if (dist >= this.grappleRopeLength * 0.98) {
      const over = dist - this.grappleRopeLength;
      const springForce = this.GRAPPLE_SPRING_K * over;
      const vToward = this.playerBody.velocity.x * nx + this.playerBody.velocity.y * ny;
      this.grappleVelX = (this.grappleVelX + nx * springForce * dt) * this.GRAPPLE_DAMPING;
      this.grappleVelY = (this.grappleVelY + ny * springForce * dt) * this.GRAPPLE_DAMPING;
      let vx = this.playerBody.velocity.x - nx * vToward * 0.3 + this.grappleVelX;
      let vy = this.playerBody.velocity.y - ny * vToward * 0.3 + this.grappleVelY;
      if (left)  { vx += tangentX * this.GRAPPLE_SWING_FORCE * tarzanMult; vy += tangentY * this.GRAPPLE_SWING_FORCE * tarzanMult; }
      if (right) { vx -= tangentX * this.GRAPPLE_SWING_FORCE * tarzanMult; vy -= tangentY * this.GRAPPLE_SWING_FORCE * tarzanMult; }
      if (this.grappleTarzan && this.player.y > ay - 8) vy -= 200 * dt;
      this.playerBody.setVelocity(vx, vy);
    } else {
      let vx = nx * this.GRAPPLE_SPEED;
      let vy = ny * this.GRAPPLE_SPEED;
      if (left)  { vx += tangentX * this.GRAPPLE_SWING_FORCE * tarzanMult; vy += tangentY * this.GRAPPLE_SWING_FORCE * tarzanMult; }
      if (right) { vx -= tangentX * this.GRAPPLE_SWING_FORCE * tarzanMult; vy -= tangentY * this.GRAPPLE_SWING_FORCE * tarzanMult; }
      if (this.grappleTarzan && this.player.y > ay) vy -= 120 * dt;
      this.playerBody.setVelocity(vx, vy);
    }

    const mus = this.getGrappleMuzzleWorld();
    if (this.grappleLine) {
      this.grappleLine.clear();
      this.grappleLine.lineStyle(2, this.grappleTargetEnemy ? 0xff8844 : 0xffdd44, 0.9);
      this.grappleLine.beginPath();
      this.grappleLine.moveTo(mus.x, mus.y);
      this.grappleLine.lineTo(ax, ay);
      this.grappleLine.strokePath();
      this.grappleLine.fillStyle(this.grappleTargetEnemy ? 0xff8844 : 0xffdd44, 1);
      this.grappleLine.fillCircle(ax, ay, 4);
    }

    this.grappleProgress += delta;
    if (this.grappleProgress > 800) this.endGrapple();
  }

  private endGrapple(): void {
    this.isGrappling = false;
    this.grappleTargetEnemy = null;
    this.grappleTarzan     = false;
    this.playerBody.setAllowGravity(true);
    if (this.grappleLine) this.grappleLine.clear();
  }

  // ── Ghosting after-image ────────────────────────────────────────────────

  private updateGhostTrail(): void {
    const speed = Math.hypot(this.playerBody.velocity.x, this.playerBody.velocity.y);
    const threshold = this.isGrappling || this.isWallWalking ? 200 : 500;
    if (speed < threshold) return;
    const now = this.time.now;
    if (now - this.lastGhostTime < this.GHOST_INTERVAL) return;
    this.lastGhostTime = now;

    // Spawn a faint copy of the player sprite
    const ghost = this.add.sprite(this.player.x, this.player.y, this.playerSprite.texture.key)
      .setOrigin(this.playerSprite.originX, this.playerSprite.originY)
      .setScale(this.playerSprite.scaleX, this.playerSprite.scaleY)
      .setRotation(this.playerSprite.rotation)
      .setFlipX(this.playerSprite.flipX)
      .setAlpha(0.4)
      .setTint(this.isGrappling ? 0xffdd44 : this.isWallWalking ? 0x88ccff : 0xffffff)
      .setDepth(this.player.depth - 1);
    this.tweens.add({
      targets: ghost, alpha: 0, scale: ghost.scaleX * 0.7,
      duration: 250, ease: 'Power2',
      onComplete: () => ghost.destroy(),
    });
  }

  // ── Fall-off death zone ──────────────────────────────────────────────────

  private checkFallOffDeath(): void {
    const killY = this.GAME_H + VOID_KILL_Y;
    const killXMin = -300;
    const killXMax = this.GAME_W * 2 + 300;

    if (this.player.y > killY || this.player.x < killXMin || this.player.x > killXMax) {
      if (this.gameMode === 'pvp') {
        this.onPvPDeath(1);
        this.player.x = 300;
        this.player.y = 200;
        this.playerBody.setVelocity(0, 0);
      } else {
        // Hardcore: take heavy fall damage, respawn on stage
        const fallDmg = 35;
        this.stats.health = Math.max(0, this.stats.health - fallDmg);
        this.showDamageNumber(this.player.x, this.player.y - 40, fallDmg);
        this.cameras.main.shake(200, 0.008);
        this.cameras.main.flash(150, 180, 0, 0, false);
        this.updateHealthBar();
        if (this.stats.health <= 0) {
          this.gameOver();
          return;
        }
        // Respawn on the main stage platform
        this.player.x = 600;
        this.player.y = 200;
        this.playerBody.setVelocity(0, 0);
        this.stats.invincibleUntil = this.time.now + 1000;
        // Flash the player to indicate invincibility
        this.tweens.add({
          targets: this.player, alpha: { from: 0.3, to: 1 },
          duration: 100, repeat: 4, yoyo: true,
        });
      }
      if (this.isGrappling) this.endGrapple();
    }

    // P2 fall-off
    if (this.gameMode === 'pvp' && this.player2) {
      if (this.player2.y > killY || this.player2.x < killXMin || this.player2.x > killXMax) {
        this.onPvPDeath(2);
        this.player2.x = this.GAME_W * 2 - 300;
        this.player2.y = 200;
        this.player2Body?.setVelocity(0, 0);
      }
    }
  }

  // ── Gun aim ────────────────────────────────────────────────────────────────

  private updateGunAim(): void {
    const pointer = this.input.activePointer;
    const angle   = Math.atan2(
      pointer.worldY - (this.player.y + GUN_Y_OFFSET),
      pointer.worldX - this.player.x,
    );
    const pointingLeft = Math.abs(angle) > Math.PI / 2;
    this.facingRight   = !pointingLeft;

    if (this.isMeleeMode) {
      const m = MELEE_WEAPONS[this.currentMelee];
      // Place the handle tip (origin) just a few px from the player's hand
      const handOffset = 6;
      const gx = Math.cos(angle) * handOffset;
      const gy = Math.sin(angle) * handOffset + GUN_Y_OFFSET;
      this.playerGun.setPosition(gx, gy);
      this.playerGun.setFlipY(false); // full rotation handles all directions, no flip needed
      // rotationOffset aligns the head (top of image) with the aim direction
      if (!this.isMeleeSwinging) this.playerGun.setRotation(angle + m.rotationOffset);
      return;
    }

    // ── Ranged aim ──────────────────────────────────────────────────────────
    const offset = BASE_WEAPONS[this.currentWeapon].gunOffset - this.recoilState.offset;
    const gx = Math.cos(angle) * offset;
    const gy = Math.sin(angle) * offset + GUN_Y_OFFSET;
    this.playerGun.setPosition(gx, gy);
    this.playerGun.setFlipY(pointingLeft);
    this.playerGun.setRotation(angle);

    if (this.reloadShadow.visible) {
      this.reloadShadow.setPosition(gx, gy);
      this.reloadShadow.setRotation(angle);
      this.reloadShadow.setFlipY(pointingLeft);
    }
  }

  // ── Melee attack ───────────────────────────────────────────────────────────

  private handleMeleeAttack(time: number): void {
    if (!this.isMeleeMode) return;
    if (!this.input.activePointer.isDown || !this.input.activePointer.leftButtonDown()) return;
    if (this.isMeleeSwinging) return;
    const m = MELEE_WEAPONS[this.currentMelee];
    if (time < this.lastMeleeTime + m.cooldown) return;
    this.lastMeleeTime = time;
    this.performMeleeSwing();
  }

  private performMeleeSwing(): void {
    this.isMeleeSwinging = true;
    const m        = MELEE_WEAPONS[this.currentMelee];
    const pointer  = this.input.activePointer;
    const aimAngle = Math.atan2(
      pointer.worldY - (this.player.y + GUN_Y_OFFSET),
      pointer.worldX - this.player.x,
    );
    const arcRad   = (m.arcDeg * Math.PI) / 180;
    const startAng = aimAngle - arcRad * 0.5 + m.rotationOffset;
    const endAng   = aimAngle + arcRad * 0.5 + m.rotationOffset;
    const swingDur = m.cooldown * 0.5;

    this.playerGun.setRotation(startAng);
    this.tweens.add({
      targets:  this.playerGun,
      rotation: endAng,
      duration: swingDur,
      ease:     'Power2.easeOut',
      onComplete: () => { this.isMeleeSwinging = false; },
    });

    this.cameras.main.shake(40, 0.003);

    // ── Hitbox Lifecycle: 150ms active hitbox with continuous detection ────
    const alreadyHit = new Set<Phaser.GameObjects.GameObject>();
    const hitboxStart = swingDur * 0.30;
    const hitboxDuration = 150;
    const checkInterval = 25;
    const checks = Math.ceil(hitboxDuration / checkInterval);
    for (let i = 0; i < checks; i++) {
      this.time.delayedCall(hitboxStart + i * checkInterval, () => {
        this.checkMeleeHit(aimAngle, m.range, m.arcDeg, m.damage, m.color, alreadyHit);
      });
    }

    this.spawnMeleeSlashVFX(this.player.x, this.player.y + GUN_Y_OFFSET, aimAngle, m.range, m.arcDeg, m.color);
  }

  private checkMeleeHit(aimAngle: number, range: number, arcDeg: number, damage: number, color: number, alreadyHit?: Set<Phaser.GameObjects.GameObject>): void {
    const arcRad = (arcDeg * Math.PI) / 180;
    let hitPlayed = false;
    (this.enemies.getChildren() as unknown as Enemy[]).forEach(enemy => {
      if (enemy.isDead || !enemy.active) return;
      if (alreadyHit?.has(enemy)) return;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y);
      if (dist > range) return;

      let angleToEnemy = Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x);
      let diff = Math.abs(angleToEnemy - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > arcRad * 0.5) return;

      alreadyHit?.add(enemy);
      if (!hitPlayed) { this.playSound('sfx-melee-hit', { volume: 0.6 }); hitPlayed = true; }

      // ── Momentum Damage: bonus scales with player speed ──
      const playerSpeed = Math.hypot(this.playerBody.velocity.x, this.playerBody.velocity.y);
      const speedBonus  = playerSpeed * 0.05;
      const isFinisher  = enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.10;
      const baseDmg     = damage * this.stats.damageMulti * (this.isOverdrive ? 2 : 1);
      const finalDmg    = Math.round(baseDmg + speedBonus);
      enemy.hp -= finalDmg;
      this.showDamageNumber(enemy.x, enemy.y - 28, finalDmg);
      this.spawnHitEffect(enemy.x, enemy.y);
      this.spawnImpactSparks(enemy.x, enemy.y, color);
      this.addPowerCharge(10);

      // ── Velocity-scaled knockback ──
      const kbDir = Math.atan2(enemy.y - this.player.y, enemy.x - this.player.x);
      const kbMag = 250 + playerSpeed * 0.3;
      const eb = enemy.body as Phaser.Physics.Arcade.Body;
      eb.setVelocity(Math.cos(kbDir) * kbMag, Math.sin(kbDir) * kbMag - 150);

      // ── 35ms Hit-Stop for weight/impact feel ──
      if (!this.isHitPausing) {
        this.isHitPausing = true;
        this.physics.world.timeScale = 10; // effectively ~10x slowdown
        this.time.timeScale = 0.1;
        this.time.delayedCall(35, () => {
          this.physics.world.timeScale = 1;
          this.time.timeScale = 1;
          this.isHitPausing = false;
        });
      }

      if (enemy.sprite && !enemy.isDead) {
        const px = this.enemyAnimPrefix(enemy);
        enemy.sprite.setTint(0xffffff);
        this.time.delayedCall(65, () => {
          if (enemy.active && !enemy.isDead) enemy.sprite.setTint(enemy.baseTint);
        });
        enemy.sprite.off('animationcomplete');
        enemy.sprite.play(`${px}-hit`);
        enemy.sprite.once('animationcomplete', () => {
          if (!enemy.isDead && enemy.active) {
            const vx = Math.abs((enemy.body as Phaser.Physics.Arcade.Body).velocity.x);
            enemy.sprite.play(vx > 20 ? `${px}-walk` : `${px}-idle`);
          }
        });
      }

      // Screen shake scales with momentum
      const shakeIntensity = Math.min(0.015, 0.004 + playerSpeed * 0.00002);
      this.cameras.main.shake(100, shakeIntensity);

      if (isFinisher && enemy.hp <= 0) {
        this.addPowerCharge(20);
        this.cameras.main.shake(120, 0.008);
        this.cameras.main.flash(100, 255, 200, 50, false);
        this.showAnnounce('FINISHER!', '#ffcc00', 36);
      }
      if (enemy.hp <= 0) {
        this.runMeleeKills++;
        this.killEnemy(enemy);
      }
    });
  }

  private spawnMeleeSlashVFX(x: number, y: number, aimAngle: number, range: number, arcDeg: number, color: number): void {
    const arcRad = (arcDeg * Math.PI) / 180;
    const steps  = 9;
    const needed = steps + 2;
    if (!this.vfxAllowed(needed)) return;

    // Arc of fading circles tracing the slash path
    for (let i = 0; i <= steps; i++) {
      const t   = i / steps;
      const a   = (aimAngle - arcRad * 0.5) + t * arcRad;
      const d   = range * (0.5 + t * 0.45);   // arc expands outward slightly
      const sx  = x + Math.cos(a) * d;
      const sy  = y + Math.sin(a) * d;
      const dot = this.vfxCircle(sx, sy, Math.max(2, 7 - i * 0.5), color, 0.80, 58);
      this.tweens.add({
        targets:  dot,
        alpha:    0,
        scale:    1.8,
        duration: 160 + i * 12,
        delay:    i * 7,
        onComplete: () => { dot.destroy(); this.vfxDone(); },
      });
    }

    // Bright flash at the player's hand (origin of swing)
    const flash = this.vfxCircle(x, y, 14, color, 0.95, 59);
    this.tweens.add({ targets: flash, scale: 2.8, alpha: 0, duration: 110, onComplete: () => { flash.destroy(); this.vfxDone(); } });

    // Thin radial line drawn as a fast-fading graphic
    if (this.vfxAllowed(1)) {
      const g = this.add.graphics().setDepth(57);
      g.lineStyle(3, color, 0.70);
      g.lineBetween(
        x + Math.cos(aimAngle - arcRad * 0.5) * 10, y + Math.sin(aimAngle - arcRad * 0.5) * 10,
        x + Math.cos(aimAngle + arcRad * 0.5) * range, y + Math.sin(aimAngle + arcRad * 0.5) * range,
      );
      this.vfxCount++;
      this.tweens.add({ targets: g, alpha: 0, duration: 130, onComplete: () => { g.destroy(); this.vfxDone(); } });
    }
  }

  // ── Shooting ───────────────────────────────────────────────────────────────

  private handleShooting(time: number): void {
    if (this.isMeleeMode) return;
    if (this.isReloading && !this.isOverdrive) return;
    const w = BASE_WEAPONS[this.currentWeapon];
    // Overdrive triples fire rate on top of existing multiplier
    const rawCd = w.fireRate / this.stats.fireRateMulti / (this.isOverdrive ? 3 : 1);
    const cooldown = Math.max(18, rawCd);
    if (this.input.activePointer.isDown && this.input.activePointer.leftButtonDown() && time > this.lastFired + cooldown) {
      if (this.magAmmo[this.currentWeapon] <= 0 && !this.isOverdrive) {
        // Try to reload if reserve available, otherwise block
        if (this.reserveAmmo[this.currentWeapon] > 0) this.startReload();
        return;
      }
      this.lastFired = time;
      this.fireBullet();
    }
  }

  private fireBullet(): void {
    const pointer = this.input.activePointer;
    const w = BASE_WEAPONS[this.currentWeapon];
    // Overdrive doubles damage on top of existing multiplier
    const finalDamage = Math.round(w.damage * this.stats.damageMulti * (this.isOverdrive ? 2 : 1));
    const pivotY    = this.player.y + GUN_Y_OFFSET;
    const baseAngle = Math.atan2(pointer.worldY - pivotY, pointer.worldX - this.player.x);

    for (let i = 0; i < w.pellets; i++) {
      const angle = baseAngle + (Math.random() - 0.5) * w.spread;
      const tipDist = w.gunTipDist;
      const bx = this.player.x + Math.cos(angle) * tipDist;
      const by = pivotY         + Math.sin(angle) * tipDist;
      const bullet = this.add.rectangle(bx, by, w.bulletSize * 3, w.bulletSize, w.bulletColor) as unknown as Bullet;
      bullet.setRotation(angle);
      bullet.damage = finalDamage;
      bullet.shooterId = 1;
      this.bullets.add(bullet);
      const body = bullet.body as Phaser.Physics.Arcade.Body;
      body.allowGravity = false;
      body.setVelocity(Math.cos(angle) * w.bulletSpeed, Math.sin(angle) * w.bulletSpeed);

      // ── Bullet trail (2 fading dots; skip for pellet weapons) ──
      if (w.pellets === 1 && this.vfxAllowed(2)) {
        const trailDir = angle + Math.PI;
        for (let t = 1; t <= 2; t++) {
          const tx = bx + Math.cos(trailDir) * t * 7;
          const ty = by + Math.sin(trailDir) * t * 7;
          const td = this.vfxCircle(tx, ty, Math.max(1, 3 - t), w.bulletColor, 0.60 - t * 0.15, 48);
          this.tweens.add({ targets: td, alpha: 0, scale: 0, duration: 55 + t * 20, onComplete: () => { td.destroy(); this.vfxDone(); } });
        }
      }
    }

    // Deduct one mag bullet per shot (not per pellet) — free during overdrive
    if (!this.isOverdrive) this.magAmmo[this.currentWeapon]--;
    this.updateAmmoHUD();

    this.playSound(`sfx-gun-${this.currentWeapon}`, { volume: 0.55 });
    const fx = this.player.x + Math.cos(baseAngle) * w.gunTipDist;
    const fy = pivotY        + Math.sin(baseAngle) * w.gunTipDist;
    this.spawnMuzzleFlash(fx, fy, w.bulletColor, baseAngle);
    this.spawnShellCasing(this.player.x, this.player.y + GUN_Y_OFFSET, baseAngle);

    // ── Recoil kick (pushes gun back, springs forward) ──────────────────
    const recoilAmt: Record<WeaponKey, number> = { pistol: 3, smg: 2, ak: 3.5, sniper: 7, shotgun: 6 };
    this.tweens.killTweensOf(this.recoilState);
    this.recoilState.offset = recoilAmt[this.currentWeapon];
    this.tweens.add({ targets: this.recoilState, offset: 0, duration: 110, ease: 'Power2' });

    // Auto-reload when mag empties and reserve available (never during Overdrive)
    if (!this.isOverdrive && this.magAmmo[this.currentWeapon] <= 0 && this.reserveAmmo[this.currentWeapon] > 0) {
      this.time.delayedCall(400, () => { if (!this.isOverdrive) this.startReload(); });
    }
  }

  // ── Weapon switching ───────────────────────────────────────────────────────

  private handleWeaponSwitch(): void {
    // Key 1 → equipped primary, Key 2 → equipped sidearm
    if (Phaser.Input.Keyboard.JustDown(this.weaponKeys['1'])) this.switchWeapon(this.primaryWeapon);
    if (Phaser.Input.Keyboard.JustDown(this.weaponKeys['2'])) this.switchWeapon(this.sidearmWeapon);
    if (Phaser.Input.Keyboard.JustDown(this.meleeKey6)) this.switchToMelee(this.currentMelee);
  }

  private switchToMelee(key: MeleeKey): void {
    if (this.isMeleeMode && this.currentMelee === key) return;
    this.playSound('sfx-ui-click', { volume: 0.5 });
    this.cancelMeleeSwing();
    this.cancelReload();
    this.isMeleeMode    = true;
    this.currentMelee   = key;
    const m = MELEE_WEAPONS[key];
    this.playerGun.setTexture(m.sprite).setOrigin(m.originX, m.originY).setScale(m.scale).setTint(0xffffff);
    this.reloadShadow.setVisible(false);
    this.updateWeaponUI();
  }

  private cancelMeleeSwing(): void {
    if (this.isMeleeSwinging) {
      this.tweens.killTweensOf(this.playerGun);
      this.isMeleeSwinging = false;
    }
  }

  private updateWeaponUI(): void {
    if (this.isMeleeMode) {
      const m = MELEE_WEAPONS[this.currentMelee];
      const cols: Record<MeleeKey, string> = { knife:'#ccddff', axe:'#ffcc44', hammer:'#ff8844' };
      const effectiveDmg = Math.round(m.damage * this.stats.damageMulti);
      this.weaponText.setText(`[${m.key}] ${m.name}`).setColor(cols[this.currentMelee]);
      this.ammoText.setText(`DMG: ${effectiveDmg}  MELEE`);
      this.updateAmmoHUD();
      return;
    }
    const w = BASE_WEAPONS[this.currentWeapon];
    const c: Record<WeaponKey, string> = { pistol:'#ffff00', smg:'#ffaa00', ak:'#ff6600', sniper:'#00ffff', shotgun:'#ff4455' };
    const effectiveDmg = Math.round(w.damage * this.stats.damageMulti);
    const effectiveRpm = Math.round((60000 / w.fireRate) * this.stats.fireRateMulti);
    this.weaponText.setText(`[${w.key}] ${w.name}`).setColor(c[this.currentWeapon]);
    this.ammoText.setText(`DMG: ${effectiveDmg}  RPM: ${effectiveRpm}`);
    this.updateAmmoHUD();
  }

  private updateAmmoHUD(): void {
    if (this.isMeleeMode) {
      this.ammoCountText.setText('∞  no ammo').setColor('#888888');
      // Hide reload UI
      this.reloadBarBg.setAlpha(0);
      this.reloadBarFill.setAlpha(0);
      this.reloadLabel.setAlpha(0);
      return;
    }
    const mag     = this.magAmmo[this.currentWeapon];
    const reserve = this.reserveAmmo[this.currentWeapon];
    const magSize = this.MAG_SIZE[this.currentWeapon];
    const magRatio = mag / magSize;

    let col: string;
    let label: string;

    if (mag === 0 && reserve === 0) {
      col = '#ff2222'; label = '✗  OUT OF AMMO';
    } else if (mag === 0) {
      col = '#ff8800'; label = `0  |  ${reserve}  [ R ]`;
    } else if (reserve === 0) {
      col = '#ffcc00'; label = `${mag}  |  --  (last mag!)`;
    } else {
      col = magRatio <= 0.25 ? '#ff8800' : magRatio <= 0.5 ? '#ffff00' : '#ffffff';
      label = `${mag}  |  ${reserve}`;
    }
    this.ammoCountText.setText(label).setColor(col);
  }

  // ── Reload ────────────────────────────────────────────────────────────────

  private startReload(): void {
    if (this.isMeleeMode) return;
    if (this.isReloading) return;
    const mag     = this.magAmmo[this.currentWeapon];
    const reserve = this.reserveAmmo[this.currentWeapon];
    const magSize = this.MAG_SIZE[this.currentWeapon];
    if (mag >= magSize) return;   // already full
    if (reserve <= 0)  return;    // no reserve — can't reload

    this.isReloading = true;
    this.playSound('sfx-reload', { volume: 0.5 });
    const w          = BASE_WEAPONS[this.currentWeapon];
    const reloadMs   = w.fireRate * 8;              // reload time scales with weapon (faster guns reload faster)

    // ── Shadow-wipe reload animation ──
    // Reset scale to full (matches the gun sprite exactly), then tween to 0
    this.reloadShadow.setPosition(this.playerGun.x, this.playerGun.y);
    this.reloadShadow.setRotation(this.playerGun.rotation);
    this.reloadShadow.setFlipY(this.playerGun.flipY);
    this.reloadShadow.setScale(w.gunScale, w.gunScale);
    this.reloadShadow.setVisible(true);

    this.reloadTween = this.tweens.add({
      targets:  this.reloadShadow,
      scaleX:   0,    // sprite-shaped shadow wipes away left→right as the gun reloads
      duration: reloadMs,
      ease:     'Linear',
      onComplete: () => { this.reloadShadow.setVisible(false); },
    });

    // ── Reload bar animation ──
    this.reloadBarBg.setAlpha(1);
    this.reloadBarFill.width = 0; this.reloadBarFill.setAlpha(1);
    this.reloadLabel.setText('RELOADING...').setAlpha(1);

    this.tweens.add({
      targets:  this.reloadBarFill,
      width:    140,
      duration: reloadMs,
      ease:     'Linear',
    });

    // ── Finish timer ──
    this.reloadTimer = this.time.delayedCall(reloadMs, () => this.finishReload());
  }

  private cancelReload(): void {
    if (!this.isReloading) return;
    this.reloadTween?.stop();
    this.reloadTimer?.remove();
    this.tweens.killTweensOf(this.reloadBarFill);
    this.tweens.killTweensOf(this.reloadShadow);
    this.reloadShadow.setVisible(false);
    this.isReloading = false;
    const w = BASE_WEAPONS[this.currentWeapon];
    this.playerGun.setScale(w.gunScale);
    this.hideReloadBar();
  }

  private finishReload(): void {
    this.isReloading = false;
    this.reloadShadow.setVisible(false);
    const wk      = this.currentWeapon;
    const magSize = this.MAG_SIZE[wk];
    const needed  = magSize - this.magAmmo[wk];
    const taken   = Math.min(needed, this.reserveAmmo[wk]);
    this.magAmmo[wk]     += taken;
    this.reserveAmmo[wk] -= taken;
    this.updateAmmoHUD();
    this.hideReloadBar();
    const w = BASE_WEAPONS[wk];
    this.playerGun.setScale(w.gunScale);

    // ── Brass ejection sparks ──────────────────────────────────────────────
    const ang = this.playerGun.rotation;
    const ex  = this.player.x + Math.cos(ang) * 18;
    const ey  = this.player.y + GUN_Y_OFFSET + Math.sin(ang) * 18;
    for (let i = 0; i < 4; i++) {
      const brass = this.add.rectangle(ex, ey, 5, 2, 0xffcc33).setDepth(55);
      brass.setRotation(ang + Phaser.Math.FloatBetween(-0.6, 0.6));
      this.tweens.add({
        targets: brass,
        x: ex + Phaser.Math.Between(-22, 22),
        y: ey - Phaser.Math.Between(8, 26),
        angle: Phaser.Math.Between(120, 360),
        alpha: 0,
        duration: Phaser.Math.Between(220, 380),
        ease: 'Power1',
        onComplete: () => brass.destroy(),
      });
    }
  }

  private hideReloadBar(): void {
    this.reloadBarBg.setAlpha(0);
    this.reloadBarFill.setAlpha(0); this.reloadBarFill.width = 0;
    this.reloadLabel.setAlpha(0);
  }

  // ── Hit pause (Dead Cells style) ──────────────────────────────────────────
  // Brief near-freeze on bullet impact — makes every hit feel physical
  private doHitPause(): void {
    if (this.isHitPausing || this.isSlowMo || this.isOverdrive) return;
    this.isHitPausing = true;
    this.physics.world.timeScale = 0.05;
    this.time.delayedCall(35, () => {
      if (!this.isSlowMo) this.physics.world.timeScale = 1;
      this.isHitPausing = false;
    });
  }

  // ── OVERDRIVE superpower ───────────────────────────────────────────────────

  private addPowerCharge(amount: number): void {
    if (this.isOverdrive || this.isGhostMode || this.laserActive) return;
    this.powerCharge = Math.min(this.MAX_POWER, this.powerCharge + amount);
    this.updatePowerBarUI();
  }

  private updatePowerBarUI(): void {
    if (!this.powerBarFill) return;
    const ratio = Math.min(1, this.powerCharge / this.MAX_POWER);
    this.powerBarFill.setScale(ratio, 1).setX(120 - 100 * (1 - ratio));
    const barColor = ratio >= 1   ? 0xffdd00
                   : ratio >= 0.7 ? 0xff7700
                   : ratio >= 0.4 ? 0xcc3300
                   :                0x661133;
    this.powerBarFill.setFillStyle(barColor);

    const isFull = ratio >= 1 && !this.isOverdrive && !this.isGhostMode && !this.laserActive;
    if (isFull) {
      this.powerReadyText.setAlpha(1);
      if (!this.tweens.isTweening(this.powerReadyText)) {
        this.tweens.add({
          targets: this.powerReadyText,
          alpha: { from: 1, to: 0.2 },
          yoyo: true, repeat: -1, duration: 420, ease: 'Sine.easeInOut',
        });
      }
    } else {
      this.tweens.killTweensOf(this.powerReadyText);
      this.powerReadyText.setAlpha(0);
    }
  }

  // ── Champion power router ─────────────────────────────────────────────────

  private getPowerLabel(): string {
    const labels: Record<string, string> = {
      wraith:  'OVERDRIVE',
      titan:   'ROCKET BARRAGE',
      phantom: 'GHOST MODE',
      viper:   'LASER STRIKE',
    };
    return labels[this.champId] ?? 'OVERDRIVE';
  }

  private activateChampionPower(): void {
    switch (this.champId) {
      case 'titan':   this.activateTitanRockets(); break;
      case 'phantom': this.activatePhantomGhost(); break;
      case 'viper':   this.activateViperLaser();   break;
      default:        this.activateOverdrive();    break;
    }
  }

  // ── TITAN — Rocket Barrage ────────────────────────────────────────────────

  private activateTitanRockets(): void {
    this.powerCharge = 0;
    this.updatePowerBarUI();
    this.cameras.main.flash(180, 255, 120, 0, false);
    this.cameras.main.shake(150, 0.010);
    this.showAnnounce('🚀  ROCKET BARRAGE', '#ff8833', 36);

    const ROCKET_DAMAGE = 90;
    const ROCKET_SPEED  = 680;
    const ROCKET_COUNT  = 3;
    const ptr = this.input.activePointer;
    const aimX = ptr.worldX;
    const aimY = ptr.worldY;
    const baseAngle = Math.atan2(aimY - this.player.y, aimX - this.player.x);

    for (let i = 0; i < ROCKET_COUNT; i++) {
      this.time.delayedCall(i * 180, () => {
        if (!this.player?.active) return;
        // Slight vertical spread per rocket
        const spreadAngle = baseAngle + (i - 1) * 0.18;
        this.fireRocket(spreadAngle, ROCKET_DAMAGE, ROCKET_SPEED);
        this.cameras.main.shake(80, 0.006);
      });
    }
  }

  private fireRocket(angle: number, damage: number, speed: number): void {
    const tipDist = 40;
    const rx = this.player.x + Math.cos(angle) * tipDist;
    const ry = this.player.y + Math.sin(angle) * tipDist;

    const rocket = this.add.image(rx, ry, 'rocket') as Phaser.GameObjects.Image & { damage: number };
    rocket.setScale(0.55).setDepth(60).setRotation(angle + Math.PI / 2);
    (rocket as unknown as { damage: number }).damage = damage;

    this.rockets.add(rocket);
    const body = rocket.body as Phaser.Physics.Arcade.Body;
    body.allowGravity = false;
    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

    // Rocket trail
    const trailTimer = this.time.addEvent({
      delay: 30, repeat: -1,
      callback: () => {
        if (!rocket.active) { trailTimer.remove(); return; }
        if (!this.vfxAllowed(1)) return;
        const smoke = this.vfxCircle(rocket.x, rocket.y, Phaser.Math.Between(3, 6), 0xff6600, 0.7, 58);
        this.tweens.add({ targets: smoke, scale: 3, alpha: 0, duration: 220, onComplete: () => { smoke.destroy(); this.vfxDone(); } });
      },
    });

    // Max range: destroy after 1.5s if nothing hit
    this.time.delayedCall(1500, () => {
      if (rocket.active) {
        this.explodeRocket(rocket.x, rocket.y, damage);
        trailTimer.remove();
        rocket.destroy();
      }
    });

    // Muzzle flash at tip
    this.spawnMuzzleFlash(rx, ry, 0xff6600, angle);
  }

  private onRocketHitEnemy(rocketObj: Phaser.GameObjects.GameObject, enemyObj: Phaser.GameObjects.GameObject): void {
    const rocket = rocketObj as Phaser.GameObjects.Image & { damage: number };
    const enemy  = enemyObj  as unknown as Enemy;
    if (!rocket.active || enemy.isDead) return;
    const dmg = (rocket as unknown as { damage: number }).damage ?? 90;
    const rx = rocket.x, ry = rocket.y;
    rocket.destroy();
    this.explodeRocket(rx, ry, dmg);
  }

  private explodeRocket(x: number, y: number, baseDmg: number): void {
    const RADIUS = 240;
    this.playSound('sfx-explosion', { volume: 0.75 });
    this.cameras.main.shake(200, 0.012);
    this.cameras.main.flash(100, 255, 100, 0, false);

    // AOE damage to all nearby enemies
    (this.enemies.getChildren() as unknown as Enemy[]).forEach(enemy => {
      if (enemy.isDead || !enemy.active) return;
      const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
      if (dist <= RADIUS) {
        const falloff = 1 - dist / RADIUS;
        const dmg = Math.round(baseDmg * falloff);
        enemy.hp -= dmg;
        this.showDamageNumber(enemy.x, enemy.y - 28, dmg);
        this.spawnImpactSparks(enemy.x, enemy.y, 0xff6600);
        if (enemy.hp <= 0) this.killEnemy(enemy);
      }
    });

    // Explosion VFX
    if (this.vfxAllowed(12)) {
      const flash = this.vfxCircle(x, y, 36, 0xffffff, 0.95, 202);
      this.tweens.add({ targets: flash, scale: 3, alpha: 0, duration: 200, onComplete: () => { flash.destroy(); this.vfxDone(); } });
      [0xff6600, 0xe94560].forEach((col, idx) => {
        const ring = this.vfxCircle(x, y, 18 - idx * 6, col, 0.85, 200);
        this.tweens.add({ targets: ring, scale: 6 + idx * 2, alpha: 0, duration: 380, delay: idx * 60, onComplete: () => { ring.destroy(); this.vfxDone(); } });
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const d = Phaser.Math.Between(40, 90);
        const chunk = this.vfxRect(x, y, Phaser.Math.Between(4, 8), Phaser.Math.Between(4, 8), i % 2 === 0 ? 0xff6600 : 0xffdd00, 199);
        chunk.setRotation(Math.random() * Math.PI);
        this.tweens.add({
          targets: chunk, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - 20,
          alpha: 0, scale: 0, angle: `+=${Phaser.Math.Between(80, 200)}`,
          duration: Phaser.Math.Between(300, 550),
          onComplete: () => { chunk.destroy(); this.vfxDone(); },
        });
      }
    }
  }

  // ── PHANTOM — Ghost Mode ──────────────────────────────────────────────────

  private activatePhantomGhost(): void {
    this.isGhostMode = true;
    this.powerCharge = 0;
    this.updatePowerBarUI();

    const DURATION = 4200; // ms

    // Visual: nearly transparent + blue shimmer
    this.tweens.add({ targets: this.playerSprite, alpha: 0.18, duration: 180 });
    const eyeGlowColor = 0x88eeff;
    this.playerEyeGlow?.setFillStyle(eyeGlowColor);

    // Ghost aura ring on the player container
    this.ghostAura = this.add.circle(0, -12, 36, 0x44aaff, 0.22).setDepth(200);
    this.player.add(this.ghostAura);
    this.tweens.add({ targets: this.ghostAura, alpha: 0.08, scale: 1.4, yoyo: true, repeat: -1, duration: 600, ease: 'Sine.easeInOut' });

    // Invincibility for the full duration
    this.stats.invincibleUntil = this.time.now + DURATION;

    this.cameras.main.flash(220, 68, 170, 255, false);
    this.showAnnounce('👻  GHOST MODE', '#44aaff', 36);

    // Phase particles trail — stored as class field so gameOver() can cancel it
    this.phaseTimer = this.time.addEvent({
      delay: 80, repeat: Math.floor(DURATION / 80),
      callback: () => {
        if (!this.player?.active || !this.vfxAllowed(1)) return;
        const ghost = this.add.image(this.player.x, this.player.y, this.playerSprite.texture.key, this.playerSprite.frame.name);
        ghost.setOrigin(0.5, 0.699).setScale(0.9).setTint(0x4488ff).setAlpha(0.3).setFlipX(this.playerSprite.flipX).setDepth(48);
        this.vfxCount++;
        this.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => { ghost.destroy(); this.vfxDone(); } });
      },
    });

    // Deactivate after DURATION
    this.ghostTimer = this.time.delayedCall(DURATION, () => {
      this.deactivatePhantomGhost();
    });
  }

  private deactivatePhantomGhost(): void {
    this.isGhostMode = false;
    this.phaseTimer?.remove(false);
    this.phaseTimer = null;
    this.ghostTimer?.remove(false);
    this.ghostTimer = null;

    // Restore visibility
    this.tweens.add({ targets: this.playerSprite, alpha: 1, duration: 280 });
    this.playerEyeGlow?.setFillStyle(this.champEyeColor);

    // Fade out aura
    if (this.ghostAura) {
      this.tweens.killTweensOf(this.ghostAura);
      this.tweens.add({
        targets: this.ghostAura, alpha: 0, duration: 400,
        onComplete: () => { this.ghostAura?.destroy(); this.ghostAura = null; },
      });
    }
    this.cameras.main.flash(150, 68, 170, 255, false);
    this.showAnnounce('GHOST MODE ENDED', '#888899', 24);
  }

  // ── VIPER — Laser Strike ──────────────────────────────────────────────────

  private activateViperLaser(): void {
    this.laserActive = true;
    this.powerCharge = 0;
    this.updatePowerBarUI();

    const ptr = this.input.activePointer;
    const aimAngle = Math.atan2(ptr.worldY - this.player.y, ptr.worldX - this.player.x);
    const dir = Math.cos(aimAngle) >= 0 ? 1 : -1;

    // Laser extends from player to the far edge of the world
    const startX = this.player.x;
    const startY = this.player.y + GUN_Y_OFFSET;
    const endX   = dir > 0 ? this.GAME_W * 2 + 50 : -50;
    const endY   = startY + Math.tan(aimAngle) * (endX - startX);

    // Screen shake + flash
    this.cameras.main.shake(180, 0.015);
    this.cameras.main.flash(200, 0, 255, 150, false);
    this.showAnnounce('⚡  LASER STRIKE', '#00ff88', 36);

    // Detect all enemies intersecting the laser line (within 34px height tolerance)
    (this.enemies.getChildren() as unknown as Enemy[]).forEach(enemy => {
      if (enemy.isDead || !enemy.active) return;
      // Check if enemy is in the laser's direction and within vertical band
      const inDir = dir > 0 ? enemy.x > startX : enemy.x < startX;
      if (!inDir) return;
      // Interpolate laser Y at enemy's X
      const t = (enemy.x - startX) / (endX - startX);
      const laserYAtEnemy = startY + t * (endY - startY);
      if (Math.abs(enemy.y - laserYAtEnemy) < 50) {
        const dmg = 380;
        enemy.hp -= dmg;
        this.showDamageNumber(enemy.x, enemy.y - 50, dmg);
        this.spawnImpactSparks(enemy.x, enemy.y, 0x00ff88);
        if (enemy.hp <= 0) this.killEnemy(enemy);
        else {
          // Hit flash
          enemy.sprite.setTint(0x00ffaa);
          this.time.delayedCall(80, () => { if (enemy.active && !enemy.isDead) enemy.sprite.setTint(enemy.baseTint); });
        }
      }
    });

    // Draw the laser beam using Graphics
    const laser = this.add.graphics().setDepth(250);
    // Outer glow
    laser.lineStyle(14, 0x00ff88, 0.28);
    laser.beginPath();
    laser.moveTo(startX, startY);
    laser.lineTo(endX, endY);
    laser.strokePath();
    // Mid glow
    laser.lineStyle(6, 0x00ffaa, 0.7);
    laser.beginPath();
    laser.moveTo(startX, startY);
    laser.lineTo(endX, endY);
    laser.strokePath();
    // Core
    laser.lineStyle(2, 0xffffff, 1);
    laser.beginPath();
    laser.moveTo(startX, startY);
    laser.lineTo(endX, endY);
    laser.strokePath();

    // Muzzle flash at start
    this.spawnMuzzleFlash(startX, startY, 0x00ff88, aimAngle);

    // Fade and destroy the laser line
    this.tweens.add({
      targets: laser, alpha: 0, duration: 600, ease: 'Power2',
      onComplete: () => laser.destroy(),
    });

    // Brief pause then re-enable
    this.time.delayedCall(300, () => { this.laserActive = false; });
  }

  private activateOverdrive(): void {
    this.isOverdrive = true;
    this.runOverdriveUsed = true;
    this.cancelReload();
    this.updatePowerBarUI();

    // ── Activation VFX ───────────────────────────────────────────────────────
    this.cameras.main.flash(300, 255, 210, 60, false);
    this.cameras.main.shake(240, 0.014);
    this.showAnnounce('⚡  OVERDRIVE  ⚡', '#ffdd00', 48);

    // Expanding shockwave ring
    const ring = this.vfxCircle(this.player.x, this.player.y, 20, 0xffaa00, 0.9, 200);
    this.tweens.add({ targets: ring, scaleX: 14, scaleY: 14, alpha: 0, duration: 560, ease: 'Power2.easeOut', onComplete: () => { ring.destroy(); this.vfxDone(); } });

    // Burst sparks (12 instead of 20)
    const burstCount = 12;
    if (this.vfxAllowed(burstCount)) {
      for (let i = 0; i < burstCount; i++) {
        const ang  = (i / burstCount) * Math.PI * 2;
        const dist = Phaser.Math.Between(45, 110);
        const p    = this.vfxCircle(this.player.x, this.player.y, Phaser.Math.Between(3, 6), i % 2 === 0 ? 0xffdd00 : 0xff8800, 1, 201);
        this.tweens.add({
          targets: p,
          x: this.player.x + Math.cos(ang) * dist,
          y: this.player.y + Math.sin(ang) * dist,
          alpha: 0, scale: 0.1,
          duration: 440 + Math.random() * 140, ease: 'Power2.easeOut',
          onComplete: () => { p.destroy(); this.vfxDone(); },
        });
      }
    }

    // Pulsing aura rings on player container
    this.playerAura = this.add.circle(0, -12, 40, 0xffaa00, 0.2).setDepth(-1);
    this.playerAuraOuter = this.add.circle(0, -12, 56, 0xffdd00, 0.0).setDepth(-1);
    this.player.add(this.playerAura);
    this.player.add(this.playerAuraOuter);
    this.tweens.add({
      targets: this.playerAura,
      alpha: { from: 0.12, to: 0.36 }, scale: { from: 0.86, to: 1.14 },
      yoyo: true, repeat: -1, duration: 540, ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: this.playerAuraOuter,
      alpha: { from: 0.04, to: 0.50 }, scale: { from: 0.9, to: 1.2 },
      yoyo: true, repeat: -1, duration: 370, ease: 'Sine.easeInOut',
    });

    // Orange player tint
    this.playerSprite.setTint(0xffcc33);

    // Drain bar over 5s + periodic sparks (50 ticks × 100ms)
    let tick = 0;
    this.overdriveTimer = this.time.addEvent({
      delay: 100, repeat: 49,
      callback: () => {
        this.powerCharge = Math.max(0, this.powerCharge - 2);
        this.updatePowerBarUI();
        // Every other tick spawn an ambient spark at the player
        if (tick++ % 2 === 0 && this.player?.active && this.vfxAllowed(1)) {
          const sx = this.player.x + Phaser.Math.Between(-22, 22);
          const sy = this.player.y + Phaser.Math.Between(-44, 2);
          const sp = this.vfxCircle(sx, sy, Phaser.Math.Between(2, 4), Math.random() > 0.5 ? 0xffdd00 : 0xff8800, 1, 201);
          this.tweens.add({ targets: sp, y: sy - 50, alpha: 0, scale: 0, duration: 440, ease: 'Power1.easeOut', onComplete: () => { sp.destroy(); this.vfxDone(); } });
        }
        if (this.powerCharge <= 0) this.deactivateOverdrive();
      },
    });
  }

  private deactivateOverdrive(): void {
    if (!this.isOverdrive) return;
    this.isOverdrive = false;
    this.powerCharge = 0;
    this.overdriveTimer?.remove(false);
    this.overdriveTimer = null;

    // Fade out aura rings
    [this.playerAura, this.playerAuraOuter].forEach(a => {
      if (!a) return;
      this.tweens.killTweensOf(a);
      this.tweens.add({ targets: a, alpha: 0, scale: 1.7, duration: 320, onComplete: () => a!.destroy() });
    });
    this.playerAura = null;
    this.playerAuraOuter = null;

    // Restore player body tint (use champion tint, not cosmetic preference)
    this.playerSprite.setTint(this.champBodyTint);

    this.cameras.main.flash(200, 90, 70, 20, false);
    this.showAnnounce('OVERDRIVE ENDED', '#886644', 30);
    this.updatePowerBarUI();
  }

  private showAnnounce(text: string, color: string, size = 42, fadeMs = 900): void {
    this.tweens.killTweensOf(this.waveAnnounce);
    this.waveAnnounce.setText(text).setColor(color).setFontSize(size).setAlpha(1);
    this.tweens.add({ targets: this.waveAnnounce, alpha: 0, duration: fadeMs, ease: 'Power2' });
  }

  private showKillStreak(label: string, color: string): void {
    const W  = this.GAME_W;
    const cy = this.GAME_H * 0.30;

    // Dark pill background
    const bg = this.add.rectangle(W / 2, cy, label.length * 18 + 64, 54, 0x000000, 0.72)
      .setScrollFactor(0).setDepth(510).setScale(0);
    // Coloured accent bar on left edge
    const bar = this.add.rectangle(W / 2 - (label.length * 9 + 32) + 4, cy, 5, 44, parseInt(color.replace('#', '0x')), 1)
      .setScrollFactor(0).setDepth(511).setAlpha(0);
    const txt = this.add.text(W / 2 + 8, cy, label, {
      fontSize: '28px', fontStyle: 'bold', color,
      stroke: '#000000', strokeThickness: 5,
    }).setScrollFactor(0).setDepth(511).setOrigin(0.5).setAlpha(0).setScale(1.6);

    // Pop in
    this.tweens.add({
      targets: [bg, bar, txt], alpha: 1, scale: 1,
      duration: 180, ease: 'Back.easeOut',
      onComplete: () => {
        // Pulse once
        this.tweens.add({ targets: [bg, bar, txt], scale: 1.06, yoyo: true, duration: 120 });
        // Float out
        this.tweens.add({
          targets: [bg, bar, txt], y: cy - 50, alpha: 0,
          duration: 700, delay: 800, ease: 'Cubic.easeIn',
          onComplete: () => { bg.destroy(); bar.destroy(); txt.destroy(); },
        });
      },
    });

    // Quick camera pulse zoom (subtle) on streaks 3+
    if (label !== 'DOUBLE KILL') {
      this.cameras.main.zoomTo(1.04, 120, 'Linear', false, (_c: unknown, p: number) => {
        if (p >= 1) this.cameras.main.zoomTo(1, 250, 'Linear');
      });
    }
  }

  private showBuffPopup(
    wx: number, wy: number, type: SupplyType,
    custom?: { headline: string; sub: string },
  ): void {
    const def = SUPPLY_DEFS[type];
    const col = def.color;
    const hex = '#' + col.toString(16).padStart(6, '0');

    const DISPLAY: Record<SupplyType, { headline: string; sub: string }> = {
      damage:     { headline: `${def.symbol}  DAMAGE BOOST`,    sub: 'ATK × 1.3' },
      firerate:   { headline: `${def.symbol}  FIRE RATE UP`,    sub: 'FIRE RATE × 1.3' },
      health:     { headline: `${def.symbol}  HEALTH RESTORED`, sub: '+40  HP' },
      maxhealth:  { headline: `${def.symbol}  MAX HP UP`,        sub: 'MAX HEALTH  +20' },
      triplejump: { headline: `${def.symbol}  TRIPLE JUMP`,      sub: 'EXTRA JUMP UNLOCKED' },
      ammo:       { headline: `${def.symbol}  AMMO REFILL`,      sub: 'ALL WEAPONS LOADED' },
    };
    const d = custom ?? DISPLAY[type];

    // Subtle camera flash tinted to buff colour
    const r = (col >> 16) & 0xff;
    const g = (col >> 8)  & 0xff;
    const b =  col        & 0xff;
    this.cameras.main.flash(150, Math.round(r / 3), Math.round(g / 3), Math.round(b / 3), false);

    // Expanding shockwave ring
    const ring = this.add.circle(wx, wy, 14, col, 0.8).setDepth(200);
    this.tweens.add({
      targets: ring, scaleX: 5.5, scaleY: 5.5, alpha: 0,
      duration: 400, ease: 'Power2.easeOut',
      onComplete: () => ring.destroy(),
    });

    // Starburst lines radiating outward
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.25;
      const len = Phaser.Math.Between(26, 58);
      const bar = this.add.rectangle(
        wx + Math.cos(ang) * 12,
        wy + Math.sin(ang) * 12,
        len, 2, col, 0.9,
      ).setDepth(200).setRotation(ang);
      this.tweens.add({
        targets: bar,
        x: wx + Math.cos(ang) * (12 + len),
        y: wy + Math.sin(ang) * (12 + len),
        alpha: 0, scaleX: 0.2,
        duration: 370, ease: 'Power1.easeOut',
        onComplete: () => bar.destroy(),
      });
    }

    // Quick white centre flash
    const flash = this.add.circle(wx, wy, 10, 0xffffff, 1).setDepth(202);
    this.tweens.add({
      targets: flash, scale: 3.5, alpha: 0,
      duration: 180, ease: 'Power1.easeOut',
      onComplete: () => flash.destroy(),
    });

    // Popup container — scales and moves as one unit
    const popup = this.add.container(wx, wy - 22).setDepth(201).setScale(0);

    // Glow layer: same text with thick coloured stroke = halo behind headline
    const glowTxt = this.add.text(1, 1, d.headline, {
      fontSize: '28px', fontStyle: 'bold',
      color: hex, stroke: hex, strokeThickness: 12,
    }).setOrigin(0.5).setAlpha(0.35);
    popup.add(glowTxt);

    // Main headline
    const headlineTxt = this.add.text(0, 0, d.headline, {
      fontSize: '26px', fontStyle: 'bold',
      color: hex, stroke: '#000000', strokeThickness: 5,
    }).setOrigin(0.5);
    popup.add(headlineTxt);

    // Value subtitle (hidden until headline settles)
    const subTxt = this.add.text(0, 32, d.sub, {
      fontSize: '14px', fontStyle: 'bold',
      color: '#ffffff', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setAlpha(0);
    popup.add(subTxt);

    // Phase 1 – pop in (scale 0 → 1.2 with overshoot)
    this.tweens.add({
      targets: popup,
      scale: { from: 0, to: 1.2 },
      duration: 230,
      ease: 'Back.easeOut',
      onComplete: () => {
        // Phase 2 – settle to 1.0
        this.tweens.add({ targets: popup, scale: 1, duration: 110, ease: 'Quad.easeOut' });
        // Phase 3 – float up and fade out after short hold
        this.tweens.add({
          targets: popup,
          y: wy - 130,
          alpha: 0,
          duration: 950,
          delay: 480,
          ease: 'Quad.easeIn',
          onComplete: () => popup.destroy(),
        });
        // Single heartbeat pulse during hold
        this.tweens.add({ targets: popup, scale: 1.06, yoyo: true, duration: 220, delay: 180 });
      },
    });

    // Subtitle fades in just after headline pops
    this.tweens.add({ targets: subTxt, alpha: 1, duration: 220, delay: 210 });
  }

  // ── Enemy spawning ─────────────────────────────────────────────────────────

  private spawnEnemy(type: EnemyType = 'normal'): void {
    let spawnX: number;
    let spawnY: number;
    if (type === 'boss') {
      spawnX = 600;
      spawnY = 410;
    } else {
      const pt = this.platformPoints[Phaser.Math.Between(0, this.platformPoints.length - 1)];
      spawnX = Phaser.Math.Clamp(pt.x + Phaser.Math.Between(-110, 110), 100, this.GAME_W * 2 - 100);
      spawnY = pt.y - 92;
    }

    // ── Per-type config ──────────────────────────────────────────────────────
    type EnemyCfg = { tint: number; hpMult: number; spriteScale: number; hpBarY: number; warpColor: number; hpBarW: number };
    const CFG: Record<EnemyType, EnemyCfg> = {
      normal:    { tint: 0xff6677, hpMult: 1.0, spriteScale: CHAR_SCALE,       hpBarY: -138, warpColor: 0xff4466, hpBarW: 40 },
      ogre:      { tint: 0xffdd22, hpMult: 3.5, spriteScale: CHAR_SCALE * 1.5, hpBarY: -195, warpColor: 0xffcc00, hpBarW: 60 },
      berserker: { tint: 0xff2211, hpMult: 0.8, spriteScale: CHAR_SCALE * 0.9, hpBarY: -128, warpColor: 0xff1100, hpBarW: 36 },
      boss:      { tint: 0x9933ff, hpMult: 16.0, spriteScale: CHAR_SCALE * 1.8, hpBarY: -220, warpColor: 0xaa55ff, hpBarW: 90 },
    };
    const cfg = CFG[type];
    const animPrefix = type === 'ogre' || type === 'boss' ? 'enemy2' : type === 'berserker' ? 'enemy4' : 'enemy';

    const container = this.add.container(spawnX, spawnY) as unknown as Enemy;

    const spr = this.add.sprite(0, 0, `${animPrefix}-idle-0`);
    spr.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(cfg.spriteScale);
    spr.setTint(cfg.tint);
    spr.play(`${animPrefix}-idle`);

    const hpBg  = this.add.rectangle(0, cfg.hpBarY, cfg.hpBarW + 4, 6, 0x222222);
    const hpBar = this.add.rectangle(0, cfg.hpBarY, cfg.hpBarW, 6, 0x00ff88);

    // Ogre gets a crown / label; berserker gets a horns indicator
    if (type === 'ogre') {
      const label = this.add.text(0, cfg.hpBarY - 12, 'OGRE', { fontSize: '10px', color: '#ffdd22', fontStyle: 'bold' }).setOrigin(0.5, 1);
      container.add(label);
    } else if (type === 'berserker') {
      const label = this.add.text(0, cfg.hpBarY - 12, '⚡BERSERKER', { fontSize: '9px', color: '#ff4422', fontStyle: 'bold' }).setOrigin(0.5, 1);
      container.add(label);
    }

    container.add([spr, hpBg, hpBar]);
    container.sprite    = spr;
    container.enemyType = type;
    container.baseTint  = cfg.tint;

    const hp = Math.round((45 + (this.wave - 1) * 22) * cfg.hpMult);
    container.hp = hp; container.maxHp = hp; container.hpBar = hpBar;
    container.isDead         = false;
    container.moveTimer      = 0;
    container.droppingThrough = false;
    container.lastDropTime   = 0;
    container.isCharging     = false;
    container.chargeTimer    = 0;
    container.chargeCooldown = 0;
    container.stunUntil      = 0;
    container.bossShockCd    = type === 'boss' ? 2000 : 0;

    container.setData('Enemy', true);
    this.physics.add.existing(container);
    const b = container.body as Phaser.Physics.Arcade.Body;
    if (type === 'boss') {
      b.setSize(56, 240); b.setOffset(-28, -195);
    } else if (type === 'ogre') {
      b.setSize(44, 200); b.setOffset(-22, -155);
    } else {
      b.setSize(32, 156); b.setOffset(-16, -115);
    }
    b.setGravityY(300);
    b.setCollideWorldBounds(false);
    this.enemies.add(container);

    const ec1 = this.physics.add.collider(container, this.groundGroup);
    const ec2 = this.physics.add.collider(container, this.platformGroup, undefined,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (eo: any) => !(eo as unknown as Enemy).droppingThrough && (eo.body as Phaser.Physics.Arcade.Body).velocity.y >= 0, this);
    container.enemyColliders = [ec1, ec2];

    // Warp-in VFX (container always ends at scale 1.0; sprite has its own scale)
    const targetScale = 1.0;
    container.setScale(0);
    this.tweens.add({ targets: container, scale: targetScale, duration: 280, ease: 'Back.easeOut' });
    const warpRing = this.add.circle(spawnX, spawnY, 16, cfg.warpColor, 0.75).setDepth(150);
    this.tweens.add({ targets: warpRing, scale: type === 'boss' ? 8 : type === 'ogre' ? 6 : 4, alpha: 0, duration: 400, ease: 'Power2.easeOut', onComplete: () => warpRing.destroy() });
    for (let i = 0; i < 8; i++) {
      const wa = (i / 8) * Math.PI * 2;
      const wp = this.add.circle(spawnX, spawnY, 4, cfg.warpColor, 1).setDepth(150);
      this.tweens.add({ targets: wp, x: spawnX + Math.cos(wa) * 50, y: spawnY + Math.sin(wa) * 50, alpha: 0, scale: 0, duration: 320, ease: 'Power2.easeOut', onComplete: () => wp.destroy() });
    }
  }

  // ── Enemy AI ───────────────────────────────────────────────────────────────

  private updateEnemies(delta: number): void {
    this.enemies.getChildren().forEach(obj => {
      const enemy = obj as unknown as Enemy;
      if (enemy.isDead) return;
      const body = enemy.body as Phaser.Physics.Arcade.Body;

      // Kill enemies that fall off the map
      if (enemy.y > this.GAME_H + VOID_KILL_Y) {
        this.killEnemy(enemy);
        return;
      }

      if (this.time.now < enemy.stunUntil) {
        body.setVelocity(0, 0);
      } else {
        switch (enemy.enemyType) {
          case 'ogre':      this.updateOgreAI(enemy, body, delta); break;
          case 'berserker': this.updateBerserkerAI(enemy, body, delta); break;
          case 'boss':     this.updateBossAI(enemy, body, delta); break;
          default:          this.updateNormalAI(enemy, body, delta); break;
        }
      }

      const hpBarW = enemy.enemyType === 'boss' ? 90 : enemy.enemyType === 'ogre' ? 60 : enemy.enemyType === 'berserker' ? 36 : 40;
      const ratio  = enemy.hp / enemy.maxHp;
      enemy.hpBar.setScale(ratio, 1);
      enemy.hpBar.setX(-(hpBarW / 2) * (1 - ratio));
      enemy.hpBar.setFillStyle(ratio > 0.5 ? 0x00ff88 : ratio > 0.25 ? 0xffaa00 : 0xff2222);

      // ── Danger Zone: flash white when below 10% HP ──
      if (ratio > 0 && ratio <= 0.10 && enemy.sprite) {
        const flash = Math.sin(this.time.now * 0.012) > 0;
        enemy.sprite.setTint(flash ? 0xffffff : enemy.baseTint);
      }

      this.updateEnemyAnimation(enemy);
    });
  }

  // Drop the enemy through a one-way platform when the player is below.
  // Uses the same flag the process callback already checks.
  private enemyDropThrough(enemy: Enemy, body: Phaser.Physics.Arcade.Body): void {
    if (enemy.droppingThrough) return;
    const now = this.time.now;
    if (now - enemy.lastDropTime < 1400) return;   // per-enemy cooldown
    enemy.droppingThrough = true;
    enemy.lastDropTime    = now;
    body.setVelocityY(140);   // small downward nudge to leave the platform surface
    this.time.delayedCall(360, () => {
      if (enemy.active && !enemy.isDead) enemy.droppingThrough = false;
    });
  }

  private updateNormalAI(enemy: Enemy, body: Phaser.Physics.Arcade.Body, delta: number): void {
    const dx   = this.player.x - enemy.x;
    const dy   = this.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const speed = 80 + (this.wave - 1) * 10;
    if (body.blocked.down && dy > 90) this.enemyDropThrough(enemy, body);
    if (body.blocked.down && enemy.y < this.player.y - 50 && Math.abs(dx) < 160) {
      this.enemyDropThrough(enemy, body);
    }
    const canWallJump = enemy.y >= this.player.y - 40;
    if (dist > 35) {
      body.setVelocityX((dx > 0 ? 1 : -1) * speed);
      if (canWallJump && (body.blocked.right || body.blocked.left) && body.blocked.down) body.setVelocityY(-320);
      enemy.moveTimer += delta;
      if (canWallJump && enemy.moveTimer > 2000 && body.blocked.down && Math.abs(dy) > 80) {
        body.setVelocityY(-340); enemy.moveTimer = 0;
      }
    } else {
      body.setVelocityX(0);
    }
  }

  private updateOgreAI(enemy: Enemy, body: Phaser.Physics.Arcade.Body, delta: number): void {
    const dx   = this.player.x - enemy.x;
    const dy   = this.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.max(30, 45 + (this.wave - 1) * 5);
    if (body.blocked.down && dy > 90) this.enemyDropThrough(enemy, body);
    if (body.blocked.down && enemy.y < this.player.y - 50 && Math.abs(dx) < 160) {
      this.enemyDropThrough(enemy, body);
    }
    const canWallJump = enemy.y >= this.player.y - 40;
    if (dist > 45) {
      body.setVelocityX((dx > 0 ? 1 : -1) * speed);
      if (canWallJump && (body.blocked.right || body.blocked.left) && body.blocked.down) body.setVelocityY(-260);
      enemy.moveTimer += delta;
      if (canWallJump && enemy.moveTimer > 3200 && body.blocked.down && Math.abs(dy) > 80) {
        body.setVelocityY(-280); enemy.moveTimer = 0;
      }
    } else {
      body.setVelocityX(0);
    }
  }

  private updateBossAI(enemy: Enemy, body: Phaser.Physics.Arcade.Body, delta: number): void {
    const dx   = this.player.x - enemy.x;
    const dy   = this.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const speed = Math.max(38, 52 + (this.wave - 1) * 4);

    enemy.bossShockCd -= delta;
    if (body.blocked.down && dy > 100) this.enemyDropThrough(enemy, body);
    if (body.blocked.down && enemy.y < this.player.y - 55 && Math.abs(dx) < 180) {
      this.enemyDropThrough(enemy, body);
    }

    const canWallJump = enemy.y >= this.player.y - 35;
    if (dist > 55) {
      body.setVelocityX((dx > 0 ? 1 : -1) * speed);
      if (canWallJump && (body.blocked.right || body.blocked.left) && body.blocked.down) body.setVelocityY(-200);
      enemy.moveTimer += delta;
      if (enemy.moveTimer > 3500 && body.blocked.down) {
        body.setVelocityY(-180);
        enemy.moveTimer = 0;
        this.cameras.main.shake(100, 0.007);
      }
    } else {
      body.setVelocityX(0);
    }

    if (this.gameMode !== 'pvp' && body.blocked.down && enemy.bossShockCd <= 0) {
      enemy.bossShockCd = 5500 + this.wave * 120;
      this.triggerBossShockwave(enemy);
    }
  }

  /** Horde only: progress bar + label when boss shockwave is about to fire */
  private updateBossShockWarning(): void {
    const hide = (): void => {
      this.bossShockWarnBg.setVisible(false);
      this.bossShockWarnFill.setVisible(false);
      this.bossShockWarnTxt.setVisible(false);
    };
    if (this.gameMode === 'pvp' || this.stats.health <= 0) {
      hide();
      return;
    }
    let boss: Enemy | null = null;
    for (const obj of this.enemies.getChildren()) {
      const e = obj as unknown as Enemy;
      if (!e.isDead && e.active && e.enemyType === 'boss') {
        boss = e;
        break;
      }
    }
    if (!boss) {
      hide();
      return;
    }
    const WARN_MS = 2000;
    const cd = boss.bossShockCd;
    if (cd > WARN_MS || cd <= 0) {
      hide();
      return;
    }
    const t = Phaser.Math.Clamp(1 - cd / WARN_MS, 0.04, 1);
    this.bossShockWarnBg.setVisible(true);
    this.bossShockWarnFill.setVisible(true);
    this.bossShockWarnTxt.setVisible(true);
    this.bossShockWarnFill.width = 200 * t;
    const urgent = cd < 750;
    const pulse = urgent ? 1 + Math.sin(this.time.now * 0.025) * 0.12 : 1;
    this.bossShockWarnTxt.setScale(pulse);
    this.bossShockWarnTxt.setColor(urgent ? '#ff5555' : '#ee88cc');
  }

  private triggerBossShockwave(enemy: Enemy): void {
    if (this.gameMode === 'pvp') return;
    this.playSound('sfx-boss-shockwave', { volume: 0.78, rate: 0.52 });
    this.cameras.main.shake(280, 0.014);
    this.cameras.main.flash(160, 120, 60, 200, false);
    const r = 300;
    const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.x, enemy.y);
    if (d > r || this.time.now < this.stats.invincibleUntil || this.stats.health <= 0) return;
    const dmg = 28 + this.wave * 4;
    this.stats.health = Math.max(0, this.stats.health - dmg);
    this.stats.invincibleUntil = this.time.now + 700;
    this.showDamageNumber(this.player.x, this.player.y - 50, dmg);
    this.updateHealthBar();
    this.playSound('sfx-player-damage', { volume: 0.55 });
    this.cameras.main.shake(120, 0.009);
    if (this.stats.health <= 0) this.gameOver();
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const ring = this.add.circle(enemy.x, enemy.y, 8, 0xcc66ff, 0.85).setDepth(120);
      this.tweens.add({
        targets: ring,
        x: enemy.x + Math.cos(ang) * r * 0.9,
        y: enemy.y + Math.sin(ang) * r * 0.9,
        alpha: 0, scale: 0.2,
        duration: 420, ease: 'Power2',
        onComplete: () => ring.destroy(),
      });
    }
  }

  private updateBerserkerAI(enemy: Enemy, body: Phaser.Physics.Arcade.Body, delta: number): void {
    const dx   = this.player.x - enemy.x;
    const dy   = this.player.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    const dir  = dx > 0 ? 1 : -1;
    if (body.blocked.down && dy > 90 && !enemy.isCharging) this.enemyDropThrough(enemy, body);
    if (body.blocked.down && !enemy.isCharging && enemy.y < this.player.y - 50 && Math.abs(dx) < 160) {
      this.enemyDropThrough(enemy, body);
    }
    const canWallJump = enemy.y >= this.player.y - 40;

    enemy.chargeTimer   -= delta;
    enemy.chargeCooldown -= delta;

    if (enemy.isCharging) {
      if (body.blocked.left || body.blocked.right || dist < 30) {
        enemy.isCharging    = false;
        enemy.chargeCooldown = Math.max(800, 2200 - this.wave * 80);
      }
      if (canWallJump && (body.blocked.right || body.blocked.left) && body.blocked.down) body.setVelocityY(-350);
    } else {
      const speed = 130 + (this.wave - 1) * 15;
      if (dist > 40) {
        body.setVelocityX(dir * speed);
        if (canWallJump && (body.blocked.right || body.blocked.left) && body.blocked.down) body.setVelocityY(-340);
        if (enemy.chargeCooldown <= 0 && dist < 400 && dist > 80) {
          this.startBerserkerCharge(enemy, body, dir);
        }
      } else {
        body.setVelocityX(0);
      }
    }
  }

  private startBerserkerCharge(enemy: Enemy, body: Phaser.Physics.Arcade.Body, dir: number): void {
    enemy.isCharging    = true;
    enemy.chargeCooldown = Math.max(800, 2200 - this.wave * 80);
    const chargeSpeed = 420 + (this.wave - 1) * 30;
    body.setVelocityX(dir * chargeSpeed);
    // Brief flash + screen shake to signal charge
    enemy.sprite.setTint(0xff0000);
    this.time.delayedCall(80, () => {
      if (enemy.active && !enemy.isDead) enemy.sprite.setTint(enemy.baseTint);
    });
    this.cameras.main.shake(80, 0.003);
    // Charge trail flicker
    for (let i = 0; i < 3; i++) {
      this.time.delayedCall(i * 50, () => {
        if (!enemy.active) return;
        const ghost = this.add.sprite(enemy.x, enemy.y, 'enemy4-walk-0');
        ghost.setOrigin(0.5, CHAR_ORIGIN_Y).setScale(CHAR_SCALE * 0.9).setTint(0xff4422).setAlpha(0.45).setDepth(5);
        ghost.setFlipX(enemy.sprite.flipX);
        this.tweens.add({ targets: ghost, alpha: 0, duration: 180, onComplete: () => ghost.destroy() });
      });
    }
  }

  // ── Supply collection ──────────────────────────────────────────────────────

  private checkSupplyPickups(): void {
    const pickupRadius = PLAYER_RADIUS + SUPPLY_RADIUS + 4;
    // Snapshot array before iterating — onPickupSupply calls supply.destroy() which mutates the live array
    [...this.suppliesGroup.getChildren()].forEach(obj => {
      const supply = obj as unknown as Supply;
      if (supply.collected) return;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, supply.x, supply.y);
      if (dist <= pickupRadius) {
        this.onPickupSupply(supply);
      }
    });
  }

  private onPickupSupply(supplyObj: unknown): void {
    const supply = supplyObj as Supply;
    if (supply.collected) return;
    supply.collected = true;
    this.playSound('sfx-pickup', { volume: 0.6 });

    const type = supply.supplyType;
    const def  = SUPPLY_DEFS[type];
    this.stats.buffs.push(type);
    let skipDefaultBuffPopup = false;

    switch (type) {
      case 'damage':
        if (this.stats.damageMulti >= 3.0) {
          const bonus = 350 + this.wave * 50;
          this.score += bonus;
          this.scoreText.setText(`Score: ${this.score}`);
          skipDefaultBuffPopup = true;
          this.showBuffPopup(supply.x, supply.y, 'damage', {
            headline: '⚡ MAX DAMAGE',
            sub:      `Capped — +${bonus} score`,
          });
        } else {
          this.stats.damageMulti = Math.min(3.0, +(this.stats.damageMulti + 0.3).toFixed(1));
        }
        break;
      case 'firerate':
        if (this.stats.fireRateMulti >= 3.0) {
          const bonus = 350 + this.wave * 50;
          this.score += bonus;
          this.scoreText.setText(`Score: ${this.score}`);
          skipDefaultBuffPopup = true;
          this.showBuffPopup(supply.x, supply.y, 'firerate', {
            headline: '⚡ MAX FIRE RATE',
            sub:      `Capped — +${bonus} score`,
          });
        } else {
          this.stats.fireRateMulti = Math.min(3.0, +(this.stats.fireRateMulti + 0.3).toFixed(1));
        }
        break;
      case 'health':
        this.stats.health = Math.min(this.stats.maxHealth, this.stats.health + 40);
        this.updateHealthBar();
        break;
      case 'maxhealth':
        this.stats.maxHealth += 20;
        this.stats.health = Math.min(this.stats.health + 20, this.stats.maxHealth);
        this.updateHealthBar();
        break;
      case 'triplejump':
        this.stats.maxJumps = Math.min(4, this.stats.maxJumps + 1);
        break;
      case 'ammo':
        // Refill reserve for ALL weapons; also auto-reload current if mag is empty
        (Object.keys(this.magAmmo) as WeaponKey[]).forEach(k => {
          this.reserveAmmo[k] = this.MAX_RESERVE[k];
        });
        this.cancelReload();
        this.updateAmmoHUD();
        break;
    }

    this.updateWeaponUI();
    this.updateStatsPanel();

    this.spawnPickupEffect(supply.x, supply.y, def.color);
    if (!skipDefaultBuffPopup) this.showBuffPopup(supply.x, supply.y, type);
    supply.destroy();
  }

  // ── Wave spawning ──────────────────────────────────────────────────────────

  private updateSpawner(delta: number): void {
    this.enemySpawnTimer += delta;
    if (this.enemySpawnTimer >= this.enemySpawnInterval) {
      this.enemySpawnTimer = 0;
      if (this.enemies.getLength() < 12) {
        const pool = this.buildWaveSpawnList(this.wave, false); // no boss in interval spawns
        const type = pool[Phaser.Math.Between(0, pool.length - 1)];
        this.spawnEnemy(type);
      }
    }
  }

  private updateSupplySpawner(delta: number): void {
    this.supplySpawnTimer += delta;
    if (this.supplySpawnTimer >= this.supplySpawnInterval) {
      this.supplySpawnTimer = 0;
      // Max 4 supplies on map at once
      if (this.suppliesGroup.getLength() < 4) this.spawnSupply();
    }
  }

  // ── Collision callbacks ────────────────────────────────────────────────────

  private onBulletHitPlayer(bulletObj: Phaser.GameObjects.GameObject, playerObj: Phaser.GameObjects.GameObject): void {
    const bullet = bulletObj as unknown as Bullet;
    if (!bullet.active || !bullet.shooterId) return;
    const hitP1 = playerObj === this.player;
    const hitP2 = playerObj === this.player2;
    if (hitP1 && bullet.shooterId !== 2) return; // P1 hit by non-P2 bullet
    if (hitP2 && bullet.shooterId !== 1) return; // P2 hit by non-P1 bullet
    bullet.destroy();

    const dmg = bullet.damage;
    if (hitP1) {
      if (this.time.now < this.stats.invincibleUntil) return;
      this.stats.invincibleUntil = this.time.now + 400;
      this.stats.health = Math.max(0, this.stats.health - dmg);
      this.showDamageNumber(this.player.x, this.player.y - 40, dmg);
      this.playSound('sfx-player-damage', { volume: 0.45 });
      this.updateHealthBar();
      if (this.stats.health <= 0) this.onPvPDeath(1);
    } else if (hitP2) {
      this.p2Stats.health = Math.max(0, this.p2Stats.health - dmg);
      this.showDamageNumber(this.player2!.x, this.player2!.y - 40, dmg);
      this.playSound('sfx-player-damage', { volume: 0.45 });
      if (this.p2Stats.health <= 0) this.onPvPDeath(2);
    }
  }

  private onPvPDeath(deadPlayer: 1 | 2): void {
    const killer = deadPlayer === 1 ? 2 : 1;
    if (killer === 1) {
      this.p1Kills++;
      this.p2RespawnAt = this.time.now + 2500;
      (this.player2!.body as Phaser.Physics.Arcade.Body).enable = false;
      this.player2!.setAlpha(0.4);
    } else {
      this.p2Kills++;
      this.p1RespawnAt = this.time.now + 2500;
      this.playerBody.enable = false;
      this.player.setAlpha(0.4);
    }
    this.updatePvPHUD();
    if (this.p1Kills >= this.pvpWinKills || this.p2Kills >= this.pvpWinKills) {
      this.time.delayedCall(800, () => this.pvpGameOver());
    }
  }

  private pvpGameOver(): void {
    const winner = this.p1Kills >= this.pvpWinKills ? 1 : 2;
    this.showAnnounce(`P${winner} WINS!`, winner === 1 ? '#4488ff' : '#ff6644', 52);
    this.time.delayedCall(2500, () => this.goToLobby(false));
  }

  private onBulletHitEnemy(bulletObj: Phaser.GameObjects.GameObject, enemyObj: Phaser.GameObjects.GameObject): void {
    const bullet = bulletObj as unknown as Bullet;
    const enemy  = enemyObj  as unknown as Enemy;
    if (enemy.isDead || !bullet.active) return;

    const bx        = bullet.x;
    const by        = bullet.y;
    const bulletDmg = bullet.damage;   // copy before destroy() clears the object
    bullet.destroy();

    enemy.hp -= bulletDmg;
    this.spawnHitEffect(enemy.x, enemy.y);
    this.showDamageNumber(enemy.x, enemy.y - 28, bulletDmg);
    this.addPowerCharge(7);   // gain power on each hit

    // Impact sparks at the bullet contact point
    this.spawnImpactSparks(bx, by, BASE_WEAPONS[this.currentWeapon].bulletColor);

    // White flash then back to enemy tint
    if (enemy.sprite && !enemy.isDead) {
      const px = this.enemyAnimPrefix(enemy);
      enemy.sprite.setTint(0xffffff);
      this.time.delayedCall(65, () => {
        if (enemy.active && !enemy.isDead) enemy.sprite.setTint(enemy.baseTint);
      });
      enemy.sprite.off('animationcomplete');
      enemy.sprite.play(`${px}-hit`);
      enemy.sprite.once('animationcomplete', () => {
        if (!enemy.isDead && enemy.active) {
          const vx = Math.abs((enemy.body as Phaser.Physics.Arcade.Body).velocity.x);
          enemy.sprite.play(vx > 20 ? `${px}-walk` : `${px}-idle`);
        }
      });
    }

    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private onPlayerHitEnemy(_p: Phaser.GameObjects.GameObject, enemyObj: Phaser.GameObjects.GameObject): void {
    const enemy = enemyObj as unknown as Enemy;
    if (enemy.isDead) return;
    // 500ms invincibility window so contact damage doesn't fire every frame
    if (this.time.now < this.stats.invincibleUntil) return;
    this.stats.invincibleUntil = this.time.now + 500;
    const contactDmg = enemy.enemyType === 'boss' ? 45 : enemy.enemyType === 'ogre' ? 30 : enemy.enemyType === 'berserker' && enemy.isCharging ? 40 : 15;
    this.stats.health = Math.max(0, this.stats.health - contactDmg);
    this.playSound('sfx-player-damage', { volume: 0.45 });
    this.updateHealthBar();
    this.updateStatsPanel();
    // ── Knockback with Directional Influence (15%) ──
    const dx = this.player.x - enemy.x;
    let kbX = dx > 0 ? 300 : -300;
    let kbY = -250;
    const left  = this.cursors.left.isDown  || this.wasd.left.isDown;
    const right = this.cursors.right.isDown || this.wasd.right.isDown;
    const up    = this.cursors.up.isDown    || this.wasd.up.isDown;
    const down  = this.wasd.down.isDown     || this.cursors.down.isDown;
    if (left)  kbX -= Math.abs(kbX) * 0.15;
    if (right) kbX += Math.abs(kbX) * 0.15;
    if (up)    kbY -= Math.abs(kbY) * 0.15;
    if (down)  kbY += Math.abs(kbY) * 0.15;
    this.playerBody.setVelocity(kbX, kbY);
    // Screen shake + red vignette flash on taking damage
    this.cameras.main.shake(190, 0.007);
    this.cameras.main.flash(120, 180, 0, 0, false);
    this.tweens.killTweensOf(this.damageVignette);
    this.damageVignette.setAlpha(0.55);
    this.tweens.add({ targets: this.damageVignette, alpha: 0, duration: 500, ease: 'Power2' });
    if (this.stats.health <= 0) this.gameOver();
  }

  private killEnemy(enemy: Enemy): void {
    if (enemy.isDead) return;
    enemy.isDead = true;
    (enemy.body as Phaser.Physics.Arcade.Body).enable = false;
    // Remove per-enemy colliders from the physics world so they don't accumulate
    enemy.enemyColliders?.forEach(c => this.physics.world.removeCollider(c));
    enemy.enemyColliders = [];
    const scoreBonus = enemy.enemyType === 'boss' ? 800 : enemy.enemyType === 'ogre' ? 350 : enemy.enemyType === 'berserker' ? 200 : 100;
    this.kills++; this.waveKills++; this.score += scoreBonus * this.wave;
    this.scoreText.setText(`Score: ${this.score}`);
    this.killsText.setText(`Kills: ${this.kills}`);
    const powerBonus = enemy.enemyType === 'boss' ? 80 : enemy.enemyType === 'ogre' ? 40 : enemy.enemyType === 'berserker' ? 25 : 18;
    this.addPowerCharge(powerBonus);   // bonus power for finishing a kill
    this.playSound('sfx-enemy-death', { volume: 0.6 });
    this.spawnDeathEffect(enemy.x, enemy.y);
    if (enemy.enemyType === 'boss') this.showAnnounce('👑 BOSS DEFEATED', '#aa55ff', 48, 4200);

    // ── Kill streak tracking ──────────────────────────────────────────────
    const nowT = this.time.now;
    this.killStreak = (nowT - this.lastKillTime < this.STREAK_WINDOW) ? this.killStreak + 1 : 1;
    this.lastKillTime = nowT;
    const STREAK_DEFS: Record<number, [string, string]> = {
      2: ['DOUBLE KILL',    '#ffff44'],
      3: ['TRIPLE KILL',    '#ff9900'],
      4: ['QUAD KILL',      '#ff5500'],
      5: ['RAMPAGE',        '#ff2200'],
    };
    const sd = STREAK_DEFS[this.killStreak];
    if (sd)                       this.showKillStreak(sd[0], sd[1]);
    else if (this.killStreak > 5) this.showKillStreak(`UNSTOPPABLE  ×${this.killStreak}`, '#ff00cc');

    this.cameras.main.flash(90, 255, 140, 30, false);

    if (enemy.sprite) {
      const px = this.enemyAnimPrefix(enemy);
      enemy.sprite.off('animationcomplete');
      enemy.sprite.setTint(enemy.baseTint);
      enemy.sprite.play(`${px}-death`);
      enemy.sprite.once('animationcomplete', () => {
        if (enemy.active) enemy.destroy();
      });
    } else {
      enemy.destroy();
    }

    if (this.waveKills >= this.killsPerWave) this.nextWave();
  }

  private nextWave(): void {
    this.wave++;
    this.waveKills = 0;
    this.killsPerWave = 5 + this.wave * 2;
    this.enemySpawnInterval = Math.max(1000, 3000 - (this.wave - 1) * 200);
    this.waveText.setText(`Wave: ${this.wave}`);
    this.updateStatsPanel();

    const isBossWave = this.wave % 5 === 0;
    const spawnList  = this.buildWaveSpawnList(this.wave, true);
    const runSpawns = (): void => {
      spawnList.forEach((type, i) => {
        this.time.delayedCall(i * 400, () => this.spawnEnemy(type));
      });
      this.time.delayedCall(600, () => this.spawnSupply());
    };

    if (isBossWave) {
      this.showAnnounce('⚠ BOSS APPROACHING ⚠', '#ff3366', 56, 2600);
      this.time.delayedCall(2800, () => {
        this.showAnnounce(`WAVE ${this.wave} — BOSS`, '#dd88ff', 50, 1600);
        runSpawns();
      });
    } else {
      this.showAnnounce(`WAVE ${this.wave}`, '#ffffff', 52);
      runSpawns();
    }
  }

  private buildWaveSpawnList(wave: number, includeBoss: boolean): EnemyType[] {
    const list: EnemyType[] = [];
    if (includeBoss && wave % 5 === 0) list.push('boss');
    const count = Math.min(3 + wave, 10);
    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      let type: EnemyType = 'normal';
      if (wave >= 2 && roll < (wave >= 4 ? 0.30 : 0.15)) {
        type = 'ogre';
      } else if (wave >= 3 && roll < (wave >= 4 ? 0.55 : 0.35)) {
        type = 'berserker';
      }
      list.push(type);
    }
    return list;
  }

  // ── Crosshair update ───────────────────────────────────────────────────────

  private updateCrosshair(): void {
    const p = this.input.activePointer;
    this.crosshair.setPosition(p.worldX, p.worldY);
    const colors: Record<WeaponKey, number> = { pistol: 0xffff00, smg: 0xffaa00, ak: 0xff6600, sniper: 0x00ffff, shotgun: 0xff4455 };
    this.drawCrosshairShape(colors[this.currentWeapon]);
  }

  // ── Grenades ───────────────────────────────────────────────────────────────

  private throwGrenade(): void {
    const now = this.time.now;
    if (now - this.lastGrenadeTime < GRENADE_COOLDOWN) return;
    this.lastGrenadeTime = now;

    const pointer = this.input.activePointer;
    const angle   = Math.atan2(
      pointer.worldY - (this.player.y + GUN_Y_OFFSET),
      pointer.worldX - this.player.x,
    );

    // Grenade sprite (from the weapons pack)
    const circle = this.add.image(this.player.x, this.player.y, 'grenade') as unknown as Phaser.GameObjects.Arc;
    (circle as unknown as Phaser.GameObjects.Image).setScale(0.18).setOrigin(0.5).setDepth(52);
    this.physics.add.existing(circle);
    const body = circle.body as Phaser.Physics.Arcade.Body;
    // Small circle body centred on the sprite (sprite is ~50px wide at 0.18 scale ≈ 9px radius)
    body.setCircle(8, -8, -8);
    body.setGravityY(380);
    body.setBounce(0.38);
    body.setCollideWorldBounds(true);
    body.setVelocity(
      Math.cos(angle) * 520,
      Math.sin(angle) * 520 - 90,
    );

    // Spin the sprite while in flight
    this.tweens.add({
      targets: circle, angle: 360 * 4,
      duration: GRENADE_FUSE, ease: 'Linear',
    });

    // Countdown text floating above the grenade
    const countText = this.add.text(circle.x, circle.y - 18, '3', {
      fontSize: '14px', color: '#ffffff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(53);

    const c1 = this.physics.add.collider(circle, this.groundGroup);
    const c2 = this.physics.add.collider(circle, this.platformGroup, undefined,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (go: any) => (go.body as Phaser.Physics.Arcade.Body).velocity.y >= 0, this,
    );

    this.grenades.push({ circle, body, countText, birthTime: now, lastCount: 3, colliders: [c1, c2] });
  }

  private updateGrenades(time: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      const elapsed   = time - g.birthTime;
      const remaining = Math.max(0, Math.ceil((GRENADE_FUSE - elapsed) / 1000));

      // Keep text pinned above the grenade
      g.countText.setPosition(g.circle.x, g.circle.y - 18);

      if (remaining < g.lastCount) {
        g.lastCount = remaining;
        g.countText.setText(remaining.toString());
        // Colour shifts orange → red as fuse burns down
        g.countText.setColor(remaining <= 1 ? '#ff2200' : remaining <= 2 ? '#ff8800' : '#ffffff');
        // Pulse the number
        this.tweens.add({ targets: g.countText, scaleX: 1.8, scaleY: 1.8, duration: 80, yoyo: true, ease: 'Power2' });
      }

      if (elapsed >= GRENADE_FUSE) {
        this.explodeGrenade(g);
        this.grenades.splice(i, 1);
      }
    }
  }

  private explodeGrenade(g: GrenadeData): void {
    const x = g.circle.x;
    const y = g.circle.y;
    this.playSound('sfx-explosion', { volume: 0.7 });

    g.colliders.forEach(c => this.physics.world.removeCollider(c));
    this.tweens.killTweensOf(g.circle);
    g.circle.destroy();
    g.countText.destroy();

    // ── Explosion camera shake (scaled by distance to player) ──────────
    const distToPlayer = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y);
    const shakeFalloff = Phaser.Math.Clamp(1 - distToPlayer / 800, 0.15, 1);
    this.cameras.main.shake(Math.round(320 * shakeFalloff), 0.013 * shakeFalloff);

    // ── Shockwave ring ──
    const ring = this.add.circle(x, y, 12, 0xff7700, 0.85).setDepth(60);
    this.tweens.add({
      targets: ring,
      scaleX: GRENADE_RADIUS / 6, scaleY: GRENADE_RADIUS / 6, alpha: 0,
      duration: 380, ease: 'Power2.easeOut',
      onComplete: () => ring.destroy(),
    });

    // ── Inner fireball ──
    const fireball = this.add.circle(x, y, GRENADE_RADIUS * 0.35, 0xffcc44, 0.92).setDepth(61);
    this.tweens.add({
      targets: fireball, scaleX: 0, scaleY: 0, alpha: 0,
      duration: 220, ease: 'Power3.easeIn',
      onComplete: () => fireball.destroy(),
    });

    // ── Debris sparks ──
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spark = this.add.rectangle(x, y, 5, 5, Phaser.Math.Between(0, 1) ? 0xff6600 : 0xffcc00).setDepth(59);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(a) * Phaser.Math.Between(50, GRENADE_RADIUS),
        y: y + Math.sin(a) * Phaser.Math.Between(50, GRENADE_RADIUS),
        alpha: 0, duration: Phaser.Math.Between(300, 500), ease: 'Power2',
        onComplete: () => spark.destroy(),
      });
    }

    // ── AOE damage with distance falloff + knockback ──
    const enemies = this.enemies.getChildren() as unknown as Enemy[];
    for (const enemy of enemies) {
      if (!enemy.active || enemy.isDead) continue;
      const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
      if (dist > GRENADE_RADIUS) continue;

      const falloff = 1 - dist / GRENADE_RADIUS;
      const dmg = Math.max(1, Math.round(GRENADE_DAMAGE * falloff * this.stats.damageMulti));
      enemy.hp -= dmg;
      this.showDamageNumber(enemy.x, enemy.y - 20, dmg);

      // Radial knockback
      const kb  = Math.atan2(enemy.y - y, enemy.x - x);
      (enemy.body as Phaser.Physics.Arcade.Body).setVelocity(
        Math.cos(kb) * 320 * falloff,
        Math.sin(kb) * 320 * falloff - 120,
      );

      if (enemy.hp <= 0) {
        this.runGrenadeKills++;
        this.killEnemy(enemy);
      } else if (enemy.sprite) {
        const px = this.enemyAnimPrefix(enemy);
        enemy.sprite.off('animationcomplete');
        enemy.sprite.play(`${px}-hit`);
        enemy.sprite.once('animationcomplete', () => {
          if (!enemy.isDead && enemy.active) {
            const vx = Math.abs((enemy.body as Phaser.Physics.Arcade.Body).velocity.x);
            enemy.sprite.play(vx > 20 ? `${px}-walk` : `${px}-idle`);
          }
        });
      }
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  private cleanupBullets(): void {
    this.bullets.getChildren().forEach(obj => {
      const b = (obj as Phaser.GameObjects.Rectangle).body as Phaser.Physics.Arcade.Body;
      if (b && (b.x < -200 || b.x > this.GAME_W * 2 + 200 || b.y < -200 || b.y > this.GAME_H + VOID_KILL_Y + 150)) {
        (obj as Phaser.GameObjects.Rectangle).destroy();
      }
    });
    // Also rotate flying rockets to face their direction
    this.rockets.getChildren().forEach(obj => {
      const r = obj as Phaser.GameObjects.Image;
      const body = r.body as Phaser.Physics.Arcade.Body;
      if (!body) return;
      if (body.x < -200 || body.x > this.GAME_W * 2 + 200 || body.y < -200 || body.y > this.GAME_H + VOID_KILL_Y + 150) {
        r.destroy(); return;
      }
      r.setRotation(Math.atan2(body.velocity.y, body.velocity.x) + Math.PI / 2);
    });
  }

  // ── Health bar ─────────────────────────────────────────────────────────────

  private updateHealthBar(): void {
    const ratio = this.stats.health / this.stats.maxHealth;
    this.healthBar.setScale(ratio, 1);
    this.healthBar.setX(120 - 100 * (1 - ratio));
    this.healthBar.setFillStyle(ratio > 0.5 ? 0x00e676 : ratio > 0.25 ? 0xffaa00 : 0xff2222);
  }

  // ── VFX ────────────────────────────────────────────────────────────────────

  private spawnJumpEffect(): void {
    const count = 3;
    if (!this.vfxAllowed(count)) return;
    for (let i = 0; i < count; i++) {
      const p = this.vfxCircle(this.player.x + Phaser.Math.Between(-10, 10), this.player.y + PLAYER_RADIUS, 3, 0x533483, 1, 5);
      this.tweens.add({ targets: p, y: p.y + 16, alpha: 0, duration: 280, onComplete: () => { p.destroy(); this.vfxDone(); } });
    }
  }

  private spawnDoubleJumpEffect(): void {
    const count = 8;
    if (!this.vfxAllowed(count)) return;
    const color = this.stats.maxJumps >= 3 ? 0xcc44ff : 0x00d4ff;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const p = this.vfxCircle(this.player.x, this.player.y, 4, color, 1, 5);
      this.tweens.add({ targets: p, x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30, alpha: 0, duration: 360, onComplete: () => { p.destroy(); this.vfxDone(); } });
    }
  }

  private spawnMuzzleFlash(x: number, y: number, color: number, angle = 0): void {
    if (!this.vfxAllowed(4)) return;

    const core = this.vfxCircle(x, y, 9, 0xffffff, 1, 62);
    this.tweens.add({ targets: core, scale: 0, alpha: 0, duration: 85, onComplete: () => { core.destroy(); this.vfxDone(); } });

    const glow = this.vfxCircle(x, y, 16, color, 0.65, 61);
    this.tweens.add({ targets: glow, scale: 0, alpha: 0, duration: 100, ease: 'Power1', onComplete: () => { glow.destroy(); this.vfxDone(); } });

    // 2 rays: forward + perpendicular
    [{ offset: 0, len: Phaser.Math.Between(12, 22), w: 3 }, { offset: Math.PI / 2, len: Phaser.Math.Between(6, 12), w: 2 }]
      .forEach(({ offset, len, w: rw }) => {
        const ra  = angle + offset;
        const ray = this.vfxRect(x + Math.cos(ra) * len * 0.5, y + Math.sin(ra) * len * 0.5, len, rw, color, 62);
        ray.setRotation(ra);
        this.tweens.add({ targets: ray, alpha: 0, duration: 90, onComplete: () => { ray.destroy(); this.vfxDone(); } });
      });
  }

  // Brass shell casing — rate-limited to one every 60ms, single arc tween
  private spawnShellCasing(x: number, y: number, shotAngle: number): void {
    const now = this.time.now;
    if (now - this.lastCasingTime < 60) return;   // throttle: max ~16/s
    if (!this.vfxAllowed(1)) return;
    this.lastCasingTime = now;

    const ejectAngle = shotAngle - Math.PI / 2;
    const ex = x + Math.cos(ejectAngle) * 6 + (this.facingRight ? 4 : -4);
    const ey = y + Math.sin(ejectAngle) * 6;
    const casing = this.vfxRect(ex, ey, 6, 3, 0xddaa44, 46);
    casing.setAlpha(0.9).setRotation(Math.random() * Math.PI * 2);

    const landX = ex + (this.facingRight ? 1 : -1) * Phaser.Math.Between(20, 38);
    const landY = ey + Phaser.Math.Between(12, 28);

    this.tweens.add({
      targets: casing,
      x: landX, y: landY,
      alpha: 0,
      angle: `+=${this.facingRight ? -200 : 200}`,
      duration: 340, ease: 'Power2.easeIn',
      onComplete: () => { casing.destroy(); this.vfxDone(); },
    });
  }

  private spawnHitEffect(x: number, y: number): void {
    const count = 3;
    if (!this.vfxAllowed(count)) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random();
      const p = this.vfxRect(x, y, 4, 4, 0xff4444, 50);
      this.tweens.add({ targets: p, x: p.x + Math.cos(a) * 22, y: p.y + Math.sin(a) * 22, alpha: 0, duration: 220, onComplete: () => { p.destroy(); this.vfxDone(); } });
    }
  }

  // ── Ground dust ──────────────────────────────────────────────────────────

  private spawnRunDust(): void {
    const now = this.time.now;
    if (now - this.lastDustSpawnTime < 90) return;   // ~11 puffs/s max
    if (!this.vfxAllowed(1)) return;
    this.lastDustSpawnTime = now;

    const dir   = this.facingRight ? -1 : 1;
    const feetY = this.player.y + PLAYER_RADIUS + 2;
    const d = this.vfxCircle(
      this.player.x + dir * 8 + Phaser.Math.Between(-3, 3),
      feetY, Phaser.Math.Between(3, 5), 0xbbbbbb, 0.4, 5,
    );
    this.tweens.add({
      targets: d,
      x: d.x + dir * Phaser.Math.Between(10, 20),
      y: d.y - Phaser.Math.Between(4, 10),
      alpha: 0, scale: 0,
      duration: Phaser.Math.Between(180, 280),
      onComplete: () => { d.destroy(); this.vfxDone(); },
    });
  }

  // Dead Cells-style ghost copy of the player that fades out during a slide
  private spawnSlideAfterimage(): void {
    if (!this.vfxAllowed(1)) return;
    this.vfxCount++;
    const ghost = this.add.image(
      this.player.x, this.player.y,
      this.playerSprite.texture.key,
      this.playerSprite.frame.name,
    ).setOrigin(0.5, CHAR_ORIGIN_Y)
     .setScale(CHAR_SCALE)
     .setFlipX(this.playerSprite.flipX)
     .setTint(0x4488ff)
     .setAlpha(0.5)
     .setDepth(48);
    this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => { ghost.destroy(); this.vfxDone(); } });
  }

  private spawnLandDust(x: number, y: number): void {
    const count = 5;
    if (!this.vfxAllowed(count)) return;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const d = this.vfxCircle(
        x + side * Phaser.Math.Between(4, 16), y,
        Phaser.Math.Between(3, 7), 0xcccccc, 0.5, 5,
      );
      this.tweens.add({
        targets: d,
        x: d.x + side * Phaser.Math.Between(18, 48),
        y: d.y - Phaser.Math.Between(2, 12),
        alpha: 0, scale: 0,
        duration: Phaser.Math.Between(220, 380),
        onComplete: () => { d.destroy(); this.vfxDone(); },
      });
    }
  }

  private onPlayerLand(fallVy: number): void {
    const intensity = Math.min(1, Math.abs(fallVy) / 600);
    if (intensity < 0.15) return;

    // Squash-stretch: wide & short on impact, spring back
    this.tweens.killTweensOf(this.playerSprite);
    this.tweens.add({
      targets:  this.playerSprite,
      scaleX:   CHAR_SCALE * (1 + 0.38 * intensity),
      scaleY:   CHAR_SCALE * (1 - 0.28 * intensity),
      duration: 65,
      yoyo:     true,
      ease:     'Power2',
      onComplete: () => this.playerSprite.setScale(CHAR_SCALE),
    });

    const feetY = this.player.y + PLAYER_RADIUS + 2;
    if (intensity > 0.25) this.spawnLandDust(this.player.x, feetY);
    if (intensity > 0.4)  this.cameras.main.shake(110, 0.0038 * intensity);
  }

  private spawnImpactSparks(x: number, y: number, color: number): void {
    const count = 3;
    if (!this.vfxAllowed(count)) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Phaser.Math.Between(12, 32);
      const spark = this.vfxRect(x, y, 5, 2, color, 55);
      spark.setRotation(a);
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
        alpha: 0,
        duration: Phaser.Math.Between(70, 150),
        ease: 'Power1',
        onComplete: () => { spark.destroy(); this.vfxDone(); },
      });
    }
  }

  private spawnDeathEffect(x: number, y: number): void {
    // Total budget: 1 flash + 1 ring + 5 chunks + 5 sparks + 3 smoke = 15
    if (!this.vfxAllowed(15)) {
      // Minimal fallback: just a flash
      const fb = this.vfxCircle(x, y, 28, 0xffffff, 0.9, 202);
      this.tweens.add({ targets: fb, scale: 2.5, alpha: 0, duration: 180, onComplete: () => { fb.destroy(); this.vfxDone(); } });
      return;
    }

    // 1. White-hot flash
    const flash = this.vfxCircle(x, y, 30, 0xffffff, 0.92, 202);
    this.tweens.add({ targets: flash, scale: 2.5, alpha: 0, duration: 200, ease: 'Power2', onComplete: () => { flash.destroy(); this.vfxDone(); } });

    // 2. One expanding ring
    const ring = this.vfxCircle(x, y, 18, 0xe94560, 0.8, 200);
    this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 360, ease: 'Power1.easeOut', onComplete: () => { ring.destroy(); this.vfxDone(); } });

    // 3. Debris chunks (5)
    for (let i = 0; i < 5; i++) {
      const a  = (i / 5) * Math.PI * 2 + Math.random() * 0.5;
      const d  = Phaser.Math.Between(45, 95);
      const sz = Phaser.Math.Between(4, 9);
      const chunk = this.vfxRect(x, y, sz, sz, i % 2 === 0 ? 0xe94560 : 0xff6600, 199);
      chunk.setRotation(Math.random() * Math.PI * 2);
      this.tweens.add({
        targets: chunk,
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - 28,
        alpha: 0, scale: 0,
        angle: `+=${Phaser.Math.Between(100, 260)}`,
        duration: Phaser.Math.Between(380, 620),
        ease: 'Power2.easeOut',
        onComplete: () => { chunk.destroy(); this.vfxDone(); },
      });
    }

    // 4. Sparks (5)
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Phaser.Math.Between(20, 65);
      const sp = this.vfxCircle(x, y, Phaser.Math.Between(2, 4), i % 2 === 0 ? 0xffff88 : 0xff8800, 1, 201);
      this.tweens.add({
        targets: sp,
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - 16,
        alpha: 0, scale: 0,
        duration: Phaser.Math.Between(250, 450),
        ease: 'Power2.easeOut',
        onComplete: () => { sp.destroy(); this.vfxDone(); },
      });
    }

    // 5. Smoke puffs (3)
    for (let i = 0; i < 3; i++) {
      const sa = Math.random() * Math.PI * 2;
      const smoke = this.vfxCircle(
        x + Math.cos(sa) * Phaser.Math.Between(6, 18),
        y + Math.sin(sa) * Phaser.Math.Between(6, 18),
        Phaser.Math.Between(7, 12), 0x333333, 0.4, 197,
      );
      this.tweens.add({
        targets: smoke,
        scale: Phaser.Math.FloatBetween(2, 3.5), alpha: 0,
        y: smoke.y - Phaser.Math.Between(22, 42),
        duration: Phaser.Math.Between(440, 740),
        ease: 'Power1.easeOut',
        onComplete: () => { smoke.destroy(); this.vfxDone(); },
      });
    }
  }

  private spawnPickupEffect(x: number, y: number, color: number): void {
    const count = 6;
    if (!this.vfxAllowed(count + 1)) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const p = this.vfxCircle(x, y, 4, color, 1, 50);
      this.tweens.add({ targets: p, x: p.x + Math.cos(a) * 44, y: p.y + Math.sin(a) * 44, alpha: 0, scale: 0, duration: 420, onComplete: () => { p.destroy(); this.vfxDone(); } });
    }
    const ring = this.vfxCircle(x, y, 10, color, 0.8, 50);
    this.tweens.add({ targets: ring, scale: 3.5, alpha: 0, duration: 360, onComplete: () => { ring.destroy(); this.vfxDone(); } });
  }

  private showDamageNumber(x: number, y: number, damage: number): void {
    const c: Record<WeaponKey, string> = { pistol:'#ffff00', smg:'#ffaa00', ak:'#ff6600', sniper:'#00ffff', shotgun:'#ff4455' };
    const t = this.add.text(x, y, `-${damage}`, {
      fontSize: this.currentWeapon === 'sniper' ? '22px' : '15px',
      color: c[this.currentWeapon], fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 700, ease: 'Power2', onComplete: () => t.destroy() });
  }

  // ── Pause ──────────────────────────────────────────────────────────────────

  private togglePause(): void {
    this.isPaused ? this.resumeGame() : this.pauseGame();
  }

  private pauseGame(): void {
    this.isPaused = true;
    this.physics.pause();
    this.pauseOverlay = this.buildOverlay({
      title:      'PAUSED',
      titleColor: '#ffffff',
      depth:      500,
      buttons: [
        { label: 'RESUME',    color: 0x00e676, onClick: () => this.resumeGame() },
        { label: 'MAIN MENU', color: 0xe94560, onClick: () => this.goToLobby(false) },
      ],
    });
  }

  private resumeGame(): void {
    this.isPaused = false;
    this.physics.resume();
    this.pauseOverlay?.destroy();
    this.pauseOverlay = null;
  }

  // ── Game over ──────────────────────────────────────────────────────────────

  private gameOver(): void {
    // Ensure slow-mo / overdrive state is cleaned up before pausing
    this.physics.world.timeScale = 1;
    this.isSlowMo = false;
    if (this.isOverdrive) {
      this.overdriveTimer?.remove(false);
      this.overdriveTimer = null;
      this.isOverdrive = false;
    }
    if (this.isGhostMode) {
      this.phaseTimer?.remove(false);
      this.phaseTimer  = null;
      this.ghostTimer?.remove(false);
      this.ghostTimer  = null;
      if (this.ghostAura) { this.tweens.killTweensOf(this.ghostAura); this.ghostAura.destroy(); this.ghostAura = null; }
      this.isGhostMode = false;
      this.playerSprite?.setAlpha(1);
    }
    this.laserActive = false;
    this.physics.pause();
    this.buildOverlay({
      title:      'GAME OVER',
      titleColor: '#e94560',
      depth:      500,
      subtitles: [
        `Score: ${this.score}   Kills: ${this.kills}   Wave: ${this.wave}`,
        `DMG: ${this.stats.damageMulti.toFixed(1)}x   Fire Rate: ${this.stats.fireRateMulti.toFixed(1)}x   Jumps: ${this.stats.maxJumps}`,
      ],
      buttons: [
        { label: 'RESTART',   color: 0xffd700, onClick: () => this.scene.restart() },
        { label: 'MAIN MENU', color: 0xe94560, onClick: () => this.goToLobby(true) },
      ],
    });
  }

  // ── Shared overlay builder ─────────────────────────────────────────────────

  private buildOverlay(opts: {
    title:      string;
    titleColor: string;
    depth:      number;
    subtitles?: string[];
    buttons:    { label: string; color: number; onClick: () => void }[];
  }): Phaser.GameObjects.Container {

    const cx = this.GAME_W / 2, cy = this.GAME_H / 2;
    const D  = opts.depth;
    const container = this.add.container(0, 0).setDepth(D).setScrollFactor(0);

    // Full-screen dim
    const dim = this.add.rectangle(cx, cy, this.GAME_W, this.GAME_H, 0x000000, 0.72);
    container.add(dim);

    // Panel
    const panelH = 100 + (opts.subtitles?.length ?? 0) * 28 + opts.buttons.length * 60;
    const panel = this.add.graphics();
    panel.fillStyle(0x0d0d22, 0.97);
    panel.fillRoundedRect(cx - 230, cy - panelH / 2, 460, panelH, 10);
    panel.lineStyle(2, 0x333366, 1);
    panel.strokeRoundedRect(cx - 230, cy - panelH / 2, 460, panelH, 10);
    // Accent bar at top
    const accentColor = parseInt(opts.titleColor.replace('#', ''), 16);
    panel.fillStyle(isNaN(accentColor) ? 0xe94560 : accentColor, 0.9);
    panel.fillRoundedRect(cx - 230, cy - panelH / 2, 460, 4, { tl: 10, tr: 10, bl: 0, br: 0 });
    container.add(panel);

    // Title
    container.add(
      this.add.text(cx, cy - panelH / 2 + 36, opts.title, {
        fontSize: '42px', color: opts.titleColor, fontStyle: 'bold',
        stroke: '#000000', strokeThickness: 6,
      }).setOrigin(0.5),
    );

    // Subtitles
    (opts.subtitles ?? []).forEach((line, i) => {
      container.add(
        this.add.text(cx, cy - panelH / 2 + 88 + i * 28, line, {
          fontSize: '16px', color: '#aaaacc',
        }).setOrigin(0.5),
      );
    });

    // Buttons — side by side with enough spacing so they never overlap
    const bw = 180, bh = 44;
    const gap    = opts.buttons.length > 1 ? bw + 28 : 0;   // 208 px centre-to-centre
    const startX = cx - gap * (opts.buttons.length - 1) / 2;
    const btnY0  = cy + panelH / 2 - opts.buttons.length * 60 + 10;

    // hit rectangles are kept in the scene display list (NOT in the container) so
    // that setScrollFactor(0) is respected by Phaser's input system. Container
    // children don't inherit the parent's scrollFactor for hit-testing, so if the
    // camera has scrolled the click zones would be offset from the visuals.
    const hitRects: Phaser.GameObjects.Rectangle[] = [];

    opts.buttons.forEach((btn, i) => {
      const bx = startX + i * gap;
      const by = btnY0 + 20;

      const bg = this.add.graphics();
      const drawNormal = () => {
        bg.clear();
        bg.fillStyle(0x111130, 1);
        bg.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 7);
        bg.lineStyle(2, btn.color, 0.8);
        bg.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 7);
      };
      const drawHover = () => {
        bg.clear();
        bg.fillStyle(btn.color, 0.2);
        bg.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 7);
        bg.lineStyle(2, btn.color, 1);
        bg.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 7);
      };

      drawNormal();

      const colorHex = '#' + btn.color.toString(16).padStart(6, '0');
      const label = this.add.text(bx, by, btn.label, {
        fontSize: '17px', color: colorHex, fontStyle: 'bold',
        stroke: '#000000', strokeThickness: 3,
      }).setOrigin(0.5);

      // hit stays in scene display list — setScrollFactor(0) ensures click zones
      // align with the visuals regardless of how far the camera has scrolled.
      const hit = this.add.rectangle(bx, by, bw, bh, 0, 0)
        .setInteractive({ cursor: 'pointer' })
        .setScrollFactor(0)
        .setDepth(D + 1);
      hit.on('pointerover',  () => { drawHover(); label.setScale(1.06); });
      hit.on('pointerout',   () => { drawNormal(); label.setScale(1); });
      hit.on('pointerdown',  () => { this.playSound('sfx-ui-click', { volume: 0.5 }); btn.onClick(); });
      hitRects.push(hit);

      container.add([bg, label]);
    });

    // When the container is destroyed (pause dismissed / scene restart) clean up
    // the standalone hit rects too so they don't linger on the display list.
    container.on('destroy', () => hitRects.forEach(h => { if (h.active) h.destroy(); }));

    return container;
  }

  // ── Go to lobby ────────────────────────────────────────────────────────────

  private goToLobby(reportRun = false): void {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    const data = reportRun
      ? {
          lastRunKills: this.kills,
          lastRunScore: this.score,
          lastRunWave: this.wave,
          lastRunMeleeKills: this.runMeleeKills,
          lastRunOverdriveUsed: this.runOverdriveUsed,
          lastRunGrenadeKills: this.runGrenadeKills,
          lastRunBossKills: this.runBossKills,
          mode: 'hardcore',
        }
      : undefined;
    this.cameras.main.once('camerafadeoutcomplete', () =>
      this.scene.start('StartScene', data),
    );
  }
}
