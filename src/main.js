import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { LoadoutScene } from './scenes/LoadoutScene.js';
import { BattleScene } from './scenes/BattleScene.js';
import { W, configure } from './layout.js';

const H = configure(window.innerWidth, window.innerHeight);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#05070d',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { activePointers: 2 },
  scene: [BootScene, LoadoutScene, BattleScene],
});

// For play-tests and debugging in the browser console.
window.GS = { game, layout: { W, H } };
