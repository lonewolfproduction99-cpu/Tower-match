import Phaser from 'phaser';
import '@fontsource/russo-one/latin-400.css';
import '@fontsource/black-ops-one/latin-400.css';
import { PreloadScene } from './scenes/PreloadScene.js';
import { LoadoutScene } from './scenes/LoadoutScene.js';
import { BattleScene } from './scenes/BattleScene.js';
import { W, configure } from './layout.js';

const H = configure(window.innerWidth, window.innerHeight);

function start() {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#0b0d12',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [PreloadScene, LoadoutScene, BattleScene],
  });
  // For play-tests and debugging in the browser console.
  window.GS = { game, layout: { W, H } };
}

// Phaser draws text once, so the fonts must be ready first (give up after 3 s).
Promise.race([
  Promise.all([document.fonts.load('40px "Russo One"'), document.fonts.load('40px "Black Ops One"')]),
  new Promise((r) => setTimeout(r, 3000)),
]).finally(start);
