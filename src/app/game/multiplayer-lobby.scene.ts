import Phaser from 'phaser';

/**
 * Multiplayer lobby — Create room, Find match, waiting room.
 * Backend (WebSocket) integration placeholder for future matchmaking.
 */

const W = 1200;
const H = 600;

export class MultiplayerLobbyScene extends Phaser.Scene {

  private modeId = 'ranked';
  private isSearching = false;
  private searchTimer: Phaser.Time.TimerEvent | null = null;
  private statusText!: Phaser.GameObjects.Text;
  private dotsText!: Phaser.GameObjects.Text;
  private dotsTween: Phaser.Tweens.Tween | null = null;
  private searchDotsTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super({ key: 'MultiplayerLobbyScene' });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  init(data: any): void {
    this.modeId = data?.mode ?? 'ranked';
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0d0d1a);
    this.cameras.main.fadeIn(300, 0, 0, 0);

    // Dim background
    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x0a0a18, 0.95);
    bg.setScrollFactor(0);

    const cx = W / 2;
    const top = 80;

    this.add.text(cx, top, 'MULTIPLAYER LOBBY', {
      fontSize: '28px', color: '#ffd700', fontStyle: 'bold',
      stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(cx, top + 40, this.modeId === 'ranked' ? '1v1 Ranked' : 'Team Deathmatch', {
      fontSize: '16px', color: '#8888aa',
    }).setOrigin(0.5);

    const panelW = 420;
    const panelH = 380;
    const panelX = (W - panelW) / 2;
    const panelY = (H - panelH) / 2 - 20;

    const panel = this.add.graphics();
    panel.fillStyle(0x12122a, 0.98);
    panel.fillRoundedRect(panelX, panelY, panelW, panelH, 12);
    panel.lineStyle(2, 0xffd700, 0.6);
    panel.strokeRoundedRect(panelX, panelY, panelW, panelH, 12);
    panel.fillStyle(0xffd700, 1);
    panel.fillRoundedRect(panelX, panelY, panelW, 4, { tl: 12, tr: 12, bl: 0, br: 0 });

    const btnY = panelY + 100;
    const btnGap = 70;

    this.buildButton(cx, btnY, 'LOCAL DUEL', 0x00e676, () => this.onLocalDuel());
    this.buildButton(cx, btnY + btnGap, 'CREATE ROOM', 0x00aaff, () => this.onCreateRoom());
    this.buildButton(cx, btnY + btnGap * 2, 'FIND MATCH', 0x8888ff, () => this.onFindMatch());

    this.statusText = this.add.text(cx, panelY + panelH - 90, '', {
      fontSize: '14px', color: '#8888aa',
    }).setOrigin(0.5);
    this.dotsText = this.add.text(cx, panelY + panelH - 60, '', {
      fontSize: '18px', color: '#ffd700', fontStyle: 'bold',
    }).setOrigin(0.5);

    this.buildButton(cx, H - 80, '← BACK', 0x666688, () => this.onBack());
  }

  private buildButton(x: number, y: number, label: string, color: number, onClick: () => void): void {
    const bw = 220;
    const bh = 44;
    const bg = this.add.graphics();
    const draw = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(hover ? color : 0x1a1a38, 1);
      bg.fillRoundedRect(x - bw / 2, y - bh / 2, bw, bh, 8);
      bg.lineStyle(1.5, color, hover ? 1 : 0.6);
      bg.strokeRoundedRect(x - bw / 2, y - bh / 2, bw, bh, 8);
    };
    draw(false);
    const text = this.add.text(x, y, label, {
      fontSize: '16px', color: '#ffffff', fontStyle: 'bold', letterSpacing: 2,
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });
    const hit = this.add.rectangle(x, y, bw, bh, 0, 0).setInteractive({ cursor: 'pointer' });
    hit.on('pointerover', () => { draw(true); text.setColor('#ffffff'); });
    hit.on('pointerout', () => { draw(false); text.setColor('#ffffff'); });
    hit.on('pointerdown', () => {
      this.sound.play('sfx-ui-click', { volume: 0.5 });
      onClick();
    });
  }

  private onLocalDuel(): void {
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('ChampionSelectScene', { mode: 'pvp' });
    });
  }

  private onCreateRoom(): void {
    if (this.isSearching) return;
    this.statusText.setText('Create room — backend required');
    this.dotsText.setText('WebSocket server not connected');
    this.dotsText.setColor('#ff6666');
  }

  private onFindMatch(): void {
    if (this.isSearching) return;
    this.isSearching = true;
    this.statusText.setText('Searching for opponents');
    this.dotsText.setText('.');
    this.dotsText.setColor('#ffd700');

    let dotCount = 0;
    this.searchDotsTimer = this.time.addEvent({
      delay: 400,
      callback: () => {
        dotCount = (dotCount + 1) % 4;
        this.dotsText.setText('.'.repeat(dotCount + 1));
      },
      repeat: -1,
    });

    // Mock: "find" after 4 seconds
    this.searchTimer = this.time.delayedCall(4000, () => this.onMockMatchFound());
  }

  private onMockMatchFound(): void {
    this.isSearching = false;
    this.searchTimer?.remove();
    this.searchTimer = null;
    this.searchDotsTimer?.remove();
    this.searchDotsTimer = null;
    this.statusText.setText('Match found!');
    this.dotsText.setText('Backend required for actual game');
    this.dotsText.setColor('#00ff88');
    this.time.delayedCall(2500, () => {
      this.statusText.setText('');
      this.dotsText.setText('');
    });
  }

  private onBack(): void {
    if (this.isSearching) {
      this.isSearching = false;
      this.searchTimer?.remove();
      this.searchTimer = null;
      this.searchDotsTimer?.remove();
      this.searchDotsTimer = null;
    }
    this.cameras.main.fadeOut(300, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start('StartScene');
    });
  }
}
