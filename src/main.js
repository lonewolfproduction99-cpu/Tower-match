import Phaser from 'phaser';
import '@fontsource/lilita-one/latin-400.css';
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
    backgroundColor: '#1b2340',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [PreloadScene, LoadoutScene, BattleScene],
  });
  // For play-tests and debugging in the browser console.
  window.GS = { game, layout: { W, H } };
}

// Phaser draws text once, so the cartoon font must be ready first (give up after 3 s).
Promise.race([
  document.fonts.load('40px "Lilita One"'),
  new Promise((r) => setTimeout(r, 3000)),
]).finally(start);
