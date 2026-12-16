import Phaser from 'phaser';
import data from '../../data/game.json';
import { Board, makeRng, JUNK } from '../core/board.js';
import { Battle, effectsForStep, weakResist } from '../core/combat.js';
import {
  W, H, BATTLE_H, CELL, BOARD_X, BOARD_Y, BAR, TOWER, ENEMY, INK, INK_HEX,
  FONT, hex, text, tweenP, wait, button, panel,
} from '../layout.js';
import { chip, landscape } from './LoadoutScene.js';

const cellX = (c) => BOARD_X + c * CELL + CELL / 2;
const cellY = (r) => BOARD_Y + r * CELL + CELL / 2;
const typeName = (t) => data.DamageTypes[t].Name.toUpperCase();
const GEM_SCALE = (CELL - 10) / 150;
const LABEL = { fontFamily: FONT, color: '#f3f4f6' };
// Where each defence system sits on the tower (x, y from the tower's foot; h = height on screen).
const MOUNTS = {
  emp: { x: -46, y: -256, h: 100 },
  cannon: { x: 48, y: -256, h: 70 },
  laser: { x: 104, y: -150, h: 54, ox: -10 },
  plasma: { x: 112, y: 6, h: 84 },
  shield: { x: -92, y: 6, h: 92 },
  repair: { x: 2, y: -318, h: 58, hover: true },
};
const TOWER_H = 260;

export class BattleScene extends Phaser.Scene {
  constructor() {
    super('Battle');
  }

  create({ stage = 0, loadout = data.DefaultLoadout, seed }) {
    this.stageIndex = stage;
    this.stage = data.Stages[stage];
    this.loadout = loadout;
    this.battle = new Battle(data, { loadout, enemies: this.stage.Enemies });
    const colors = loadout.map((id) => data.Modules.find((m) => m.id === id).Color);
    this.board = new Board({ rows: data.Board.Rows, cols: data.Board.Cols, colors, rng: makeRng(seed ?? Date.now()) });
    this.busy = false;
    this.over = false;
    this.selected = null;
    this.sprites = new Map(); // gem id -> container
    this.moves = 0;

    this.drawBackdrop();
    this.drawTower();
    this.enemyBox = this.add.container(ENEMY.x, ENEMY.groundY).setDepth(4);
    this.hud = this.add.container(0, 0).setDepth(8);
    this.drawEnemy();
    this.bars = this.add.graphics().setDepth(9);
    this.barText = {
      tower: text(this, BAR.leftX - 4, BAR.bottom + 22, '', 20).setOrigin(0, 0.5).setDepth(9),
      enemy: text(this, BAR.rightX + BAR.w + 4, BAR.bottom + 22, '', 20).setOrigin(1, 0.5).setDepth(9),
    };
    this.add.image(BAR.leftX + BAR.w / 2, BAR.top - 20, 'gem_red').setScale(0.22).setDepth(9);
    this.drawBars();
    this.comboText = text(this, W / 2, BOARD_Y - 22, '', 34, '#fde047').setDepth(30);

    this.boardMask();
    for (const g of this.board.cells()) this.makeGem(g);
    this.selRing = this.add.rectangle(0, 0, CELL - 4, CELL - 4).setStrokeStyle(6, 0xffffff).setVisible(false).setDepth(3);
    this.tweens.add({ targets: this.selRing, alpha: 0.4, yoyo: true, repeat: -1, duration: 400 });
    this.setupInput();

    window.GS.battle = this; // play-test hook
  }

  // ---------- drawing ----------

  drawBackdrop() {
    landscape(this, this.stage.Bg, TOWER.groundY);
    // Board well.
    const g = this.add.graphics();
    g.fillStyle(0x0b0d12, 1).fillRect(0, BATTLE_H, W, H - BATTLE_H);
    // Hazard stripes along the top of the console.
    g.fillStyle(0x000000, 1).fillRect(0, BATTLE_H - 4, W, 16);
    for (let x = -20; x < W; x += 36) g.fillStyle(0xca8a04, 1).fillTriangle(x, BATTLE_H + 12, x + 18, BATTLE_H + 12, x + 30, BATTLE_H - 4).fillTriangle(x, BATTLE_H + 12, x + 12, BATTLE_H - 4, x + 30, BATTLE_H - 4);
    g.fillStyle(0x000000, 0.6).fillRect(0, BATTLE_H + 12, W, 4);
    g.fillStyle(0x141922, 1).fillRect(BOARD_X - 10, BOARD_Y - 10, CELL * 7 + 20, CELL * 7 + 20);
    g.lineStyle(4, 0x3a4252, 1).strokeRect(BOARD_X - 10, BOARD_Y - 10, CELL * 7 + 20, CELL * 7 + 20);
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 7; c++)
        if ((r + c) % 2 === 0) g.fillStyle(0x1a2029, 1).fillRect(BOARD_X + c * CELL + 2, BOARD_Y + r * CELL + 2, CELL - 4, CELL - 4);
    text(this, W / 2, 30, this.stage.Name.toUpperCase(), 26, '#fdba74').setDepth(8);
    this.waveText = text(this, W / 2, 62, '', 20).setDepth(8);
  }

  drawTower() {
    const t = this.add.container(TOWER.x, TOWER.groundY).setDepth(5);
    this.tower = t;
    t.add(this.add.ellipse(0, 4, 300, 26, 0x000000, 0.45));
    const body = this.add.image(0, 6, 't_tower').setOrigin(0.5, 1);
    body.setScale(TOWER_H / body.height);
    t.add(body);
    // One weapon or system per equipped module, each on its own mount.
    this.moduleLights = {};
    for (const id of this.loadout) {
      const m = data.Modules.find((mm) => mm.id === id);
      const p = MOUNTS[id];
      const w = this.add.image(p.x, p.y, m.Art).setOrigin(0.5, 1);
      w.setScale(p.h / w.height);
      t.add(w);
      if (p.hover) this.tweens.add({ targets: w, y: p.y - 12, yoyo: true, repeat: -1, duration: 1100, ease: 'Sine.easeInOut' });
      const muzzle = { x: TOWER.x + p.x + w.displayWidth * 0.42 + (p.ox || 0), y: TOWER.groundY + p.y - p.h * 0.62 };
      this.moduleLights[m.Color] = { ...muzzle, w, mod: m, base: w.scale, homeX: p.x };
    }
    this.towerTopY = TOWER.groundY - TOWER_H - 60;
    // Shield bubble around the whole tower.
    this.shieldDome = this.add.image(TOWER.x, TOWER.groundY + 16, 'shield_dome').setOrigin(0.5, 1)
      .setDisplaySize(330, TOWER_H + 110).setAlpha(0).setDepth(6).setTint(0x7dd3fc).setBlendMode('ADD');
    this.domeScale = this.shieldDome.scaleX;
  }

  // The tower reacts: a jolt when hit, a lift when repaired.
  towerReact(kind) {
    if (kind === 'hit') this.tweens.add({ targets: this.tower, x: TOWER.x - 8, yoyo: true, repeat: 2, duration: 45 });
    else this.tweens.add({ targets: this.tower, y: TOWER.groundY - 6, yoyo: true, duration: 120 });
  }

  enemyArt() {
    const en = this.battle.enemy;
    return en.phase === 2 && en.def.Phase2Art ? en.def.Phase2Art : en.def.Art;
  }

  drawEnemy() {
    const en = this.battle.enemy;
    if (this.animTimer) this.animTimer.remove();
    this.tweens.killTweensOf(this.enemyBox.list);
    this.enemyBox.removeAll(true);
    if (this.hud.list.length) this.tweens.killTweensOf(this.hud.list);
    this.hud.removeAll(true);
    this.enemyBox.setAlpha(1).setScale(1).setAngle(0).setPosition(ENEMY.x, ENEMY.groundY);
    if (!en) return;
    const art = this.enemyArt();
    const hover = art.Hover || 0;
    const shadow = this.add.ellipse(0, 4, 300, 24, 0x000000, 0.5);
    const spr = this.add.image(0, -hover, art.Frames[0]).setOrigin(0.5, 1);
    spr.setScale(Math.min(art.Height / spr.height, 350 / spr.width));
    if (art.Tint) spr.setTint(hex(art.Tint));
    this.enemyBox.add([shadow, spr]);
    this.enemySprite = spr;
    this.enemyH = spr.displayHeight + hover;
    let f = 0;
    if (art.Frames.length > 1)
      this.animTimer = this.time.addEvent({ delay: 1000 / art.Fps, loop: true, callback: () => spr.setTexture(art.Frames[(++f) % art.Frames.length]) });
    if (hover) this.tweens.add({ targets: spr, y: -hover - 14, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    else this.tweens.add({ targets: spr, scaleY: spr.scaleY * 1.03, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });

    // Name, intent bubble and weakness chips live in the HUD layer, not the moving container.
    // Pinned under the stage title, so the tallest kaiju still fit.
    const name = en.phase === 2 && en.def.Phase2Name ? en.def.Phase2Name : en.name;
    this.nameText = text(this, ENEMY.x, 104, name.toUpperCase(), 24);
    this.intentBg = panel(this, ENEMY.x, 146, 260, 46, 0x7f1d1d, 0.9);
    this.intentText = this.add.text(ENEMY.x, 146, '', { ...LABEL, fontSize: '22px' }).setOrigin(0.5);
    this.chips = this.add.container(0, 0);
    this.hud.add([this.nameText, this.intentBg, this.intentText, this.chips]);
    this.refreshChips();
    this.refreshIntent();
    const total = this.stage.Enemies.length, left = this.battle.queue.length;
    this.waveText.setText(`ENEMY ${total - left} / ${total}`);
  }

  refreshChips() {
    const en = this.battle.enemy;
    this.chips.removeAll(true);
    if (!en) return;
    const { weak, resist } = weakResist(data, en.traits);
    const items = [...weak.map((t) => [t, true]), ...resist.map((t) => [t, false])];
    items.forEach(([t, isWeak], i) => {
      const alone = i === items.length - 1 && i % 2 === 0;
      const x = ENEMY.x + (alone ? 0 : i % 2 === 0 ? -78 : 78);
      const y = ENEMY.groundY + 22 + Math.floor(i / 2) * 26;
      this.chips.add(chip(this, x, y, t, isWeak, 15));
    });
  }

  refreshIntent() {
    const en = this.battle.enemy;
    if (!en || !this.intentText || !this.intentText.active) return;
    const it = en.intent;
    const label = { strike: `ATTACK ${it.Value}`, heavy: `RAMPAGE ${it.Value}!`, scrap: `DEBRIS ×${it.Value}`, repair: `REGROW +${it.Value}` }[it.Type];
    const when = en.countdown <= 1 ? 'NOW' : `in ${en.countdown}`;
    this.intentText.setText(`${en.stunned ? 'STUNNED · ' : ''}${label} ${when}`);
    this.intentText.setColor(it.Type === 'heavy' ? '#fb923c' : it.Type === 'repair' ? '#4ade80' : it.Type === 'scrap' ? '#cbd5e1' : '#f87171');
    this.intentBg.setSize(Math.max(200, this.intentText.width + 36), 46);
    this.tweens.killTweensOf([this.intentText, this.intentBg]);
    this.intentText.setScale(1);
    this.intentBg.setScale(1);
    if (en.countdown <= 1 && !en.stunned)
      this.tweens.add({ targets: [this.intentText, this.intentBg], scale: 1.1, yoyo: true, repeat: -1, duration: 360 });
  }

  drawBars() {
    const g = this.bars;
    const t = this.battle.tower, en = this.battle.enemy;
    const span = BAR.bottom - BAR.top;
    const frame = (x) => {
      g.fillStyle(INK_HEX, 1).fillRoundedRect(x - 5, BAR.top - 5, BAR.w + 10, span + 10, 12);
      g.fillStyle(0x0f172a, 1).fillRoundedRect(x, BAR.top, BAR.w, span, 8);
    };
    g.clear();
    frame(BAR.leftX);
    const hpH = span * (t.hp / t.maxHp);
    if (hpH > 0) g.fillStyle(0x4ade80, 1).fillRoundedRect(BAR.leftX, BAR.bottom - hpH, BAR.w, hpH, Math.min(8, hpH / 2));
    const shH = Math.min(span - hpH, span * (t.shield / t.maxHp));
    if (shH > 0) g.fillStyle(0x38bdf8, 1).fillRect(BAR.leftX, BAR.bottom - hpH - shH, BAR.w, shH);
    this.barText.tower.setText(`${Math.ceil(t.hp)}${t.shield > 0 ? `+${Math.floor(t.shield)}` : ''}`);
    frame(BAR.rightX);
    if (en) {
      const eh = span * Math.max(0, en.hp / en.maxHp);
      if (eh > 0) g.fillStyle(0xef4444, 1).fillRoundedRect(BAR.rightX, BAR.bottom - eh, BAR.w, eh, Math.min(8, eh / 2));
      if (en.def.PhaseAt) g.fillStyle(0xffffff, 1).fillRect(BAR.rightX - 6, BAR.bottom - span * en.def.PhaseAt - 2, BAR.w + 12, 4);
      this.barText.enemy.setText(`${Math.ceil(en.hp)}`);
    } else this.barText.enemy.setText('');
    this.shieldDome.setAlpha(t.shield > 0 ? 0.3 + 0.45 * (t.shield / this.battle.shieldCap) : 0);
  }

  // ---------- gems ----------

  boardMask() {
    const shape = this.make.graphics({}, false).fillRect(BOARD_X - 8, BOARD_Y - 6, CELL * 7 + 16, CELL * 7 + 14);
    this.gemMask = shape.createGeometryMask();
  }

  makeGem(g) {
    const c = this.add.container(cellX(g.c), cellY(g.r));
    const base = this.add.image(0, 0, `gem_${g.color}`).setScale(GEM_SCALE);
    const over = this.add.image(0, 0, 'fx_white_5').setVisible(false);
    c.add([base, over]);
    c.base = base;
    c.over = over;
    c.setMask(this.gemMask).setDepth(2);
    this.sprites.set(g.id, c);
    this.styleGem(c, g);
    return c;
  }

  styleGem(c, g) {
    c.base.setTexture(`gem_${g.color}`).setScale(GEM_SCALE).setAlpha(1);
    const sp = g.special && g.special !== 'novaSpent' ? g.special : null;
    this.tweens.killTweensOf(c.over);
    c.over.setVisible(!!sp).setAngle(0).setAlpha(1).clearTint();
    if (sp === 'lineH' || sp === 'lineV') {
      c.over.setTexture('fx_white_5').setScale(0.34).setAngle(sp === 'lineH' ? 90 : 0).setAlpha(0.95);
      this.tweens.add({ targets: c.over, alpha: 0.5, yoyo: true, repeat: -1, duration: 420 });
    } else if (sp === 'bomb') {
      c.over.setTexture('fx_white_2');
      c.over.setScale((CELL * 0.8) / c.over.width);
      this.tweens.add({ targets: c.over, angle: 360, repeat: -1, duration: 2400 });
    } else if (sp === 'nova') {
      c.base.setAlpha(0.55);
      c.over.setTexture('fx_yellow_3');
      c.over.setScale((CELL * 0.72) / c.over.width);
      this.tweens.add({ targets: c.over, angle: 360, repeat: -1, duration: 3000 });
    }
  }

  // Makes the sprites match the board exactly (after a shuffle).
  async syncBoard(animate = true) {
    const alive = new Set();
    const tw = [];
    for (const g of this.board.cells()) {
      alive.add(g.id);
      let c = this.sprites.get(g.id);
      if (!c) {
        c = this.makeGem(g);
        c.setScale(0);
        tw.push(tweenP(this, { targets: c, scale: 1, duration: 200 }));
      }
      this.styleGem(c, g);
      if (animate) tw.push(tweenP(this, { targets: c, x: cellX(g.c), y: cellY(g.r), duration: 320, ease: 'Cubic.easeInOut' }));
      else c.setPosition(cellX(g.c), cellY(g.r));
    }
    for (const [id, c] of this.sprites) if (!alive.has(id)) (c.destroy(), this.sprites.delete(id));
    await Promise.all(tw);
  }

  // ---------- input ----------

  cellAt(x, y) {
    const c = Math.floor((x - BOARD_X) / CELL), r = Math.floor((y - BOARD_Y) / CELL);
    return r >= 0 && r < 7 && c >= 0 && c < 7 ? [r, c] : null;
  }

  setupInput() {
    this.input.on('pointerdown', (p) => {
      if (this.busy || this.over) return;
      const cell = this.cellAt(p.x, p.y);
      this.drag = cell ? { cell, x: p.x, y: p.y, swiped: false } : null;
    });
    this.input.on('pointermove', (p) => {
      const d = this.drag;
      if (!d || d.swiped || this.busy || !p.isDown) return;
      const dx = p.x - d.x, dy = p.y - d.y;
      if (Math.hypot(dx, dy) < CELL * 0.35) return;
      d.swiped = true;
      const [r, c] = d.cell;
      const [r2, c2] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
      this.select(null);
      this.trySwap(r, c, r2, c2);
    });
    this.input.on('pointerup', (p) => {
      const d = this.drag;
      this.drag = null;
      if (!d || d.swiped || this.busy || this.over) return;
      const cell = this.cellAt(p.x, p.y);
      if (!cell || cell[0] !== d.cell[0] || cell[1] !== d.cell[1]) return;
      this.tapCell(...cell);
    });
  }

  tapCell(r, c) {
    const s = this.selected;
    if (s && this.board.isAdjacent(s[0], s[1], r, c)) {
      this.select(null);
      this.trySwap(s[0], s[1], r, c);
    } else if (s && s[0] === r && s[1] === c) this.select(null);
    else this.select([r, c]);
  }

  select(cell) {
    this.selected = cell;
    this.selRing.setVisible(!!cell);
    if (cell) this.selRing.setPosition(cellX(cell[1]), cellY(cell[0]));
  }

  // ---------- a move ----------

  async trySwap(r1, c1, r2, c2) {
    if (this.busy || this.over || !this.board.canSwap(r1, c1, r2, c2)) return;
    this.busy = true;
    const a = this.sprites.get(this.board.at(r1, c1).id);
    const b = this.sprites.get(this.board.at(r2, c2).id);
    const res = this.board.swap(r1, c1, r2, c2);
    await Promise.all([
      tweenP(this, { targets: a, x: cellX(c2), y: cellY(r2), duration: 150 }),
      tweenP(this, { targets: b, x: cellX(c1), y: cellY(r1), duration: 150 }),
    ]);
    if (!res.valid) {
      await Promise.all([
        tweenP(this, { targets: a, x: cellX(c1), y: cellY(r1), duration: 150 }),
        tweenP(this, { targets: b, x: cellX(c2), y: cellY(r2), duration: 150 }),
      ]);
      this.busy = false;
      return;
    }
    this.moves++;
    for (const step of res.steps) await this.playStep(step);
    this.tweens.add({ targets: this.comboText, alpha: 0, duration: 300, onComplete: () => this.comboText.setText('').setAlpha(1) });
    if (res.shuffle) {
      this.floatText(W / 2, BOARD_Y + CELL * 3.5, 'NO MOVES: SHUFFLE!', '#fde047', 38);
      await this.syncBoard();
    }
    await this.afterMove();
    this.busy = false;
  }

  async playStep(step) {
    // 1. Clear (and mark new specials).
    const gone = [];
    for (const cl of step.cleared) {
      const c = this.sprites.get(cl.id);
      if (!c) continue;
      this.sprites.delete(cl.id);
      this.burst(c.x, c.y, cl.color);
      gone.push(tweenP(this, { targets: c, scale: 1.3, alpha: 0, duration: 170 }).then(() => c.destroy()));
    }
    for (const cr of step.created) {
      const c = this.sprites.get(cr.id);
      if (c) {
        this.styleGem(c, cr);
        this.tweens.add({ targets: c, scale: 1.3, yoyo: true, duration: 150 });
        this.flash(c.x, c.y, 'fx_white_6', 0xffffff, 0.9);
      }
    }
    if (step.cascade > 0) {
      this.comboText.setAlpha(1).setText(`COMBO ×${(1 + data.Balance.CascadeStep * step.cascade).toFixed(2)}`);
      this.tweens.add({ targets: this.comboText, scale: { from: 1.5, to: 1 }, duration: 220, ease: 'Back.easeOut' });
    }

    // 2. Fire the modules.
    const effects = effectsForStep(data, step, this.battle.modules);
    effects.forEach((e, i) => this.time.delayedCall(i * 110, () => this.fire(e)));
    await Promise.all(gone);

    // 3. Drop and refill.
    const drops = [];
    for (const m of step.moves) {
      const c = this.sprites.get(m.id);
      if (c) drops.push(tweenP(this, { targets: c, y: cellY(m.r), duration: 100 + 45 * (m.r - m.fromR), ease: 'Bounce.easeOut' }));
    }
    for (const s of step.spawns) {
      const c = this.makeGem(s);
      c.y = cellY(s.fromR);
      drops.push(tweenP(this, { targets: c, y: cellY(s.r), duration: 120 + 45 * (s.r - s.fromR), ease: 'Bounce.easeOut' }));
    }
    await Promise.all(drops);
    await wait(this, Math.max(0, effects.length * 110 - 180));
  }

  enemyCentre() {
    return { x: ENEMY.x, y: ENEMY.groundY - this.enemyH * 0.5 };
  }

  // Applies one effect to the battle and shows it.
  fire(e) {
    if (!this.battle.enemy && e.kind !== 'heal' && e.kind !== 'shield') return;
    const res = this.battle.apply(e);
    const light = this.moduleLights[e.color];
    if (light) {
      const w = light.w;
      w.setTintFill(hex(light.mod.Hex));
      this.time.delayedCall(70, () => w.active && w.clearTint());
      if (e.kind === 'damage') {
        w.x = light.homeX;
        this.tweens.add({ targets: w, x: light.homeX - 8, yoyo: true, duration: 70 });
        this.flash(light.x, light.y, 'fx_yellow_6', hex(light.mod.Hex), 0.35);
      }
    }
    const { x: ex, y: ey } = this.enemyCentre();
    const from = light ? { x: light.x, y: light.y } : { x: TOWER.x, y: TOWER.groundY - 200 };

    if (e.kind === 'heal') {
      for (let i = 0; i < 4; i++) {
        const h = this.add.image(TOWER.x + Phaser.Math.Between(-60, 60), TOWER.groundY - 60, 'gem_red').setScale(0.2).setDepth(20);
        this.tweens.add({ targets: h, y: h.y - 180 - i * 20, alpha: 0, delay: i * 60, duration: 800, onComplete: () => h.destroy() });
      }
      this.floatText(TOWER.x, this.towerTopY, `+${Math.round(res.value)} HP`, '#4ade80');
      for (let i = 0; i < 6; i++) this.time.delayedCall(i * 60, () => this.flash(TOWER.x + Phaser.Math.Between(-80, 80), TOWER.groundY - Phaser.Math.Between(40, 300), 'fx_yellow_2', 0xfef08a, 0.2));
      this.towerReact('lift');
    } else if (e.kind === 'shield') {
      this.floatText(TOWER.x, this.towerTopY, `+${Math.round(res.value)} SHIELD`, '#7dd3fc');
      this.drawBars();
      this.tweens.killTweensOf(this.shieldDome);
      this.tweens.add({ targets: this.shieldDome, scaleX: { from: this.domeScale * 1.08, to: this.domeScale }, duration: 260 });
      for (let i = 0; i < 3; i++) this.flash(TOWER.x + Phaser.Math.Between(-90, 90), TOWER.groundY - Phaser.Math.Between(60, 360), 'fx_white_7', 0x7dd3fc, 0.4);
    } else if (e.kind === 'damage') {
      if (e.type === 'energy') {
        const ang = Phaser.Math.Angle.Between(from.x, from.y, ex, ey);
        // Railgun: a white-hot slug trail with a yellow corona.
        const len = Phaser.Math.Distance.Between(from.x, from.y, ex, ey);
        const glow = this.add.image(from.x, from.y, 'beam_yellow').setOrigin(0.5, 0).setDepth(7).setBlendMode('ADD')
          .setRotation(ang - Math.PI / 2).setDisplaySize(30, len);
        const core = this.add.rectangle(from.x, from.y, len, 4, 0xffffff).setOrigin(0, 0.5).setRotation(ang).setDepth(7);
        this.tweens.add({ targets: [glow, core], alpha: 0, scaleX: 0.2, duration: 320, onComplete: () => (glow.destroy(), core.destroy()) });
        this.cameras.main.shake(80, 0.004);
        this.hitEnemy(res, 'burst_yellow', 0xffffff);
      } else if (e.type === 'kinetic') {
        for (let i = 0; i < 3; i++) {
          // Autocannon tracers.
          const tx = ex + Phaser.Math.Between(-24, 24), ty = ey + Phaser.Math.Between(-30, 30);
          const shot = this.add.rectangle(from.x, from.y, 26, 5, 0xfef08a).setDepth(7)
            .setRotation(Phaser.Math.Angle.Between(from.x, from.y, tx, ty));
          this.tweens.add({
            targets: shot, x: tx, y: ty,
            delay: i * 70, duration: 170,
            onComplete: () => {
              shot.destroy();
              if (i === 2) this.hitEnemy(res, 'burst_green', 0xffffff);
              else this.flash(ex, ey, 'burst_green', 0xffffff, 0.25);
            },
          });
        }
      } else {
        // Napalm: a burning arc that leaves a fire trail.
        const ball = this.add.image(from.x, from.y, 'fx_yellow_3').setTint(0xf97316).setScale(0.45).setDepth(7).setBlendMode('ADD');
        const trail = this.add.particles(0, 0, 'fx_white_1', {
          follow: ball, lifespan: 380, scale: { start: 0.16, end: 0 }, alpha: { start: 0.9, end: 0 },
          tint: [0xfde047, 0xf97316, 0xdc2626], frequency: 18, blendMode: 'ADD',
        }).setDepth(7);
        this.tweens.addCounter({
          from: 0, to: 1, duration: 360,
          onUpdate: (tw) => {
            const k = tw.getValue();
            ball.setPosition(from.x + (ex - from.x) * k, from.y + (ey - from.y) * k - Math.sin(k * Math.PI) * 140).setAngle(k * 540);
          },
          onComplete: () => {
            ball.destroy();
            trail.stop();
            this.time.delayedCall(400, () => trail.destroy());
            this.hitEnemy(res, 'burst_yellow', 0xf97316);
          },
        });
      }
    } else if (e.kind === 'emp' && this.battle.enemy) {
      // The dish sends a pulse wave across the field.
      for (let i = 0; i < 3; i++) {
        const wave = this.add.ellipse(from.x, from.y, 40, 70).setStrokeStyle(4, 0xe879f9).setDepth(7);
        this.tweens.add({ targets: wave, x: ex, y: ey, scale: 3, alpha: 0, delay: i * 90, duration: 380, onComplete: () => wave.destroy() });
      }
      const ring = this.add.image(ex, ey, 'ring_pink').setDepth(7).setScale(1.2);
      this.tweens.add({ targets: ring, scale: 5, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
      this.flash(ex, ey, 'burst_pink', 0xffffff, 0.5);
      this.floatText(ex, ey - 130, res.stun ? 'STUNNED!' : res.value > 0 ? `DELAY +${res.value}` : 'DELAY MAXED', '#f9a8d4');
      this.refreshIntent();
    }
    if (e.kind !== 'damage') this.drawBars();
  }

  hitEnemy(res, burstKey, tint) {
    this.drawBars();
    if (!this.enemySprite || !this.enemySprite.active) return;
    const { x: ex, y: ey } = this.enemyCentre();
    let label = `${Math.round(res.value)}`;
    if (res.mult > 1) label += ' WEAK!';
    else if (res.mult < 1) label += ' resist';
    this.floatText(ex + Phaser.Math.Between(-50, 50), ey - 50, label, res.mult > 1 ? '#fde047' : res.mult < 1 ? '#cbd5e1' : '#ffffff', res.mult > 1 ? 40 : 30);
    this.flash(ex, ey, burstKey, tint, res.mult > 1 ? 0.75 : 0.5);
    this.tweens.add({ targets: this.enemyBox, x: ENEMY.x + 12, yoyo: true, duration: 50 });
    const spr = this.enemySprite;
    const art = this.enemyArt();
    spr.setTintFill(0xffffff);
    this.time.delayedCall(70, () => spr.active && (art.Tint ? spr.setTint(hex(art.Tint)) : spr.clearTint()));
    const en = this.battle.enemy;
    if (en && en.phaseChanged) {
      en.phaseChanged = false;
      this.phaseTwo();
    }
  }

  // The boss's shell breaks and the pilot flies out with new weaknesses.
  phaseTwo() {
    const { x, y } = this.enemyCentre();
    for (let i = 0; i < 6; i++)
      this.time.delayedCall(i * 70, () => this.flash(x + Phaser.Math.Between(-90, 90), y + Phaser.Math.Between(-90, 90), 'burst_yellow', 0xf97316, 0.7));
    this.cameras.main.shake(300, 0.01);
    this.drawEnemy();
    const w = weakResist(data, this.battle.enemy.traits).weak.map(typeName).join(', ');
    this.floatText(W / 2, Math.max(210, ENEMY.groundY - this.enemyH - 40), `IT'S ENRAGED! WEAK TO ${w}`, '#fca5a5', 28);
  }

  async afterMove() {
    await wait(this, 200);
    if (this.battle.enemyDead) return this.enemyDefeated();

    const t = this.battle.enemyTurn();
    if (t.burn > 0) {
      const { x, y } = this.enemyCentre();
      for (let i = 0; i < 4; i++) {
        const fl = this.add.image(x + Phaser.Math.Between(-50, 50), y + 30, 'fx_yellow_6').setTint(0xf97316).setScale(0.3).setDepth(7);
        this.tweens.add({ targets: fl, y: fl.y - 90, alpha: 0, delay: i * 70, duration: 600, onComplete: () => fl.destroy() });
      }
      this.floatText(x, y - 110, `BURN ${Math.round(t.burn)}`, '#fb923c');
      this.drawBars();
      if (this.battle.enemy.phaseChanged) {
        this.battle.enemy.phaseChanged = false;
        this.phaseTwo();
      }
      if (this.battle.enemyDead) {
        await wait(this, 300);
        return this.enemyDefeated();
      }
    }
    const a = t.action;
    if (a) {
      if (a.Type === 'stunned') {
        this.floatText(ENEMY.x, Math.max(200, ENEMY.groundY - this.enemyH - 30), 'STUNNED: SKIPS ACTION', '#f9a8d4');
      } else {
        await tweenP(this, { targets: this.enemyBox, x: ENEMY.x - 70, yoyo: true, duration: 150, ease: 'Quad.easeIn' });
        if (a.Type === 'strike' || a.Type === 'heavy') {
          const heavy = a.Type === 'heavy';
          this.flash(TOWER.x + 40, TOWER.groundY - 220, heavy ? 'burst_yellow' : 'burst_blue', heavy ? 0xef4444 : 0xffffff, heavy ? 1 : 0.6);
          if (a.absorbed > 0) this.floatText(TOWER.x + 70, TOWER.groundY - 320, `-${a.absorbed} shield`, '#7dd3fc');
          if (a.hpLoss > 0) {
            this.floatText(TOWER.x, TOWER.groundY - 260, `-${a.hpLoss}`, '#f87171', heavy ? 46 : 34);
            this.towerReact('hit');
          }
          this.cameras.main.shake(heavy ? 280 : 140, heavy ? 0.014 : 0.006);
          if (heavy) this.cameras.main.flash(160, 255, 80, 60);
        } else if (a.Type === 'repair') {
          const { x, y } = this.enemyCentre();
          for (let i = 0; i < 4; i++) this.flash(x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-60, 60), 'fx_white_3', 0x4ade80, 0.3);
          this.floatText(x, y - 110, `REPAIRED +${Math.round(a.healed)}`, '#86efac');
        } else if (a.Type === 'scrap') {
          await this.throwScrap(a.Value);
        }
      }
    }
    this.drawBars();
    this.refreshIntent();
    if (this.battle.towerDead) return this.defeat();
  }

  // Enemy "scrap": crates fly onto the board and turn gems into junk.
  async throwScrap(n) {
    this.floatText(W / 2, BOARD_Y - 24, `DEBRIS: ${n} BLOCKED`, '#e2e8f0', 30);
    const { junk, shuffle } = this.board.addJunk(n);
    const { x: ex, y: ey } = this.enemyCentre();
    await Promise.all(junk.map((j, i) => new Promise((done) => {
      const crate = this.add.image(ex, ey, 'gem_junk').setScale(0.3).setDepth(25);
      const tx = cellX(j.c), ty = cellY(j.r);
      this.tweens.addCounter({
        from: 0, to: 1, delay: i * 80, duration: 420,
        onUpdate: (tw) => {
          const k = tw.getValue();
          crate.setPosition(ex + (tx - ex) * k, ey + (ty - ey) * k - Math.sin(k * Math.PI) * 160).setAngle(k * 360).setScale(0.3 + 0.27 * k);
        },
        onComplete: () => {
          crate.destroy();
          const c = this.sprites.get(j.id);
          if (c) {
            this.styleGem(c, { color: JUNK, special: null });
            this.tweens.add({ targets: c, scale: { from: 1.3, to: 1 }, duration: 200 });
          }
          done();
        },
      });
    })));
    if (shuffle) await this.syncBoard();
  }

  async enemyDefeated() {
    if (this.animTimer) this.animTimer.remove();
    const { x, y } = this.enemyCentre();
    for (let i = 0; i < 5; i++)
      this.time.delayedCall(i * 80, () => this.flash(x + Phaser.Math.Between(-70, 70), y + Phaser.Math.Between(-70, 70), 'burst_yellow', 0xffffff, 0.6));
    this.floatText(x, y - 140, 'KAIJU DOWN!', '#fdba74', 44);
    this.tweens.killTweensOf(this.hud.list);
    this.hud.removeAll(true);
    await tweenP(this, { targets: this.enemyBox, alpha: 0, angle: 25, y: ENEMY.groundY + 30, duration: 500, ease: 'Quad.easeIn' });
    const next = this.battle.spawnNext();
    if (next) {
      this.drawEnemy();
      this.enemyBox.x = W + 220;
      await tweenP(this, { targets: this.enemyBox, x: ENEMY.x, duration: 600, ease: 'Back.easeOut' });
      this.drawBars();
      return;
    }
    this.drawBars();
    this.endOverlay(true);
  }

  defeat() {
    this.tweens.add({ targets: this.tower, angle: -4, y: TOWER.groundY + 12, duration: 600, ease: 'Quad.easeIn' });
    this.endOverlay(false);
  }

  endOverlay(won) {
    this.over = true;
    this.select(null);
    this.add.rectangle(W / 2, H / 2, W, H, 0x0b1020, 0.65).setDepth(50).setInteractive();
    const last = this.stageIndex >= data.Stages.length - 1;
    const box = this.add.container(W / 2, H / 2).setDepth(51);
    box.add(panel(this, 0, 0, 560, 440, won ? 0x65a30d : 0xb91c1c));
    const title = won ? (last ? 'CITY SAVED' : 'SECTOR HELD') : 'TOWER LOST';
    box.add(text(this, 0, -150, title, 56, won ? '#a3e635' : '#f87171'));
    const pic = this.add.image(0, 10, 't_tower').setOrigin(0.5, 1);
    pic.setScale(150 / pic.height);
    if (!won) pic.setTint(0x3f3f46).setAngle(-12);
    box.add(pic);
    box.add(this.add.text(0, 52, `${this.moves} moves`, { ...LABEL, fontSize: '28px' }).setOrigin(0.5));
    if (won && last) box.add(this.add.text(0, 86, 'End of the prototype. Thanks for testing!', { ...LABEL, fontSize: '20px', color: '#94a3b8' }).setOrigin(0.5));
    const nextStage = won ? (last ? 0 : this.stageIndex + 1) : this.stageIndex;
    const b = button(this, 0, 160, 380, 100, won ? (last ? 'PLAY AGAIN' : 'NEXT STAGE') : 'RETRY', () =>
      this.scene.start('Loadout', { stage: nextStage }), won ? 'green' : 'red');
    box.add(b);
    b.setData('tag', 'end');
    box.setScale(0.6);
    this.tweens.add({ targets: box, scale: 1, duration: 300, ease: 'Back.easeOut' });
  }

  // ---------- small effects ----------

  floatText(x, y, str, color = '#fff', size = 30) {
    const t = text(this, x, y, str, size, color).setDepth(40);
    t.setScale(0.6);
    this.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, delay: 350, duration: 800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  flash(x, y, key, tint, scale = 0.5) {
    const f = this.add.image(x, y, key).setScale(scale * 0.4).setDepth(30).setAngle(Phaser.Math.Between(0, 90));
    if (tint !== undefined && tint !== 0xffffff) f.setTint(tint);
    this.tweens.add({ targets: f, scale, alpha: { from: 1, to: 0 }, duration: 320, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
  }

  burst(x, y, color) {
    const mod = color && data.Modules.find((m) => m.Color === color);
    const col = mod ? hex(mod.Hex) : 0x94a3b8;
    this.flash(x, y, 'fx_white_6', col, 0.5);
    for (let i = 0; i < 5; i++) {
      const d = this.add.image(x, y, 'fx_white_1').setTint(col).setScale(0.18).setDepth(30);
      const a = Math.random() * Math.PI * 2, r = 36 + Math.random() * 30;
      this.tweens.add({ targets: d, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, scale: 0.05, angle: 180, duration: 340, onComplete: () => d.destroy() });
    }
  }

  // State for play-tests.
  debugState() {
    const b = this.battle;
    return {
      busy: this.busy, over: this.over, moves: this.moves,
      tower: { ...b.tower },
      enemy: b.enemy && { id: b.enemy.id, hp: b.enemy.hp, countdown: b.enemy.countdown, intent: b.enemy.intent.Type, traits: b.enemy.traits, phase: b.enemy.phase },
      sprites: this.sprites.size,
    };
  }
}
