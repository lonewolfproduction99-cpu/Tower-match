import Phaser from 'phaser';
import data from '../../data/game.json';
import { weakResist } from '../core/combat.js';
import { W, H, FONT, INK, text, button, panel, hex } from '../layout.js';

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

// Sky, far hills and near ground of a stage, sized to the top of the screen.
export function landscape(scene, bg, groundY, depth = 0) {
  scene.add.rectangle(0, 0, W, groundY + 40, 0xc5e4fb).setOrigin(0).setDepth(depth);
  const k = W / 900;
  scene.add.image(0, groundY - 900 * k * 0.72, 'bg_clouds').setOrigin(0).setScale(k).setAlpha(0.9).setDepth(depth);
  scene.add.image(0, groundY - 900 * k * 0.86, `bgfar_${bg}`).setOrigin(0).setScale(k).setDepth(depth);
  // The near layer's ground line sits ~64% down the image.
  scene.add.image(0, groundY - 900 * k * 0.64, `bg_${bg}`).setOrigin(0).setScale(k).setDepth(depth);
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
    this.add.rectangle(0, GROUND + 40, W, H, 0x1b2340).setOrigin(0);
    this.add.rectangle(0, GROUND + 40, W, 8, hex('#353541')).setOrigin(0);

    text(this, W / 2, 56, `STAGE ${stage + 1}`, 30, '#bae6fd');
    text(this, W / 2, 104, st.Name.toUpperCase(), 48, '#fde047');
    text(this, W / 2, 156, 'INCOMING', 24, '#ffffff');

    // Intel: the enemies standing on their ground, with what hurts them.
    const ids = [...new Set(st.Enemies)];
    ids.forEach((id, i) => {
      const e = data.Enemies[id];
      const x = (W / (ids.length + 1)) * (i + 1);
      const img = this.add.image(x, GROUND + 4, e.Art.Frames[0]).setOrigin(0.5, 1);
      img.setScale(Math.min(120, e.Art.Height * 0.6) / img.height);
      if (e.Art.Hover) img.y -= 40;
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
    text(this, W / 2, top, `CHOOSE ${data.LoadoutSlots} MODULES`, 30);
    this.countText = text(this, W / 2, top + 36, '', 22);
    this.cards = data.Modules.map((m, i) => this.card(190 + (i % 2) * 340, top + 120 + Math.floor(i / 2) * 138, m));

    this.deploy = button(this, W / 2, H - 120, 420, 104, 'DEPLOY', () => {
      try { localStorage.setItem(KEY, JSON.stringify([...this.picked])); } catch (e) { /* storage blocked */ }
      this.scene.start('Battle', { stage: this.stage, loadout: data.Modules.filter((m) => this.picked.has(m.id)).map((m) => m.id) });
    }, 'green');
    this.deploy.setData('tag', 'deploy');
    text(this, W / 2, H - 34, 'Art by Kenney.nl (CC0) · Font Lilita One (OFL)', 15, '#94a3b8', { strokeThickness: 0 });
    this.refresh();
  }

  card(cx, cy, m) {
    const c = this.add.container(cx, cy);
    const bg = panel(this, 0, 0, 316, 122);
    const icon = this.add.image(-112, 0, `gem_${m.Color}`).setScale(0.6);
    const name = this.add.text(-62, -24, m.Name, { fontFamily: FONT, fontSize: '24px', color: INK }).setOrigin(0, 0.5);
    const what = m.Kind === 'damage' ? `${data.DamageTypes[m.Type].Name} damage`
      : m.Kind === 'heal' ? 'Repairs the tower' : m.Kind === 'shield' ? 'Shield bubble' : 'Delays & stuns';
    const sub = this.add.text(-62, 14, what, {
      fontFamily: FONT, fontSize: '20px', color: m.Type ? data.DamageTypes[m.Type].Color : '#64748b',
      stroke: m.Type ? INK : undefined, strokeThickness: m.Type ? 3 : 0,
    }).setOrigin(0, 0.5);
    const check = this.add.image(132, -36, 'icon_check').setScale(0.55);
    c.add([bg, icon, name, sub, check]);
    c.setSize(316, 122).setInteractive({ useHandCursor: true });
    c.draw = () => {
      const on = this.picked.has(m.id);
      bg.setTint(on ? 0xffffff : 0x8b93a7);
      c.setAlpha(on ? 1 : 0.72);
      check.setVisible(on);
      icon.setScale(on ? 0.6 : 0.5);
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
