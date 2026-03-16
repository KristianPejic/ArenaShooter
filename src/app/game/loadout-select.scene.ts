import Phaser from 'phaser';

// ─── Weapon card catalogue ─────────────────────────────────────────────────

interface WeaponCard {
  id:    string;   // matches WeaponKey / MeleeKey in GameScene
  name:  string;
  slot:  'primary' | 'sidearm' | 'melee';
  key:   string;   // Phaser texture key for this scene
  path:  string;   // asset path
  stats: string;   // brief description shown on card
}

const CARDS: WeaponCard[] = [
  // ── Primary guns ──────────────────────────────────────────────────────────
  { id:'smg',     name:'SMG',     slot:'primary', key:'ls-smg',     path:'assets/weapons/PNG/smg.png',          stats:'10 dmg  ·  800 RPM'  },
  { id:'ak',      name:'AK-47',   slot:'primary', key:'ls-ak',      path:'assets/weapons/PNG/assaultrifle.png', stats:'22 dmg  ·  460 RPM'  },
  { id:'sniper',  name:'Sniper',  slot:'primary', key:'ls-sniper',  path:'assets/weapons/PNG/sniper.png',       stats:'95 dmg  ·   46 RPM'  },
  { id:'shotgun', name:'Shotgun', slot:'primary', key:'ls-shotgun', path:'assets/weapons/PNG/shotgun.png',      stats:'16×6  ·  Close'      },
  // ── Sidearms ──────────────────────────────────────────────────────────────
  { id:'pistol',  name:'Pistol',  slot:'sidearm', key:'ls-pistol',  path:'assets/weapons/PNG/pistol.png',       stats:'28 dmg  ·  171 RPM'  },
  // ── Melee ─────────────────────────────────────────────────────────────────
  { id:'knife',   name:'Kunai',   slot:'melee',   key:'ls-knife',   path:'assets/weapons/melee/shuriken.png',   stats:'55 dmg  ·  220ms'    },
  { id:'axe',     name:'Axe',     slot:'melee',   key:'ls-axe',     path:'assets/weapons/melee/axe.png',        stats:'110 dmg  ·  550ms'   },
  { id:'hammer',  name:'Hammer',  slot:'melee',   key:'ls-hammer',  path:'assets/weapons/melee/hammer.png',     stats:'175 dmg  ·  900ms'   },
];

// ─── Slot definitions ──────────────────────────────────────────────────────

interface SlotDef {
  key:    'primary' | 'sidearm' | 'melee';
  label:  string;
  accent: number;
  topY:   number;
}

const SLOT_W  = 286;
const SLOT_H  = 152;
const SLOT_CX = 334;

const SLOT_DEFS: SlotDef[] = [
  { key:'primary', label:'PRIMARY GUN', accent:0xff6600, topY:80  },
  { key:'sidearm', label:'SIDEARM',     accent:0xffee00, topY:244 },
  { key:'melee',   label:'MELEE',       accent:0xff8844, topY:408 },
];

// ─── Picker layout ────────────────────────────────────────────────────────

const PICK_LEFT  = 508;
const CARD_W     = 150;
const CARD_H     = 110;
const CARD_GAP_X = 10;
const CARD_GAP_Y = 8;

// Section topY values fit 3 melee cards with adequate spacing
const SECTION_DEFS = [
  { slot:'primary', label:'PRIMARY WEAPONS', topY:54,  accent:0xff6600 },
  { slot:'sidearm', label:'SIDEARMS',         topY:204, accent:0xffee00 },
  { slot:'melee',   label:'MELEE WEAPONS',    topY:355, accent:0xff8844 },
];

// ─── Scene ────────────────────────────────────────────────────────────────

export class LoadoutScene extends Phaser.Scene {

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private champData: any = {};
  private equipped = { primary:'ak', sidearm:'pistol', melee:'hammer' };

  // Slot display handles
  private slotBg:    Record<string, Phaser.GameObjects.Rectangle> = {};
  private slotImg:   Record<string, Phaser.GameObjects.Image>     = {};
  private slotName:  Record<string, Phaser.GameObjects.Text>      = {};
  private slotStats: Record<string, Phaser.GameObjects.Text>      = {};
  private slotHint:  Record<string, Phaser.GameObjects.Text>      = {};

  // Card bg rects (for equipped highlight)
  private cardBgs: Record<string, Phaser.GameObjects.Rectangle> = {};

  // Bottom toast popup
  private toastBg!:   Phaser.GameObjects.Rectangle;
  private toastText!: Phaser.GameObjects.Text;

  constructor() { super({ key: 'LoadoutScene' }); }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  init(data: any): void {
    this.champData = data ?? {};
    this.equipped = {
      primary: data?.primaryWeapon ?? 'ak',
      sidearm: data?.sidearmWeapon ?? 'pistol',
      melee:   data?.meleeWeapon   ?? 'hammer',
    };
  }

  preload(): void {
    for (const card of CARDS) this.load.image(card.key, card.path);
  }

  create(): void {
    this.buildBg();
    this.buildHeader();
    this.buildChampPanel();
    this.buildSlots();
    this.buildPicker();
    this.buildToast();
    for (const s of SLOT_DEFS) this.refreshSlot(s.key);
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  // ── Background ────────────────────────────────────────────────────────────

  private buildBg(): void {
    const W = 1200, H = 600;
    this.add.rectangle(W/2, H/2, W, H, 0x0d0d1a);
    const g = this.add.graphics().setAlpha(0.22);
    g.lineStyle(1, 0x1a1a3a);
    for (let x = 0; x <= W; x += 40) g.lineBetween(x, 0, x, H);
    for (let y = 0; y <= H; y += 40) g.lineBetween(0, y, W, y);
    const sep = this.add.graphics();
    sep.lineStyle(1, 0x25254a, 1);
    sep.lineBetween(172, 48, 172, H - 6);
    sep.lineBetween(498, 48, 498, H - 6);
  }

  // ── Header ────────────────────────────────────────────────────────────────

  private buildHeader(): void {
    this.add.rectangle(600, 22, 1200, 44, 0x08080f);
    this.add.rectangle(600, 44, 1200, 1, 0x22224a);
    this.add.text(600, 22, 'LOADOUT SELECT', {
      fontSize:'16px', color:'#d8d8ff', fontStyle:'bold', letterSpacing:6,
    }).setOrigin(0.5);

    const back = this.add.text(58, 22, '← BACK', {
      fontSize:'12px', color:'#9999bb', fontStyle:'bold',
    }).setOrigin(0.5).setInteractive({ useHandCursor:true });
    back.on('pointerover', () => back.setColor('#ffffff'));
    back.on('pointerout',  () => back.setColor('#9999bb'));
    back.on('pointerdown', () => { this.sound.play('sfx-ui-click', { volume: 0.5 }); this.goBack(); });

    const cbg = this.add.rectangle(1134, 22, 132, 30, 0xe94560)
      .setInteractive({ useHandCursor:true });
    const ctxt = this.add.text(1134, 22, 'CONFIRM →', {
      fontSize:'12px', color:'#ffffff', fontStyle:'bold',
    }).setOrigin(0.5);
    cbg.on('pointerover',  () => { cbg.setFillStyle(0xff6070); ctxt.setColor('#ffffee'); });
    cbg.on('pointerout',   () => { cbg.setFillStyle(0xe94560); ctxt.setColor('#ffffff'); });
    cbg.on('pointerdown',  () => { this.sound.play('sfx-ui-click', { volume: 0.5 }); this.launch(); });
  }

  // ── Champion panel ────────────────────────────────────────────────────────

  private buildChampPanel(): void {
    const CX      = 86;
    const AVATAR_Y = 165;
    const AVATAR_R = 42;

    const accent  = this.champData.accentColor as number ?? 0x4488ff;
    const name    = this.champData.champName   as string ?? 'HERO';
    const title   = this.champData.champTitle  as string ?? '';
    const champId = this.champData.champId     as string ?? 'wraith';
    const bodyTint = this.champData.bodyTint   as number ?? 0xffffff;

    const hexAcc = '#' + accent.toString(16).padStart(6,'0');

    this.add.rectangle(CX, 325, 162, 540, 0x0e0e1e);

    // ── Avatar frame ──────────────────────────────────────────────────────
    // Outer glow
    this.add.circle(CX, AVATAR_Y, AVATAR_R + 10, accent, 0.07);

    // Dark fill background
    this.add.circle(CX, AVATAR_Y, AVATAR_R, 0x0c0c1c);

    // ── Masked head portrait ──────────────────────────────────────────────
    const sprKey = this.champData.spriteKey as string;
    if (sprKey && this.textures.exists(`${sprKey}_idle_0`)) {
      // Build a circular clip mask
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const maskGfx = (this.make as any).graphics({ add: false }) as Phaser.GameObjects.Graphics;
      maskGfx.fillStyle(0xffffff);
      maskGfx.fillCircle(CX, AVATAR_Y, AVATAR_R - 1);
      const mask = maskGfx.createGeometryMask();

      // Position sprite so the head (≈source y=115 from top) is centered
      // on the avatar circle. scale=1.35, origin top-center, spriteTop = AVATAR_Y - 115*1.35 ≈ 10
      const SCALE = 1.35;
      const HEAD_Y_SOURCE = 115;  // approx y of head center in source image
      const spriteTopY = AVATAR_Y - HEAD_Y_SOURCE * SCALE;

      const sp = this.add.sprite(CX, spriteTopY, `${sprKey}_idle_0`)
        .setOrigin(0.5, 0)
        .setScale(SCALE)
        .setTint(bodyTint);
      sp.setMask(mask);
      if (this.anims.exists(`${sprKey}-idle`)) sp.play(`${sprKey}-idle`);
    }

    // Ring stroke drawn on top of the sprite
    const ring = this.add.arc(CX, AVATAR_Y, AVATAR_R, 0, 360, false, 0x000000, 0);
    ring.setStrokeStyle(2.5, accent, 0.8);

    // ── Text info ─────────────────────────────────────────────────────────
    this.add.text(CX, AVATAR_Y + AVATAR_R + 18, name, {
      fontSize:'12px', color:hexAcc, fontStyle:'bold',
    }).setOrigin(0.5);
    this.add.text(CX, AVATAR_Y + AVATAR_R + 33, title, {
      fontSize:'8px', color:'#777799',
    }).setOrigin(0.5);

    this.add.rectangle(CX, AVATAR_Y + AVATAR_R + 46, 128, 1, accent, 0.35);

    // Q ability
    this.add.text(CX, AVATAR_Y + AVATAR_R + 57, 'Q  ABILITY', {
      fontSize:'7px', color:'#555577', letterSpacing:2,
    }).setOrigin(0.5);
    const abilityNames: Record<string,string> = {
      wraith:'OVERDRIVE', titan:'ROCKET BARRAGE', phantom:'GHOST MODE', viper:'LASER STRIKE',
    };
    this.add.text(CX, AVATAR_Y + AVATAR_R + 72, abilityNames[champId] ?? '???', {
      fontSize:'10px', color:hexAcc, fontStyle:'bold',
    }).setOrigin(0.5);

    this.add.rectangle(CX, AVATAR_Y + AVATAR_R + 85, 128, 1, accent, 0.2);

    // Key legend
    const keys = ['[1]  Primary', '[2]  Sidearm', '[6]  Melee', '[G]  Grenade', '[Q]  Ability'];
    keys.forEach((k, i) => {
      this.add.text(CX, AVATAR_Y + AVATAR_R + 100 + i * 14, k, {
        fontSize:'8px', color:'#555577',
      }).setOrigin(0.5);
    });

    this.add.text(CX, 545, 'CLICK  TO  EQUIP', {
      fontSize:'7px', color:'#333355', letterSpacing:2,
    }).setOrigin(0.5);
  }

  // ── Slots ─────────────────────────────────────────────────────────────────

  private buildSlots(): void {
    this.add.text(SLOT_CX, 57, 'EQUIP SLOTS', {
      fontSize:'9px', color:'#444466', letterSpacing:4,
    }).setOrigin(0.5);
    for (const s of SLOT_DEFS) this.buildOneSlot(s);
  }

  private buildOneSlot(def: SlotDef): void {
    const { key, label, accent, topY } = def;
    const cx = SLOT_CX;
    const cy = topY + SLOT_H / 2;
    const hexAcc = '#' + accent.toString(16).padStart(6,'0');

    const bg = this.add.rectangle(cx, cy, SLOT_W, SLOT_H, 0x101025)
      .setStrokeStyle(1.5, accent, 0.4);
    this.slotBg[key] = bg;

    this.add.rectangle(cx - SLOT_W/2 + 3, cy, 4, SLOT_H - 4, accent, 0.6);

    this.add.text(cx - SLOT_W/2 + 14, topY + 8, label, {
      fontSize:'8px', color:hexAcc, fontStyle:'bold', letterSpacing:3,
    });

    const keyLabel = key === 'primary' ? '[1]' : key === 'sidearm' ? '[2]' : '[6]';
    this.add.text(cx + SLOT_W/2 - 8, topY + 8, keyLabel, {
      fontSize:'8px', color:'#333355',
    }).setOrigin(1, 0);

    const img = this.add.image(cx - 62, cy + 4, '__DEFAULT').setVisible(false);
    this.slotImg[key] = img;

    const nameT = this.add.text(cx + 5, cy - 14, '', {
      fontSize:'14px', color:'#ffffff', fontStyle:'bold',
    }).setOrigin(0, 0.5);
    this.slotName[key] = nameT;

    const statsT = this.add.text(cx + 5, cy + 8, '', {
      fontSize:'9px', color:'#7777aa',
    }).setOrigin(0, 0.5);
    this.slotStats[key] = statsT;

    const hint = this.add.text(cx, cy + 4, 'DROP WEAPON HERE', {
      fontSize:'9px', color:'#222244', letterSpacing:3,
    }).setOrigin(0.5).setVisible(false);
    this.slotHint[key] = hint;
  }

  private refreshSlot(slotKey: string): void {
    const equippedId = this.equipped[slotKey as keyof typeof this.equipped];
    const card = CARDS.find(c => c.slot === slotKey && c.id === equippedId)
               ?? CARDS.find(c => c.slot === slotKey);
    if (!card) return;

    const img   = this.slotImg[slotKey];
    const nameT = this.slotName[slotKey];
    const stats = this.slotStats[slotKey];
    const hint  = this.slotHint[slotKey];

    if (this.textures.exists(card.key)) {
      const src = this.textures.get(card.key).getSourceImage() as HTMLImageElement;
      const maxW = 68, maxH = 108;
      const s = Math.min(maxW / src.naturalWidth, maxH / src.naturalHeight, 1);
      img.setTexture(card.key).setScale(s).setVisible(true);
    }

    nameT.setText(card.name);
    stats.setText(card.stats);
    hint?.setVisible(false);

    // Flash slot border
    const def = SLOT_DEFS.find(d => d.key === slotKey);
    if (def) {
      const bg = this.slotBg[slotKey];
      this.tweens.killTweensOf(bg);
      this.tweens.add({
        targets: bg, strokeAlpha: 1, duration: 140, yoyo: true,
        onComplete: () => bg.setStrokeStyle(1.5, def.accent, 0.4),
      });
    }

    this.updateCardHighlights();
  }

  // ── Picker ────────────────────────────────────────────────────────────────

  private buildPicker(): void {
    const bySlot: Record<string, WeaponCard[]> = { primary:[], sidearm:[], melee:[] };
    for (const c of CARDS) bySlot[c.slot].push(c);

    for (const sec of SECTION_DEFS) {
      this.buildSection(
        sec.slot as 'primary'|'sidearm'|'melee',
        sec.label, sec.topY, sec.accent,
        bySlot[sec.slot],
      );
    }
  }

  private buildSection(
    slotKey: 'primary'|'sidearm'|'melee',
    label: string, topY: number, accent: number,
    cards: WeaponCard[],
  ): void {
    const hexAcc = '#' + accent.toString(16).padStart(6,'0');
    this.add.text(PICK_LEFT, topY + 12, label, {
      fontSize:'9px', color:hexAcc, fontStyle:'bold', letterSpacing:4,
    }).setOrigin(0, 0.5);

    const lineX = PICK_LEFT + 165;
    this.add.rectangle(lineX + (1200 - lineX - 14)/2, topY + 12, 1200 - lineX - 14, 1, accent, 0.18);

    const startY = topY + 26;
    cards.forEach((card, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const cx  = PICK_LEFT + col * (CARD_W + CARD_GAP_X) + CARD_W / 2;
      const cy  = startY    + row * (CARD_H + CARD_GAP_Y) + CARD_H / 2;
      this.buildCard(card, slotKey, cx, cy);
    });
  }

  private buildCard(card: WeaponCard, slotKey: string, cx: number, cy: number): void {
    const def    = SLOT_DEFS.find(d => d.key === slotKey)!;
    const accent = def.accent;

    // ── Visual card bg ────────────────────────────────────────────────────
    const bg = this.add.rectangle(cx, cy, CARD_W, CARD_H, 0x121222)
      .setStrokeStyle(1, 0x252548);
    this.cardBgs[`${card.id}-${slotKey}`] = bg;

    // ── Weapon image (visual only, no interaction) ────────────────────────
    const weapImg = this.add.image(cx, cy - 15, card.key);
    if (this.textures.exists(card.key)) {
      const src = this.textures.get(card.key).getSourceImage() as HTMLImageElement;
      const s   = Math.min(54 / src.naturalWidth, 68 / src.naturalHeight, 1);
      weapImg.setScale(s);
      weapImg.setData('baseScale', s);
    }

    // ── Labels ────────────────────────────────────────────────────────────
    this.add.text(cx, cy + 32, card.name, {
      fontSize:'9px', color:'#ccccee', fontStyle:'bold',
    }).setOrigin(0.5);
    this.add.text(cx, cy + 45, card.stats, {
      fontSize:'7px', color:'#555577',
    }).setOrigin(0.5);

    // ── Full-card invisible hit zone ──────────────────────────────────────
    const hit = this.add.rectangle(cx, cy, CARD_W, CARD_H, 0x000000, 0)
      .setInteractive({ useHandCursor: true });

    hit.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      this.equipped[card.slot as keyof typeof this.equipped] = card.id;
      this.refreshSlot(card.slot);
      this.showEquippedToast(card.name);
    });

    hit.on('pointerover', () => {
      const bs = weapImg.getData('baseScale') as number ?? 1;
      this.tweens.killTweensOf(weapImg);
      this.tweens.add({ targets: weapImg, scaleX: bs * 1.12, scaleY: bs * 1.12, duration: 80 });
      bg.setStrokeStyle(1.5, accent, 0.75).setFillStyle(0x1a1a2e, 1);
    });
    hit.on('pointerout', () => {
      const bs = weapImg.getData('baseScale') as number ?? 1;
      this.tweens.killTweensOf(weapImg);
      this.tweens.add({ targets: weapImg, scaleX: bs, scaleY: bs, duration: 80 });
      this.updateCardHighlights();
    });
  }

  // ── Toast notification ────────────────────────────────────────────────────

  private buildToast(): void {
    // Sits at the very bottom centre, starts hidden (alpha = 0)
    this.toastBg = this.add.rectangle(600, 578, 260, 28, 0x1a1a3a)
      .setStrokeStyle(1, 0x4444aa, 0.8)
      .setAlpha(0)
      .setDepth(300);

    this.toastText = this.add.text(600, 578, '', {
      fontSize: '11px', color: '#aabbff', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5).setAlpha(0).setDepth(301);
  }

  private showEquippedToast(weaponName: string): void {
    this.toastText.setText(`✓  ${weaponName.toUpperCase()}  EQUIPPED`);

    // Kill any running fade so we can restart cleanly
    this.tweens.killTweensOf(this.toastBg);
    this.tweens.killTweensOf(this.toastText);

    // Fade in → hold → fade out
    this.tweens.add({
      targets: [this.toastBg, this.toastText],
      alpha:    { from: 0, to: 1 },
      duration: 120,
      ease:     'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets:  [this.toastBg, this.toastText],
          alpha:    0,
          delay:    900,
          duration: 300,
          ease:     'Cubic.easeIn',
        });
      },
    });
  }

  private updateCardHighlights(): void {
    for (const def of SLOT_DEFS) {
      const equippedId = this.equipped[def.key as keyof typeof this.equipped];
      const slotCards  = CARDS.filter(c => c.slot === def.key);
      for (const card of slotCards) {
        const bg = this.cardBgs[`${card.id}-${def.key}`];
        if (!bg) continue;
        if (card.id === equippedId) {
          bg.setFillStyle(def.accent, 0.13).setStrokeStyle(1.5, def.accent, 0.88);
        } else {
          bg.setFillStyle(0x121222, 1).setStrokeStyle(1, 0x252548, 1);
        }
      }
    }
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  private goBack(): void {
    this.cameras.main.fadeOut(220, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('ChampionSelectScene');
    });
  }

  private launch(): void {
    this.cameras.main.fadeOut(280, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('GameScene', {
        ...this.champData,
        mode:          this.champData.mode ?? 'hardcore',
        primaryWeapon: this.equipped.primary,
        sidearmWeapon: this.equipped.sidearm,
        meleeWeapon:   this.equipped.melee,
      });
    });
  }
}
