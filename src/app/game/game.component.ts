import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import Phaser from 'phaser';
import { StartScene } from './start.scene';
import { ChampionSelectScene } from './champion-select.scene';
import { LoadoutScene } from './loadout-select.scene';
import { GameScene } from './game.scene';
import { MultiplayerLobbyScene } from './multiplayer-lobby.scene';

@Component({
  selector: 'app-game',
  standalone: true,
  template: `
    <div class="game-wrapper">
      <div #gameContainer class="game-container"></div>
    </div>
  `,
  styles: [`
    .game-wrapper {
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100vw;
      height: 100vh;
      background: #0d0d1a;
      overflow: hidden;
    }
    .game-container {
      display: block;
      box-shadow: 0 0 50px rgba(233, 69, 96, 0.35), 0 0 100px rgba(83, 52, 131, 0.25);
    }
  `]
})
export class GameComponent implements OnInit, OnDestroy {
  @ViewChild('gameContainer', { static: true }) gameContainer!: ElementRef<HTMLDivElement>;

  private game!: Phaser.Game;

  ngOnInit(): void {
    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: this.gameContainer.nativeElement,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1200,
        height: 600,
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 300 },
          debug: false,
        },
      },
      scene: [StartScene, ChampionSelectScene, LoadoutScene, GameScene, MultiplayerLobbyScene],
      backgroundColor: '#1a1a2e',
      antialias: true,
    };

    this.game = new Phaser.Game(config);
  }

  ngOnDestroy(): void {
    if (this.game) {
      this.game.destroy(true);
    }
  }
}
