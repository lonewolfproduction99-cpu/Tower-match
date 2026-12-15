import Phaser from 'phaser';
import data from '../../data/game.json';
import { Board, makeRng, JUNK } from '../core/board.js';
import { Battle, effectsForStep, weakResist } from '../core/combat.js';
import {
  W, H, BATTLE_H, CELL, BOARD_X, BOARD_Y, BAR, TOWER, ENEMY, FONT,
  hex, text, tweenP, wait, button,
} from '../layout.js';

const cellX = (c) => BOARD_X + c * CELL + CELL / 2;
const cellY = (r) => BOARD_Y + r * CELL + CELL / 2;
const typeName = (t) => data.DamageTypes[t].Name.toUpperCase();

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
    this.enemyBox = this.add.container(ENEMY.x, ENEMY.groundY);
    this.drawEnemy();
    this.bars = this.add.graphics().setDepth(5);
    this.barText = {
      tower: text(this, BAR.leftX + BAR.w / 2, BAR.bottom + 18, '', 16).setDepth(5),
      enemy: text(this, BAR.rightX + BAR.w / 2, BAR.bottom + 18, '', 16).setDepth(5),
    };
    this.drawBars();
    this.comboText = text(this, W / 2, BOARD_Y - 26, '', 28, '#fde68a').setDepth(20);

    this.boardMask();
    for (const g of this.board.cells()) this.makeGem(g);
    this.selRing = this.add.image(0, 0, 'select').setVisible(false).setDepth(3);
    this.setupInput();

    window.GS.battle = this; // play-test hook
  }

  // ---------- drawing ----------

  drawBackdrop() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b1026, 0x0b1026, 0x1e1b4b, 0x1e1b4b, 1).fillRect(0, 0, W, BATTLE_H);
    const rng = makeRng(7);
    for (let i = 0; i < 70; i++) g.fillStyle(0xffffff, 0.2 + rng() * 0.6).fillCircle(rng() * W, rng() * 420, rng() * 1.8 + 0.4);
    g.fillStyle(0x312e81, 1).fillEllipse(W * 0.75, 420, 520, 160);
    g.fillStyle(0x1f2937, 1).fillRect(0, TOWER.groundY, W, BATTLE_H - TOWER.groundY);
    g.lineStyle(3, 0x4b5563, 1).lineBetween(0, TOWER.groundY, W, TOWER.groundY);
    // Board well.
    g.fillStyle(0x0a0f1a, 1).fillRect(0, BATTLE_H, W, H - BATTLE_H);
    g.fillStyle(0x111827, 1).fillRoundedRect(BOARD_X - 8, BOARD_Y - 8, CELL * 7 + 16, CELL * 7 + 16, 18);
    for (let r = 0; r < 7; r++)
      for (let c = 0; c < 7; c++)
        if ((r + c) % 2 === 0) g.fillStyle(0x1a2234, 1).fillRect(BOARD_X + c * CELL, BOARD_Y + r * CELL, CELL, CELL);
    text(this, W / 2, 22, 'PLACEHOLDER ART', 14, '#6b7280');
    text(this, W / 2, 46, `${this.stage.Name.toUpperCase()}`, 20, '#93c5fd');
    this.waveText = text(this, W / 2, 70, '', 16, '#9ca3af');
  }

  drawTower() {
    const g = this.add.graphics();
    const x = TOWER.x, y = TOWER.groundY;
    g.fillStyle(0x374151, 1).fillPoints([{ x: x - 90, y }, { x: x + 90, y }, { x: x + 60, y: y - 50 }, { x: x - 60, y: y - 50 }], true);
    g.fillStyle(0x4b5563, 1).fillRect(x - 55, y - 370, 110, 322);
    g.lineStyle(3, 0x6b7280, 1).strokeRect(x - 55, y - 370, 110, 322);
    g.fillStyle(0x64748b, 1).fillEllipse(x, y - 372, 130, 50);
    g.fillStyle(0x93c5fd, 0.8).fillCircle(x, y - 392, 14);
    this.towerBody = g;
    // One light per equipped module, top to bottom.
    this.moduleLights = {};
    this.loadout.forEach((id, i) => {
      const m = data.Modules.find((mm) => mm.id === id);
      const ly = y - 330 + i * 60;
      const plate = this.add.rectangle(x, ly, 84, 50, 0x1f2937).setStrokeStyle(3, hex(m.Hex));
      const icon = this.add.image(x, ly, `gem_${m.Color}`).setScale(0.48);
      this.moduleLights[m.Color] = { x, y: ly, plate, icon, mod: m };
    });
    this.shieldArc = this.add.ellipse(x, y - 200, 250, 460).setStrokeStyle(6, 0x60a5fa, 0.9).setFillStyle(0x3b82f6, 0.12).setAlpha(0);
  }

  drawEnemy() {
    const en = this.battle.enemy;
    if (this.intentText) this.tweens.killTweensOf(this.intentText);
    this.enemyBox.removeAll(true);
    this.enemyBox.setAlpha(1).setScale(1).setPosition(ENEMY.x, ENEMY.groundY);
    if (!en) return;
    const big = en.def.Boss ? 1.35 : 0.8 + Math.min(en.maxHp, 300) / 600;
    const g = this.add.graphics();
    const col = hex(en.def.Hex);
    const w = 150 * big, h = 170 * big;
    g.fillStyle(0x000000, 0.35).fillEllipse(0, 0, w * 1.1, 26);
    if (en.traits.includes('organic') || en.def.Traits.includes('organic')) g.fillStyle(col, 1).fillEllipse(0, -h / 2, w, h);
    else g.fillStyle(col, 1).fillRoundedRect(-w / 2, -h, w, h, 18);
    if (en.def.Traits.includes('plated')) g.lineStyle(8, 0xcbd5e1, 1).strokeRoundedRect(-w / 2 + 8, -h + 8, w - 16, h - 16, 14);
    if (en.def.Traits.includes('shielded')) g.lineStyle(4, 0x38bdf8, 0.8).strokeCircle(0, -h / 2, Math.max(w, h) * 0.62);
    g.fillStyle(0xfef08a, 1).fillCircle(-w * 0.18, -h * 0.62, 9 * big).fillCircle(w * 0.18, -h * 0.62, 9 * big);
    this.enemyBody = g;
    const name = text(this, 0, -h - 92, en.name.toUpperCase(), 22, '#f9fafb');
    this.intentText = text(this, 0, -h - 58, '', 22, '#fca5a5');
    this.chips = this.add.container(0, 26);
    this.enemyBox.add([g, name, this.intentText, this.chips]);
    this.enemyH = h;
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
    const items = [...weak.map((t) => ['WEAK ' + typeName(t), t, true]), ...resist.map((t) => ['RES ' + typeName(t), t, false])];
    let y = 0;
    for (const [label, t, isWeak] of items) {
      const c = data.DamageTypes[t].Color;
      const chip = this.add.text(0, y, label, { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: isWeak ? '#0b0f19' : c })
        .setOrigin(0.5, 0).setPadding(6, 2, 6, 2).setBackgroundColor(isWeak ? c : '#111827');
      this.chips.add(chip);
      y += 24;
    }
  }

  refreshIntent() {
    const en = this.battle.enemy;
    if (!en || !this.intentText) return;
    const it = en.intent;
    const label = { strike: `STRIKE ${it.Value}`, heavy: `HEAVY ${it.Value}`, scrap: `SCRAP ×${it.Value}`, repair: `REPAIR ${it.Value}` }[it.Type];
    const when = en.countdown <= 1 ? 'NEXT MOVE' : `in ${en.countdown}`;
    this.intentText.setText(`${en.stunned ? 'STUNNED · ' : ''}${label} ${when}`);
    this.intentText.setColor(it.Type === 'heavy' ? '#fb923c' : it.Type === 'repair' ? '#86efac' : it.Type === 'scrap' ? '#d1d5db' : '#fca5a5');
    if (en.countdown <= 1 && !en.stunned) {
      this.tweens.killTweensOf(this.intentText);
      this.intentText.setScale(1);
      this.tweens.add({ targets: this.intentText, scale: 1.12, yoyo: true, repeat: -1, duration: 380 });
    } else {
      this.tweens.killTweensOf(this.intentText);
      this.intentText.setScale(1);
    }
  }

  drawBars() {
    const g = this.bars;
    const t = this.battle.tower, en = this.battle.enemy;
    const span = BAR.bottom - BAR.top;
    g.clear();
    // Tower: HP from the bottom, shield stacked on top of it.
    g.fillStyle(0x111827, 1).fillRoundedRect(BAR.leftX - 3, BAR.top - 3, BAR.w + 6, span + 6, 8);
    const hpH = span * (t.hp / t.maxHp);
    g.fillStyle(0x22c55e, 1).fillRect(BAR.leftX, BAR.bottom - hpH, BAR.w, hpH);
    const shH = Math.min(span - hpH, span * (t.shield / t.maxHp));
    if (shH > 0) g.fillStyle(0x60a5fa, 1).fillRect(BAR.leftX, BAR.bottom - hpH - shH, BAR.w, shH);
    this.barText.tower.setText(`${Math.ceil(t.hp)}${t.shield > 0 ? `+${Math.floor(t.shield)}` : ''}`);
    // Enemy.
    g.fillStyle(0x111827, 1).fillRoundedRect(BAR.rightX - 3, BAR.top - 3, BAR.w + 6, span + 6, 8);
    if (en) {
      const eh = span * Math.max(0, en.hp / en.maxHp);
      g.fillStyle(0xef4444, 1).fillRect(BAR.rightX, BAR.bottom - eh, BAR.w, eh);
      if (en.def.PhaseAt) g.lineStyle(3, 0xffffff, 0.8).lineBetween(BAR.rightX - 4, BAR.bottom - span * en.def.PhaseAt, BAR.rightX + BAR.w + 4, BAR.bottom - span * en.def.PhaseAt);
      this.barText.enemy.setText(`${Math.ceil(en.hp)}`);
    } else this.barText.enemy.setText('');
    this.shieldArc.setAlpha(t.shield > 0 ? 0.35 + 0.65 * (t.shield / this.battle.shieldCap) : 0);
  }

  // ---------- gems ----------

  boardMask() {
    const shape = this.make.graphics({}, false).fillRect(BOARD_X - 8, BOARD_Y - 4, CELL * 7 + 16, CELL * 7 + 12);
    this.gemMask = shape.createGeometryMask();
  }

  makeGem(g) {
    const c = this.add.container(cellX(g.c), cellY(g.r));
    const base = this.add.image(0, 0, `gem_${g.color}`);
    const over = this.add.image(0, 0, 'sp_lineH').setVisible(false);
    c.add([base, over]);
    c.base = base;
    c.over = over;
    c.setMask(this.gemMask).setDepth(2);
    this.sprites.set(g.id, c);
    this.styleGem(c, g);
    return c;
  }

  styleGem(c, g) {
    c.base.setTexture(`gem_${g.color}`);
    const sp = g.special && g.special !== 'novaSpent' ? g.special : null;
    c.over.setVisible(!!sp);
    if (sp) c.over.setTexture(`sp_${sp}`);
    if (sp === 'nova') c.base.setTint(0xffffff).setAlpha(0.55);
    else c.base.clearTint().setAlpha(1);
  }

  // Makes the sprites match the board exactly (after a shuffle or junk).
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
    this.comboText.setText('');
    if (res.shuffle) {
      this.floatText(W / 2, BOARD_Y + CELL * 3.5, 'NO MOVES: SHUFFLE', '#fde68a', 34);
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
      gone.push(tweenP(this, { targets: c, scale: 0, alpha: 0, duration: 160 }).then(() => c.destroy()));
    }
    for (const cr of step.created) {
      const c = this.sprites.get(cr.id);
      if (c) {
        this.styleGem(c, cr);
        this.tweens.add({ targets: c, scale: 1.25, yoyo: true, duration: 140 });
      }
    }
    if (step.cascade > 0) {
      this.comboText.setText(`COMBO ×${(1 + data.Balance.CascadeStep * step.cascade).toFixed(2)}`);
      this.tweens.add({ targets: this.comboText, scale: { from: 1.4, to: 1 }, duration: 200 });
    }

    // 2. Fire the modules.
    const effects = effectsForStep(data, step, this.battle.modules);
    effects.forEach((e, i) => this.time.delayedCall(i * 90, () => this.fire(e)));
    await Promise.all(gone);

    // 3. Drop and refill.
    const drops = [];
    for (const m of step.moves) {
      const c = this.sprites.get(m.id);
      if (c) drops.push(tweenP(this, { targets: c, y: cellY(m.r), duration: 90 + 45 * (m.r - m.fromR), ease: 'Quad.easeIn' }));
    }
    for (const s of step.spawns) {
      const c = this.makeGem(s);
      c.y = cellY(s.fromR);
      drops.push(tweenP(this, { targets: c, y: cellY(s.r), duration: 90 + 45 * (s.r - s.fromR), ease: 'Quad.easeIn' }));
    }
    await Promise.all(drops);
    await wait(this, Math.max(0, effects.length * 90 - 150));
  }

  // Applies one effect to the battle and shows it.
  fire(e) {
    if (!this.battle.enemy && e.kind !== 'heal' && e.kind !== 'shield') return;
    const res = this.battle.apply(e);
    const light = this.moduleLights[e.color];
    if (light) this.tweens.add({ targets: light.plate, scale: 1.25, yoyo: true, duration: 90 });
    const en = this.battle.enemy;
    const ex = ENEMY.x, ey = ENEMY.groundY - (this.enemyH || 150) / 2;

    if (e.kind === 'heal') {
      this.floatText(TOWER.x, TOWER.groundY - 420, `+${Math.round(res.value)} HP`, '#4ade80');
    } else if (e.kind === 'shield') {
      this.floatText(TOWER.x, TOWER.groundY - 420, `+${Math.round(res.value)} SHIELD`, '#93c5fd');
      this.tweens.add({ targets: this.shieldArc, scale: { from: 1.08, to: 1 }, duration: 220 });
    } else if (e.kind === 'damage') {
      const col = hex(light.mod.Hex);
      const from = { x: light.x + 40, y: light.y };
      if (e.type === 'energy') {
        const beam = this.add.line(0, 0, from.x, from.y, ex, ey, col).setOrigin(0).setLineWidth(6).setDepth(6);
        this.tweens.add({ targets: beam, alpha: 0, duration: 260, onComplete: () => beam.destroy() });
        this.hitEnemy(res, col);
      } else {
        const n = e.type === 'kinetic' ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const shot = this.add.image(from.x, from.y, 'dot').setTint(col).setScale(e.type === 'thermal' ? 2.2 : 1).setDepth(6);
          this.tweens.add({
            targets: shot, x: ex + Phaser.Math.Between(-20, 20), y: ey + Phaser.Math.Between(-30, 30), delay: i * 60, duration: 220,
            onComplete: () => {
              shot.destroy();
              if (i === n - 1) this.hitEnemy(res, col);
            },
          });
        }
      }
    } else if (e.kind === 'emp' && en) {
      const ring = this.add.circle(ex, ey, 30).setStrokeStyle(6, 0xf472b6).setDepth(6);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
      this.floatText(ex, ey - 120, res.stun ? 'STUNNED!' : res.value > 0 ? `DELAY +${res.value}` : 'DELAY MAXED', '#f9a8d4');
      this.refreshIntent();
    }
    this.drawBars();
  }

  hitEnemy(res, col) {
    if (!this.enemyBody) return;
    const ex = ENEMY.x, ey = ENEMY.groundY - (this.enemyH || 150) / 2;
    let label = `${Math.round(res.value)}`;
    if (res.mult > 1) label += ' WEAK!';
    else if (res.mult < 1) label += ' resist';
    this.floatText(ex + Phaser.Math.Between(-40, 40), ey - 40, label, res.mult > 1 ? '#fde047' : res.mult < 1 ? '#9ca3af' : '#ffffff', res.mult > 1 ? 34 : 26);
    this.tweens.add({ targets: this.enemyBox, x: ENEMY.x + 10, yoyo: true, duration: 50 });
    this.burst(ex, ey, null, col);
    const en = this.battle.enemy;
    if (en && en.phaseChanged) {
      en.phaseChanged = false;
      this.floatText(ex, ey - 160, 'PHASE 2: TRAITS CHANGED', '#fca5a5', 26);
      this.refreshChips();
    }
  }

  async afterMove() {
    await wait(this, 200);
    if (this.battle.enemyDead) return this.enemyDefeated();

    const t = this.battle.enemyTurn();
    if (t.burn > 0) {
      this.floatText(ENEMY.x, ENEMY.groundY - 220, `BURN ${Math.round(t.burn)}`, '#c084fc');
      this.drawBars();
      if (this.battle.enemyDead) {
        await wait(this, 300);
        return this.enemyDefeated();
      }
    }
    const a = t.action;
    if (a) {
      if (a.Type === 'stunned') {
        this.floatText(ENEMY.x, ENEMY.groundY - 220, 'STUNNED: SKIPS ACTION', '#f9a8d4');
      } else {
        await tweenP(this, { targets: this.enemyBox, x: ENEMY.x - 60, yoyo: true, duration: 140 });
        if (a.Type === 'strike' || a.Type === 'heavy') {
          if (a.absorbed > 0) this.floatText(TOWER.x + 60, TOWER.groundY - 300, `-${a.absorbed} shield`, '#93c5fd');
          if (a.hpLoss > 0) this.floatText(TOWER.x, TOWER.groundY - 250, `-${a.hpLoss}`, '#f87171', a.Type === 'heavy' ? 40 : 30);
          this.cameras.main.shake(a.Type === 'heavy' ? 260 : 140, a.Type === 'heavy' ? 0.012 : 0.006);
        } else if (a.Type === 'repair') {
          this.floatText(ENEMY.x, ENEMY.groundY - 220, `REPAIRED +${Math.round(a.healed)}`, '#86efac');
        } else if (a.Type === 'scrap') {
          this.floatText(W / 2, BOARD_Y - 26, `SCRAP: ${a.Value} JUNK TILES`, '#d1d5db', 26);
          const { junk, shuffle } = this.board.addJunk(a.Value);
          for (const j of junk) {
            const c = this.sprites.get(j.id);
            if (!c) continue;
            this.styleGem(c, { color: JUNK, special: null });
            this.tweens.add({ targets: c, scale: { from: 1.5, to: 1 }, duration: 250 });
          }
          if (shuffle) await this.syncBoard();
        }
      }
    }
    this.drawBars();
    this.refreshIntent();
    if (this.battle.towerDead) return this.defeat();
  }

  async enemyDefeated() {
    this.floatText(ENEMY.x, ENEMY.groundY - 240, 'DESTROYED', '#fde047', 36);
    await tweenP(this, { targets: this.enemyBox, alpha: 0, scale: 0.6, duration: 450 });
    const next = this.battle.spawnNext();
    if (next) {
      this.drawEnemy();
      this.enemyBox.x = W + 200;
      await tweenP(this, { targets: this.enemyBox, x: ENEMY.x, duration: 500, ease: 'Cubic.easeOut' });
      this.drawBars();
      return;
    }
    this.drawBars();
    this.endOverlay(true);
  }

  defeat() {
    this.endOverlay(false);
  }

  endOverlay(won) {
    this.over = true;
    this.select(null);
    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.7).setDepth(50).setInteractive();
    void shade;
    const last = this.stageIndex >= data.Stages.length - 1;
    const title = won ? (last ? 'ALL STAGES CLEAR' : 'STAGE CLEAR') : 'TOWER DESTROYED';
    text(this, W / 2, H / 2 - 160, title, 50, won ? '#86efac' : '#f87171').setDepth(51);
    text(this, W / 2, H / 2 - 90, `${this.moves} moves`, 26, '#d1d5db').setDepth(51);
    if (won && last) text(this, W / 2, H / 2 - 40, 'End of the prototype. Thanks for testing!', 22, '#9ca3af').setDepth(51);
    const nextStage = won ? (last ? 0 : this.stageIndex + 1) : this.stageIndex;
    const b = button(this, W / 2, H / 2 + 60, 420, 96, won ? (last ? 'PLAY AGAIN' : 'NEXT STAGE') : 'RETRY', () =>
      this.scene.start('Loadout', { stage: nextStage }), won ? 0x16a34a : 0xdc2626);
    b.setDepth(51).setData('tag', 'end');
  }

  // ---------- small effects ----------

  floatText(x, y, str, color = '#fff', size = 28) {
    const t = text(this, x, y, str, size, color).setDepth(40).setStroke('#000000', 5);
    this.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  burst(x, y, color, tint) {
    const mod = color && data.Modules.find((m) => m.Color === color);
    const col = tint ?? (mod ? hex(mod.Hex) : 0x9ca3af);
    for (let i = 0; i < 6; i++) {
      const d = this.add.image(x, y, 'dot').setTint(col).setScale(0.7).setDepth(30);
      const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 30;
      this.tweens.add({ targets: d, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, scale: 0.2, duration: 300, onComplete: () => d.destroy() });
    }
  }

  // State for play-tests.
  debugState() {
    const b = this.battle;
    return {
      busy: this.busy, over: this.over, moves: this.moves,
      tower: { ...b.tower }, enemy: b.enemy && { id: b.enemy.id, hp: b.enemy.hp, countdown: b.enemy.countdown, intent: b.enemy.intent.Type, traits: b.enemy.traits },
      sprites: this.sprites.size,
    };
  }
}
