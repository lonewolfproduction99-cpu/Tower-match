import Phaser from 'phaser';
import data from '../../data/game.json';
import { weakResist } from '../core/combat.js';
import { W, H, FONT, INK, text, button, panel, hex } from '../layout.js';
import { showCredits } from '../credits.js';

const KEY = 'towermatch.loadout';

export function savedLoadout() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(l) && l.length === data.LoadoutSlots && l.every((id) => data.Modules.some((m) => m.id === id))) return l;
  } catch (e) { /* storage blocked or empty */ }
  return data.DefaultLoadout.slice();
}

const typeName = (t) => data.DamageTypes[t].Name.toUpperCase();

// A weakness / resistance chip. Returns the text object (origin 0.5).
export function chip(scene, x, y, t, weak, size = 17) {
  const c = data.DamageTypes[t].Color;
  return scene.add
    .text(x, y, `${weak ? 'WEAK' : 'RESIST'} ${typeName(t)}`, {
      fontFamily: FONT, fontSize: `${size}px`, color: weak ? '#ffffff' : c,
      backgroundColor: weak ? c : '#1f2937', stroke: weak ? INK : '#000000', strokeThickness: weak ? 4 : 0,
    })
    .setOrigin(0.5).setPadding(8, 3, 8, 3);
}

// Stage themes: sky colour at the top and at the burning horizon.
const SKY = {
  ember: [0x07080c, 0x6b2410, 0xff7a2a],
  toxic: [0x05090a, 0x24401c, 0x9be15d],
  storm: [0x06070f, 0x2a2c58, 0x9aa6ff],
};

// Night sky, far skyline, ruined towers and drifting embers, down to groundY.
export function landscape(scene, theme, groundY, depth = 0) {
  const [top, horizon, spark] = SKY[theme] || SKY.ember;
  const g = scene.add.graphics().setDepth(depth);
  g.fillGradientStyle(top, top, horizon, horizon, 1).fillRect(0, 0, W, groundY);
  const far = scene.add.image(W / 2, groundY - 60, `bgfar_${theme}`).setOrigin(0.5, 1).setDepth(depth);
  far.setScale((W * 1.15) / far.width);
  const near = scene.add.image(W / 2, groundY + 12, `bgnear_${theme}`).setOrigin(0.5, 1).setDepth(depth);
  near.setScale((W * 1.25) / near.width);
  // Smoke haze over the ruins, then the rubble ground.
  const haze = scene.add.graphics().setDepth(depth);
  haze.fillGradientStyle(horizon, horizon, horizon, horizon, 0, 0, 0.55, 0.55).fillRect(0, groundY - 160, W, 160);
  haze.fillStyle(0x0b0c10, 1).fillRect(0, groundY, W, 400);
  haze.fillStyle(horizon, 0.6).fillRect(0, groundY, W, 3);
  // Embers (or spores, or rain sparks) rising through the scene.
  scene.add.particles(0, 0, 'fx_white_1', {
    x: { min: 0, max: W }, y: groundY + 10, lifespan: 5200, speedY: { min: -70, max: -25 }, speedX: { min: -18, max: 18 },
    scale: { start: 0.07, end: 0 }, alpha: { start: 0.9, end: 0 }, tint: spark, frequency: 160, blendMode: 'ADD',
  }).setDepth(depth);
  if (theme === 'storm') {
    const bolt = scene.add.rectangle(0, 0, W, groundY, 0xc7d2fe, 0).setOrigin(0).setDepth(depth);
    scene.time.addEvent({ delay: 4200, loop: true, callback: () => scene.tweens.add({ targets: bolt, alpha: { from: 0.28, to: 0 }, duration: 260, ease: 'Cubic.easeOut' }) });
  }
}

export class LoadoutScene extends Phaser.Scene {
  constructor() {
    super('Loadout');
  }

  create({ stage = 0 }) {
    this.stage = stage;
    const st = data.Stages[stage];
    this.picked = new Set(savedLoadout());
    // Taller phones: spread the extra height above and below the content.
    const GROUND = 380 + Math.round((H - 1280) * 0.45);

    landscape(this, st.Bg, GROUND);
    this.add.rectangle(0, GROUND + 40, W, H, 0x0b0d12).setOrigin(0);
    this.add.rectangle(0, GROUND + 40, W, 6, 0x3a4252).setOrigin(0);

    text(this, W / 2, 56, `STAGE ${stage + 1}`, 30, '#bae6fd');
    text(this, W / 2, 104, st.Name.toUpperCase(), 48, '#fdba74');
    text(this, W / 2, 156, 'KAIJU INBOUND', 24, '#fca5a5');

    // Intel: the enemies standing on their ground, with what hurts them.
    const ids = [...new Set(st.Enemies)];
    ids.forEach((id, i) => {
      const e = data.Enemies[id];
      const x = (W / (ids.length + 1)) * (i + 1);
      const img = this.add.image(x, GROUND + 4, e.Art.Frames[0]).setOrigin(0.5, 1);
      img.setScale(Math.min(140 / img.height, (W / (ids.length + 1)) * 0.95 / img.width));
      if (e.Art.Hover) img.y -= 30;
      this.tweens.add({ targets: img, scaleY: img.scaleY * 1.05, yoyo: true, repeat: -1, duration: 600 + i * 90, ease: 'Sine.easeInOut' });
      const n = st.Enemies.filter((x2) => x2 === id).length;
      text(this, x, GROUND + 30, `${e.Name}${n > 1 ? ` ×${n}` : ''}`, 22);
      const { weak, resist } = weakResist(data, e.Traits);
      let y = GROUND + 60;
      for (const t of weak) (chip(this, x, y, t, true), (y += 28));
      for (const t of resist) (chip(this, x, y, t, false), (y += 28));
      if (e.Phase2Traits) {
        const w2 = weakResist(data, e.Phase2Traits).weak.map(typeName).join(', ');
        text(this, x, y + 4, `Phase 2: weak to ${w2}`, 17, '#fca5a5');
      }
    });

    // Module cards.
    const top = GROUND + 190;
    text(this, W / 2, top, `ARM ${data.LoadoutSlots} DEFENCE SYSTEMS`, 26);
    this.countText = text(this, W / 2, top + 36, '', 22);
    this.cards = data.Modules.map((m, i) => this.card(190 + (i % 2) * 340, top + 120 + Math.floor(i / 2) * 138, m));

    this.deploy = button(this, W / 2, H - 120, 420, 104, 'DEPLOY', () => {
      try { localStorage.setItem(KEY, JSON.stringify([...this.picked])); } catch (e) { /* storage blocked */ }
      this.scene.start('Battle', { stage: this.stage, loadout: data.Modules.filter((m) => this.picked.has(m.id)).map((m) => m.id) });
    }, 'green');
    this.deploy.setData('tag', 'deploy');
    const cr = text(this, W / 2, H - 34, 'CREDITS', 18, '#94a3b8', { strokeThickness: 0 }).setPadding(30, 8, 30, 8);
    cr.setInteractive({ useHandCursor: true }).on('pointerup', () => showCredits(this));
    cr.setData('tag', 'credits');
    this.refresh();
  }

  card(cx, cy, m) {
    const c = this.add.container(cx, cy);
    const bg = panel(this, 0, 0, 316, 122, hex(m.Hex));
    const art = this.add.image(-104, 6, m.Art);
    art.setScale(Math.min(96 / art.width, 92 / art.height));
    const icon = this.add.image(-136, -36, `gem_${m.Color}`).setScale(0.3);
    const name = this.add.text(-42, -24, m.Name, { fontFamily: FONT, fontSize: '21px', color: '#e5e7eb' }).setOrigin(0, 0.5);
    const what = m.Kind === 'damage' ? `${data.DamageTypes[m.Type].Name} damage`
      : m.Kind === 'heal' ? 'Repairs the tower' : m.Kind === 'shield' ? 'Energy shield' : 'Delays & stuns';
    const sub = this.add.text(-42, 14, what, {
      fontFamily: FONT, fontSize: '18px', color: m.Type ? data.DamageTypes[m.Type].Color : '#94a3b8',
    }).setOrigin(0, 0.5);
    const check = this.add.image(136, -38, 'icon_check').setScale(0.5);
    c.add([bg, art, icon, name, sub, check]);
    c.setSize(316, 122).setInteractive({ useHandCursor: true });
    c.draw = () => {
      const on = this.picked.has(m.id);
      bg.setStrokeStyle(3, on ? hex(m.Hex) : 0x3a4252).setFillStyle(on ? 0x1c2330 : 0x11151c);
      c.setAlpha(on ? 1 : 0.6);
      check.setVisible(on);
      art.setTint(on ? 0xffffff : 0x9ca3af);
    };
    c.on('pointerup', () => {
      if (this.picked.has(m.id)) this.picked.delete(m.id);
      else if (this.picked.size < data.LoadoutSlots) this.picked.add(m.id);
      this.tweens.add({ targets: c, scale: { from: 0.95, to: 1 }, duration: 120 });
      this.refresh();
    });
    c.setData('tag', `module_${m.id}`);
    return c;
  }

  refresh() {
    for (const c of this.cards) c.draw();
    const n = this.picked.size;
    this.countText.setText(`${n} / ${data.LoadoutSlots} equipped`);
    this.countText.setColor(n === data.LoadoutSlots ? '#86efac' : '#fca5a5');
    this.deploy.setEnabled(n === data.LoadoutSlots);
  }
}
