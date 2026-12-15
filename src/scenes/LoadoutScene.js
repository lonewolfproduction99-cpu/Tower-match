import Phaser from 'phaser';
import data from '../../data/game.json';
import { weakResist } from '../core/combat.js';
import { W, H, text, button, hex } from '../layout.js';

const KEY = 'gridsentinel.loadout';

export function savedLoadout() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(l) && l.length === data.LoadoutSlots && l.every((id) => data.Modules.some((m) => m.id === id))) return l;
  } catch (e) { /* fall through */ }
  return data.DefaultLoadout.slice();
}

const typeName = (t) => data.DamageTypes[t].Name.toUpperCase();
const typeColor = (t) => data.DamageTypes[t].Color;

export class LoadoutScene extends Phaser.Scene {
  constructor() {
    super('Loadout');
  }

  create({ stage = 0 }) {
    this.stage = stage;
    const st = data.Stages[stage];
    this.picked = new Set(savedLoadout());

    text(this, W / 2, 50, 'PLACEHOLDER ART', 16, '#6b7280');
    text(this, W / 2, 100, `STAGE ${stage + 1}`, 26, '#93c5fd');
    text(this, W / 2, 140, st.Name.toUpperCase(), 40, '#f9fafb');

    // Intel: who is coming and what hurts them.
    text(this, W / 2, 205, 'INCOMING', 22, '#9ca3af');
    let y = 245;
    const seen = new Set();
    for (const id of st.Enemies) {
      if (seen.has(id)) continue;
      seen.add(id);
      const e = data.Enemies[id];
      const n = st.Enemies.filter((x) => x === id).length;
      const { weak, resist } = weakResist(data, e.Traits);
      this.add.circle(70, y, 16, hex(e.Hex));
      this.add.text(100, y, `${e.Name}${n > 1 ? ` ×${n}` : ''}`, { fontFamily: 'Arial', fontSize: '24px', fontStyle: 'bold', color: '#f3f4f6' }).setOrigin(0, 0.5);
      let x = 100;
      const cy = y + 32;
      for (const t of weak) x = this.chip(x, cy, `WEAK ${typeName(t)}`, typeColor(t), true);
      for (const t of resist) x = this.chip(x, cy, `RES ${typeName(t)}`, typeColor(t), false);
      y += 32;
      if (e.Phase2Traits) {
        y += 34;
        this.add.text(100, y, `Phase 2 at ${Math.round(e.PhaseAt * 100)}%: becomes ${e.Phase2Traits.map((t) => data.Traits[t].Name).join(', ')}`,
          { fontFamily: 'Arial', fontSize: '19px', color: '#fca5a5' }).setOrigin(0, 0.5);
      }
      y += 52;
    }

    // Module cards.
    text(this, W / 2, 520, `CHOOSE ${data.LoadoutSlots} MODULES`, 26, '#f9fafb');
    this.countText = text(this, W / 2, 556, '', 22, '#9ca3af');
    this.cards = [];
    data.Modules.forEach((m, i) => {
      const cx = 190 + (i % 2) * 340, cy = 650 + Math.floor(i / 2) * 150;
      this.cards.push(this.card(cx, cy, m));
    });

    this.deploy = button(this, W / 2, H - 120, 420, 96, 'DEPLOY', () => {
      try { localStorage.setItem(KEY, JSON.stringify([...this.picked])); } catch (e) { /* storage blocked: fine */ }
      this.scene.start('Battle', { stage: this.stage, loadout: data.Modules.filter((m) => this.picked.has(m.id)).map((m) => m.id) });
    });
    this.deploy.setData('tag', 'deploy');
    this.refresh();
  }

  chip(x, y, label, color, weak) {
    const t = this.add.text(x, y, label, { fontFamily: 'Arial', fontSize: '15px', fontStyle: 'bold', color: weak ? '#0b0f19' : color })
      .setOrigin(0, 0.5).setPadding(6, 3, 6, 3);
    if (weak) t.setBackgroundColor(color);
    else t.setBackgroundColor('#1f2937');
    return x + t.width + 8;
  }

  card(cx, cy, m) {
    const c = this.add.container(cx, cy);
    const bg = this.add.graphics();
    const icon = this.add.image(-110, 0, `gem_${m.Color}`).setScale(0.8);
    const name = this.add.text(-56, -26, m.Name, { fontFamily: 'Arial', fontSize: '22px', fontStyle: 'bold', color: '#f9fafb', wordWrap: { width: 200 } }).setOrigin(0, 0.5);
    const what = m.Kind === 'damage' ? `${data.DamageTypes[m.Type].Name} damage`
      : m.Kind === 'heal' ? 'Repairs tower' : m.Kind === 'shield' ? 'Adds shield' : 'Delays / stuns';
    const sub = this.add.text(-56, 16, what, { fontFamily: 'Arial', fontSize: '19px', color: m.Type ? data.DamageTypes[m.Type].Color : '#9ca3af' }).setOrigin(0, 0.5);
    c.add([bg, icon, name, sub]);
    c.setSize(310, 130).setInteractive({ useHandCursor: true });
    c.draw = () => {
      const on = this.picked.has(m.id);
      bg.clear();
      bg.fillStyle(on ? 0x1e293b : 0x0f141f, 1).fillRoundedRect(-155, -65, 310, 130, 16);
      bg.lineStyle(on ? 5 : 2, on ? hex(m.Hex) : 0x374151, 1).strokeRoundedRect(-155, -65, 310, 130, 16);
      c.setAlpha(on ? 1 : 0.6);
    };
    c.on('pointerup', () => {
      if (this.picked.has(m.id)) this.picked.delete(m.id);
      else if (this.picked.size < data.LoadoutSlots) this.picked.add(m.id);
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
