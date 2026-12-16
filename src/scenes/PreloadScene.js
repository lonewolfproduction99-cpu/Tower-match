import Phaser from 'phaser';
import manifest from '../asset_manifest.json';
import { W, H, text, INK_HEX } from '../layout.js';

// Loads every sprite (built by tools/art/build_art.py from Kenney's CC0 packs).
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    const bar = this.add.rectangle(W / 2 - 200, H / 2 + 40, 0, 28, 0xf97316).setOrigin(0, 0.5);
    this.add.rectangle(W / 2, H / 2 + 40, 404, 34).setStrokeStyle(4, INK_HEX);
    text(this, W / 2, H / 2 - 40, 'TOWER MATCH', 64, '#fdba74');
    this.load.on('progress', (p) => (bar.width = 400 * p));
    for (const [key, url] of Object.entries(manifest)) this.load.image(key, url);
  }

  create() {
    this.scene.start('Loadout', { stage: 0 });
  }
}
