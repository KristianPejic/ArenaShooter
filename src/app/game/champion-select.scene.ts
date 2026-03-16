import Phaser from 'phaser';

// ─── Champion definitions ──────────────────────────────────────────────────

interface Champion {
  id:        string;
  name:      string;
  title:     string;
  lore:      string;
  power:     string;
  powerDesc: string;
  spriteKey:   string;
  accentColor: number;
  eyeColor:    number;
  bodyTint:    number;
}

const CHAMPIONS: Champion[] = [
  {
    id: 'wraith', name: 'WRAITH', title: 'The Phantom Soldier',
    lore: 'A spectral warrior who phases\nbetween dimensions.',
    power: 'OVERDRIVE', powerDesc: 'Infinite ammo · 3× fire rate\n2× damage · Speed boost · 5s',
    spriteKey: 'char1', accentColor: 0x4488ff, eyeColor: 0x00ccff, bodyTint: 0x88aaff,
  },
  {
    id: 'titan', name: 'TITAN', title: 'The Iron Juggernaut',
    lore: 'An unstoppable force of steel,\nbuilt for total destruction.',
    power: 'ROCKET BARRAGE', powerDesc: 'Fires 3 explosive rockets\nwith massive AOE damage',
    spriteKey: 'char2', accentColor: 0xff8833, eyeColor: 0xffcc00, bodyTint: 0xff9955,
  },
  {
    id: 'phantom', name: 'PHANTOM', title: 'The Shadow Blade',
    lore: 'Silent. Deadly. Strikes from\nthe dark before you blink.',
    power: 'GHOST MODE', powerDesc: 'Untouchable for 4 seconds\nPhase through all damage',
    spriteKey: 'char3', accentColor: 0xcc44ff, eyeColor: 0xff00ff, bodyTint: 0xbb66ff,
  },
  {
    id: 'viper', name: 'VIPER', title: 'The Toxic Hunter',
    lore: 'Nature\'s apex predator.\nPoison flows through every shot.',
    power: 'LASER STRIKE', powerDesc: 'Instant beam — 380 dmg\nPierces every enemy on screen',
    spriteKey: 'char4', accentColor: 0x33ff88, eyeColor: 0x00ff66, bodyTint: 0x66ff99,
  },
];

const ANIM_COUNTS: Record<string, number> = {
  idle: 6, walk: 8, jumpStart: 2, jumpEnd: 3, fall: 5, hit: 3, death: 10, roll: 5,
};

// Layout constants
const SIDEBAR_W    = 270;   // left tile panel width
const DETAIL_X     = SIDEBAR_W + 12;   // right detail panel start x
const TILE_H       = 110;
const TILE_GAP     = 10;
const TILES_TOP    = 74;   // y offset for first tile

// ─── Scene ─────────────────────────────────────────────────────────────────

export class ChampionSelectScene extends Phaser.Scene {

  private selectedIdx    = 0;
  private tileContainers: Phaser.GameObjects.Container[] = [];

  // Detail panel live refs
  private detailPanel!:    Phaser.GameObjects.Container;
  private detailName!:     Phaser.GameObjects.Text;
  private detailTitle!:    Phaser.GameObjects.Text;
  private detailLore!:     Phaser.GameObjects.Text;
  private detailPwr!:      Phaser.GameObjects.Text;
  private detailPwrDesc!:  Phaser.GameObjects.Text;
  private detailSprite!:   Phaser.GameObjects.Sprite;
  private detailEye!:      Phaser.GameObjects.Arc;
  private accentBar!:      Phaser.GameObjects.Rectangle;
  private accentBgGlow!:   Phaser.GameObjects.Rectangle;
  private playBtn!:        Phaser.GameObjects.Container;

  private readonly W            = 1200;
  private readonly H            = 600;
  private readonly CHAR_SCALE   = 0.9;
  private readonly ORIGIN_Y     = 0.699;

  private gameMode = 'hardcore';

  constructor() { super({ key: 'ChampionSelectScene' }); }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  init(data: any): void {
    this.gameMode = data?.mode ?? 'hardcore';
  }

  // ── Preload ───────────────────────────────────────────────────────────────

  preload(): void {
    for (const champ of CHAMPIONS) {
      for (const [anim, count] of Object.entries(ANIM_COUNTS)) {
        for (let i = 0; i < count; i++) {
          const key = `${champ.spriteKey}-${anim}-${i}`;
          if (!this.textures.exists(key)) {
            this.load.image(key, `assets/chars/${champ.spriteKey}/${anim}_${i}.png`);
          }
        }
      }
    }
  }

  // ── Create ────────────────────────────────────────────────────────────────

  create(): void {
    this.selectedIdx    = 0;
    this.tileContainers = [];

    this.createAnimations();
    this.buildBackground();
    this.buildSidebar();
    this.buildDetailPanel();
    this.buildButtons();
    this.selectChampion(0, true);   // silent initial select

    this.cameras.main.fadeIn(280, 0, 0, 0);
  }

  // ── Animations ───────────────────────────────────────────────────────────

  private createAnimations(): void {
    const RATES:  Record<string, number> = { idle: 8, walk: 10, jumpStart: 12, jumpEnd: 10, fall: 10, hit: 16, death: 10, roll: 16 };
    const REPEAT: Record<string, number> = { idle: -1, walk: -1, jumpStart: 0, jumpEnd: 0, fall: -1, hit: 0, death: 0, roll: 0 };
    for (const champ of CHAMPIONS) {
      for (const [anim, count] of Object.entries(ANIM_COUNTS)) {
        const key = `${champ.spriteKey}-${anim}`;
        if (this.anims.exists(key)) continue;
        this.anims.create({
          key,
          frames:    Array.from({ length: count }, (_, i) => ({ key: `${champ.spriteKey}-${anim}-${i}` })),
          frameRate: RATES[anim],
          repeat:    REPEAT[anim],
        });
      }
    }
  }

  // ── Background ────────────────────────────────────────────────────────────

  private buildBackground(): void {
    // Full bg
    this.add.rectangle(this.W / 2, this.H / 2, this.W, this.H, 0x06060f);

    // Starfield
    for (let i = 0; i < 100; i++) {
      const s = this.add.circle(
        Phaser.Math.Between(0, this.W), Phaser.Math.Between(0, this.H),
        Phaser.Math.FloatBetween(0.4, 1.8), 0xffffff, Phaser.Math.FloatBetween(0.08, 0.65),
      );
      this.tweens.add({
        targets: s, alpha: { from: s.alpha, to: 0.03 },
        yoyo: true, repeat: -1,
        duration: Phaser.Math.Between(1400, 4500),
        delay: Phaser.Math.Between(0, 2500),
      });
    }

    // Left sidebar dark panel
    this.add.rectangle(SIDEBAR_W / 2, this.H / 2, SIDEBAR_W, this.H, 0x080814, 0.95);
    // Sidebar right border
    this.add.rectangle(SIDEBAR_W, this.H / 2, 2, this.H, 0x1a1a40, 1);

    // Top accent line
    this.add.rectangle(this.W / 2, 0, this.W, 2, 0xe94560, 0.5);
    // Bottom accent line
    this.add.rectangle(this.W / 2, this.H, this.W, 2, 0xe94560, 0.5);

    // Subtle vertical grid lines on right side only
    for (let x = DETAIL_X + 80; x < this.W; x += 80) {
      this.add.rectangle(x, this.H / 2, 1, this.H, 0x10103a, 0.6);
    }
  }

  // ── Sidebar — stacked hero tiles ─────────────────────────────────────────

  private buildSidebar(): void {
    // Header in sidebar
    this.add.text(SIDEBAR_W / 2, 22, 'SELECT', {
      fontSize: '11px', color: '#555577', fontStyle: 'bold', letterSpacing: 4,
    }).setOrigin(0.5);
    this.add.text(SIDEBAR_W / 2, 42, 'CHAMPION', {
      fontSize: '18px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.add.rectangle(SIDEBAR_W / 2, 62, SIDEBAR_W - 32, 1, 0x222244);

    const tileW = SIDEBAR_W - 12;   // 258px

    CHAMPIONS.forEach((champ, idx) => {
      const cx = SIDEBAR_W / 2;                             // center of sidebar
      const cy = TILES_TOP + idx * (TILE_H + TILE_GAP) + TILE_H / 2;

      const tile = this.add.container(cx, cy);

      // Background
      const bg    = this.add.rectangle(0, 0, tileW, TILE_H, 0x0e0e22, 1).setStrokeStyle(1, 0x1e1e44);
      const flash = this.add.rectangle(0, 0, tileW, TILE_H, champ.accentColor, 0);
      // Left accent strip
      const strip = this.add.rectangle(-(tileW / 2) + 2, 0, 3, TILE_H, champ.accentColor, 0.3);
      tile.add([bg, flash, strip]);

      // Mini animated sprite — left portion of tile
      const spr = this.add.sprite(-(tileW / 2) + 44, 0, `${champ.spriteKey}-idle-0`);
      spr.setOrigin(0.5, this.ORIGIN_Y).setScale(0.38).setTint(champ.bodyTint);
      spr.play(`${champ.spriteKey}-idle`);
      tile.add(spr);

      // Text block — right portion
      const nameT = this.add.text(-(tileW / 2) + 96, -20, champ.name, {
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold',
      });
      const titleT = this.add.text(-(tileW / 2) + 96, 0, champ.title, {
        fontSize: '9px', color: '#666688',
      });
      const pwrT = this.add.text(-(tileW / 2) + 96, 20, champ.power, {
        fontSize: '9px', color: `#${champ.accentColor.toString(16).padStart(6, '0')}`,
        fontStyle: 'bold',
      });
      tile.add([nameT, titleT, pwrT]);

      // Invisible hitbox
      const hit = this.add.rectangle(0, 0, tileW, TILE_H, 0, 0).setInteractive({ useHandCursor: true });
      tile.add(hit);

      hit.on('pointerover', () => {
        if (this.selectedIdx !== idx) {
          bg.setStrokeStyle(1, champ.accentColor);
          this.tweens.killTweensOf(bg);
          this.tweens.add({ targets: bg, fillAlpha: 0.08, duration: 100 });
        }
      });
      hit.on('pointerout', () => {
        if (this.selectedIdx !== idx) {
          bg.setStrokeStyle(1, 0x1e1e44);
          this.tweens.killTweensOf(bg);
          this.tweens.add({ targets: bg, fillAlpha: 0, duration: 100 });
        }
      });
      hit.on('pointerdown', () => { this.sound.play('sfx-ui-click', { volume: 0.5 }); this.selectChampion(idx); });

      this.tileContainers.push(tile);
    });
  }

  // ── Right detail panel ────────────────────────────────────────────────────

  private buildDetailPanel(): void {
    const panelW = this.W - DETAIL_X - 6;   // ~918px
    const panelH = this.H - 10;             // 590px
    const px     = DETAIL_X + panelW / 2;   // center x of right area
    const py     = this.H / 2;

    this.detailPanel = this.add.container(px, py);

    // Panel background — no border, just subtle fill
    const panelBg = this.add.rectangle(0, 0, panelW, panelH, 0x08081a, 0.0);
    this.detailPanel.add(panelBg);

    // Left accent glow (updates color per champion)
    this.accentBgGlow = this.add.rectangle(-(panelW / 2) + 1, 0, 180, panelH, 0x4488ff, 0.06);
    this.detailPanel.add(this.accentBgGlow);
    this.accentBar = this.add.rectangle(-(panelW / 2) + 3, 0, 4, panelH, 0x4488ff, 1);
    this.detailPanel.add(this.accentBar);

    // ── Large character sprite (left section of detail panel) ────────────────
    // sprite sits in the left 40% of the panel
    const spX = -(panelW / 2) + panelW * 0.22;  // ~-185 from panel centre
    const spY = 30;
    this.detailSprite = this.add.sprite(spX, spY, 'char1-idle-0');
    this.detailSprite.setOrigin(0.5, this.ORIGIN_Y).setScale(this.CHAR_SCALE * 1.45);
    this.detailPanel.add(this.detailSprite);

    // Eye glow positioned ~119 source-pixels above anchor, scaled to match sprite
    this.detailEye = this.add.circle(spX, spY - Math.round(119 * 1.45), 5, 0x00ccff, 0.88);
    this.tweens.add({ targets: this.detailEye, alpha: 0.2, yoyo: true, repeat: -1, duration: 1400 });
    this.detailPanel.add(this.detailEye);

    // Subtle character shadow / ground line
    const shadow = this.add.ellipse(spX, py * 0.45, 110, 18, 0x000000, 0.38);
    this.detailPanel.add(shadow);

    // ── Text block (right ~60% of panel) ─────────────────────────────────────
    const tx = -(panelW / 2) + panelW * 0.46;   // ~left edge of text block

    // Champion name — large
    this.detailName = this.add.text(tx, -(panelH / 2) + 50, 'WRAITH', {
      fontSize: '42px', color: '#4488ff', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    });
    this.detailPanel.add(this.detailName);

    // Title
    this.detailTitle = this.add.text(tx, -(panelH / 2) + 100, 'The Phantom Soldier', {
      fontSize: '14px', color: '#8888bb',
    });
    this.detailPanel.add(this.detailTitle);

    // Divider
    const div = this.add.rectangle(tx + 160, -(panelH / 2) + 122, 240, 1, 0x333366);
    this.detailPanel.add(div);

    // Lore
    this.detailLore = this.add.text(tx, -(panelH / 2) + 135, '', {
      fontSize: '12px', color: '#9999bb', lineSpacing: 7,
    });
    this.detailPanel.add(this.detailLore);

    // ── Stats row ──────────────────────────────────────────────────────────
    const statsY = -(panelH / 2) + 220;
    [
      { label: 'HP',     value: '100' },
      { label: 'SPEED',  value: '260' },
      { label: 'DAMAGE', value: '1.0×' },
    ].forEach((s, i) => {
      const sx = tx + i * 96;
      const box = this.add.rectangle(sx + 40, statsY, 76, 54, 0x0e0e28).setStrokeStyle(1, 0x2a2a55);
      const val = this.add.text(sx + 40, statsY - 9, s.value, { fontSize: '17px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      const lbl = this.add.text(sx + 40, statsY + 13, s.label, { fontSize: '10px', color: '#666688' }).setOrigin(0.5);
      this.detailPanel.add([box, val, lbl]);
    });

    // ── Superpower block ───────────────────────────────────────────────────
    const pwrY = -(panelH / 2) + 300;

    const pwrSectionLabel = this.add.text(tx, pwrY, '⚡  SUPERPOWER', {
      fontSize: '10px', color: '#555577', fontStyle: 'bold', letterSpacing: 2,
    });
    this.detailPanel.add(pwrSectionLabel);

    this.detailPwr = this.add.text(tx, pwrY + 18, 'OVERDRIVE', {
      fontSize: '24px', color: '#ffdd00', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 2,
    });
    this.detailPanel.add(this.detailPwr);

    this.detailPwrDesc = this.add.text(tx, pwrY + 52, '', {
      fontSize: '12px', color: '#cccc99', lineSpacing: 6,
    });
    this.detailPanel.add(this.detailPwrDesc);

    // Q hint
    const qHint = this.add.text(tx, pwrY + 100, 'Press  Q  in-game to activate', {
      fontSize: '11px', color: '#444466',
    });
    this.detailPanel.add(qHint);
  }

  // ── Buttons ───────────────────────────────────────────────────────────────

  private buildButtons(): void {
    const panelW = this.W - DETAIL_X - 6;
    const px     = DETAIL_X + panelW / 2;

    // PLAY button — bottom right of detail area
    const playX = DETAIL_X + panelW - 110;
    const playY = this.H - 38;
    this.playBtn = this.add.container(playX, playY);
    const playBg = this.add.rectangle(0, 0, 190, 46, 0xe94560).setStrokeStyle(2, 0xff6680);
    const playT  = this.add.text(0, 0, '▶  PLAY', { fontSize: '18px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
    this.playBtn.add([playBg, playT]);
    this.playBtn.setSize(190, 46).setInteractive({ useHandCursor: true });
    this.playBtn.on('pointerover', () => {
      this.tweens.add({ targets: playBg, fillColor: 0xff2244, duration: 100 });
      this.tweens.add({ targets: this.playBtn, scaleX: 1.05, scaleY: 1.05, duration: 80 });
    });
    this.playBtn.on('pointerout',  () => {
      this.tweens.add({ targets: playBg, fillColor: 0xe94560, duration: 100 });
      this.tweens.add({ targets: this.playBtn, scaleX: 1, scaleY: 1, duration: 80 });
    });
    this.playBtn.on('pointerdown', () => { this.sound.play('sfx-ui-click', { volume: 0.5 }); this.launchGame(); });
    this.tweens.add({ targets: playBg, alpha: 0.82, yoyo: true, repeat: -1, duration: 900 });

    // BACK button — bottom of sidebar
    const backX = SIDEBAR_W / 2;
    const backY = this.H - 34;
    const backBtn = this.add.container(backX, backY);
    const backBg  = this.add.rectangle(0, 0, SIDEBAR_W - 20, 36, 0x111128).setStrokeStyle(1, 0x333355);
    const backT   = this.add.text(0, 0, '◀  BACK', { fontSize: '13px', color: '#8888aa' }).setOrigin(0.5);
    backBtn.add([backBg, backT]);
    backBtn.setSize(SIDEBAR_W - 20, 36).setInteractive({ useHandCursor: true });
    backBtn.on('pointerover', () => backBg.setStrokeStyle(1, 0x8888cc));
    backBtn.on('pointerout',  () => backBg.setStrokeStyle(1, 0x333355));
    backBtn.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('StartScene'));
    });

    // "HARDCORE MODE" label at top of detail area, centred
    this.add.text(px, 22, 'HARDCORE MODE', {
      fontSize: '11px', color: '#e94560', fontStyle: 'bold', letterSpacing: 5,
    }).setOrigin(0.5);
  }

  // ── Selection logic ───────────────────────────────────────────────────────

  private selectChampion(idx: number, silent = false): void {
    const prev = this.selectedIdx;
    this.selectedIdx = idx;

    // Deselect previous tile
    if (prev !== idx) {
      const prevTile = this.tileContainers[prev];
      if (prevTile) {
        const prevBg    = prevTile.list[0] as Phaser.GameObjects.Rectangle;
        const prevFlash = prevTile.list[1] as Phaser.GameObjects.Rectangle;
        this.tweens.killTweensOf(prevBg);
        this.tweens.killTweensOf(prevFlash);
        this.tweens.add({ targets: [prevBg, prevFlash], fillAlpha: 0, duration: 160 });
        prevBg.setStrokeStyle(1, 0x1e1e44);
        this.tweens.add({ targets: prevTile, scaleX: 1, scaleY: 1, duration: 140 });
      }
    }

    // Highlight selected tile
    const tile  = this.tileContainers[idx];
    const champ = CHAMPIONS[idx];
    const bg    = tile.list[0] as Phaser.GameObjects.Rectangle;
    const flash = tile.list[1] as Phaser.GameObjects.Rectangle;

    bg.setFillStyle(champ.accentColor, 0.14);
    bg.setStrokeStyle(2, champ.accentColor);
    flash.setFillStyle(champ.accentColor, 0.55);
    this.tweens.killTweensOf(flash);
    this.tweens.add({ targets: flash, fillAlpha: 0, duration: 340, ease: 'Power2' });
    this.tweens.add({ targets: tile, scaleX: 1.03, scaleY: 1.03, duration: 140, ease: 'Back.easeOut' });

    if (!silent) this.cameras.main.shake(55, 0.0025);

    this.refreshDetail(idx);
  }

  private refreshDetail(idx: number): void {
    const champ = CHAMPIONS[idx];

    // Update sprite + eye
    this.detailSprite.setTint(champ.bodyTint);
    this.detailSprite.play(`${champ.spriteKey}-idle`);
    this.detailEye.setFillStyle(champ.eyeColor);

    // Accent elements
    this.accentBar.setFillStyle(champ.accentColor);
    this.accentBgGlow.setFillStyle(champ.accentColor, 0.06);

    // Texts
    const hexColor = `#${champ.accentColor.toString(16).padStart(6, '0')}`;
    this.detailName.setText(champ.name).setColor(hexColor);
    this.detailTitle.setText(champ.title);
    this.detailLore.setText(champ.lore);
    this.detailPwr.setText(champ.power).setColor(hexColor);
    this.detailPwrDesc.setText(champ.powerDesc);

    // Fade in text area
    this.tweens.killTweensOf(this.detailPanel);
    this.tweens.add({ targets: this.detailPanel, alpha: { from: 0.5, to: 1 }, duration: 180 });
  }

  // ── Launch ────────────────────────────────────────────────────────────────

  private launchGame(): void {
    const champ = CHAMPIONS[this.selectedIdx];
    this.cameras.main.fadeOut(320, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('LoadoutScene', {
        champId:     champ.id,
        champName:   champ.name,
        champTitle:  champ.title,
        spriteKey:   champ.spriteKey,
        bodyTint:    champ.bodyTint,
        eyeColor:    champ.eyeColor,
        accentColor: champ.accentColor,
        championId:  champ.id,
        mode:        this.gameMode,
      });
    });
  }
}
