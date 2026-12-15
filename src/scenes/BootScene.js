import Phaser from 'phaser';
import data from '../../data/game.json';
import { hex } from '../layout.js';

// PLACEHOLDER ART: every texture here is drawn in code until the real art arrives.
const S = 88; // gem texture size

function darker(c, k = 0.55) {
  const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k;
  return (r << 16) | (g << 8) | b;
}

function drawShape(g, shape, fill) {
  const m = S / 2;
  g.fillStyle(fill, 1);
  g.lineStyle(5, darker(fill), 1);
  const poly = (pts) => {
    g.fillPoints(pts, true);
    g.strokePoints(pts, true);
  };
  const P = (x, y) => new Phaser.Geom.Point(x, y);
  switch (shape) {
    case 'cross': {
      const a = 14, b = 36;
      poly([P(m - a, m - b), P(m + a, m - b), P(m + a, m - a), P(m + b, m - a), P(m + b, m + a), P(m + a, m + a),
        P(m + a, m + b), P(m - a, m + b), P(m - a, m + a), P(m - b, m + a), P(m - b, m - a), P(m - a, m - a)]);
      break;
    }
    case 'hex': {
      const pts = [];
      for (let i = 0; i < 6; i++) pts.push(P(m + 36 * Math.cos((Math.PI / 3) * i + Math.PI / 6), m + 36 * Math.sin((Math.PI / 3) * i + Math.PI / 6)));
      poly(pts);
      break;
    }
    case 'diamond':
      poly([P(m, m - 38), P(m + 30, m), P(m, m + 38), P(m - 30, m)]);
      break;
    case 'square':
      g.fillRoundedRect(m - 32, m - 32, 64, 64, 10);
      g.strokeRoundedRect(m - 32, m - 32, 64, 64, 10);
      break;
    case 'triangle':
      poly([P(m, m - 36), P(m + 36, m + 30), P(m - 36, m + 30)]);
      break;
    case 'ring':
      g.fillCircle(m, m, 35);
      g.strokeCircle(m, m, 35);
      g.fillStyle(darker(fill, 0.35), 1).fillCircle(m, m, 15);
      break;
    default:
      g.fillCircle(m, m, 34);
  }
  // Shine.
  g.fillStyle(0xffffff, 0.35).fillCircle(m - 12, m - 14, 8);
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    for (const mod of data.Modules) {
      g.clear();
      drawShape(g, mod.Shape, hex(mod.Hex));
      g.generateTexture(`gem_${mod.Color}`, S, S);
    }
    // Junk tile.
    g.clear();
    g.fillStyle(0x4b5563, 1).fillRoundedRect(8, 8, S - 16, S - 16, 8);
    g.lineStyle(5, 0x1f2937, 1).strokeRoundedRect(8, 8, S - 16, S - 16, 8);
    g.lineStyle(6, 0x1f2937, 1).lineBetween(22, 22, S - 22, S - 22).lineBetween(S - 22, 22, 22, S - 22);
    g.generateTexture('gem_junk', S, S);

    // Special overlays.
    g.clear();
    g.fillStyle(0xffffff, 0.9).fillRect(6, S / 2 - 5, S - 12, 10);
    g.generateTexture('sp_lineH', S, S);
    g.clear();
    g.fillStyle(0xffffff, 0.9).fillRect(S / 2 - 5, 6, 10, S - 12);
    g.generateTexture('sp_lineV', S, S);
    g.clear();
    g.lineStyle(7, 0xffffff, 0.95).strokeCircle(S / 2, S / 2, 40);
    g.generateTexture('sp_bomb', S, S);
    g.clear();
    const star = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 16 : 40, a = (Math.PI / 5) * i - Math.PI / 2;
      star.push(new Phaser.Geom.Point(S / 2 + r * Math.cos(a), S / 2 + r * Math.sin(a)));
    }
    g.fillStyle(0xffffff, 1).fillPoints(star, true);
    g.lineStyle(4, 0x111827, 1).strokePoints(star, true);
    g.generateTexture('sp_nova', S, S);

    // Selection ring and a soft dot for particles.
    g.clear();
    g.lineStyle(6, 0xffffff, 1).strokeRoundedRect(3, 3, 88, 88, 14);
    g.generateTexture('select', 94, 94);
    g.clear();
    g.fillStyle(0xffffff, 1).fillCircle(8, 8, 8);
    g.generateTexture('dot', 16, 16);
    g.destroy();

    this.scene.start('Loadout', { stage: 0 });
  }
}
