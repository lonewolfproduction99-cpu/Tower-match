// Combat rules. Plain JS, no Phaser. Numbers come from data/game.json.

export function moduleByColor(data, loadout) {
  const out = {};
  for (const id of loadout) {
    const m = data.Modules.find((x) => x.id === id);
    if (m) out[m.Color] = m;
  }
  return out;
}

// Product of the trait multipliers for one damage type.
export function typeMult(data, traits, type) {
  let m = 1;
  for (const t of traits) m *= data.Traits[t]?.[type] ?? 1;
  return m;
}

export function weakResist(data, traits) {
  const weak = [], resist = [];
  for (const type of Object.keys(data.DamageTypes)) {
    const m = typeMult(data, traits, type);
    if (m > 1.001) weak.push(type);
    else if (m < 0.999) resist.push(type);
  }
  return { weak, resist };
}

// Turns one resolve step into module effects, in fire order.
// Effect: {color, module, kind, type, amount, size, cascade, emp?}
export function effectsForStep(data, step, modules) {
  const B = data.Balance;
  const cascadeMult = 1 + B.CascadeStep * step.cascade;
  const out = [];
  for (const g of step.groups) {
    const mod = modules[g.color];
    if (!mod) continue;
    let mult = 1;
    if (g.maxRun >= 5) mult = B.Match5Mult;
    else if (g.shape === 'cross') mult = B.CrossMult;
    else if (g.maxRun === 4) mult = B.Match4Mult;
    out.push({
      color: g.color, module: mod.id, kind: mod.Kind, type: mod.Type || null,
      amount: mod.Power * g.size * mult * cascadeMult, size: g.size, cascade: step.cascade,
    });
  }
  // Gems caught in blasts fire their modules too, without a group bonus.
  const blasted = {};
  for (const c of step.cleared) if (c.byBlast && modules[c.color]) blasted[c.color] = (blasted[c.color] || 0) + 1;
  for (const [color, n] of Object.entries(blasted)) {
    const mod = modules[color];
    out.push({
      color, module: mod.id, kind: mod.Kind, type: mod.Type || null,
      amount: mod.Power * n * B.BlastGemMult * cascadeMult, size: n, cascade: step.cascade, blast: true,
    });
  }
  return out;
}

export class Battle {
  constructor(data, { loadout, enemies, towerHp }) {
    this.data = data;
    this.B = data.Balance;
    this.modules = moduleByColor(data, loadout);
    this.tower = { maxHp: towerHp ?? this.B.TowerMaxHp, hp: towerHp ?? this.B.TowerMaxHp, shield: 0 };
    this.queue = enemies.slice();
    this.enemy = null;
    this.spawnNext();
  }

  get shieldCap() {
    return Math.round(this.tower.maxHp * this.B.ShieldCapOfMaxHp);
  }

  spawnNext() {
    const id = this.queue.shift();
    if (!id) return (this.enemy = null);
    const def = this.data.Enemies[id];
    this.enemy = {
      id, def, name: def.Name, maxHp: def.Hp, hp: def.Hp, traits: def.Traits.slice(),
      intentIndex: 0, intent: def.Intents[0], countdown: def.Intents[0].Wind,
      burns: [], stunned: false, phase: 1,
    };
    return this.enemy;
  }

  // Applies one effect. Returns a result for the scene to show.
  apply(e) {
    const t = this.tower, en = this.enemy;
    const res = { ...e, value: 0 };
    if (e.kind === 'heal') {
      const before = t.hp;
      t.hp = Math.min(t.maxHp, t.hp + e.amount);
      res.value = t.hp - before;
    } else if (e.kind === 'shield') {
      const before = t.shield;
      t.shield = Math.min(this.shieldCap, t.shield + e.amount);
      res.value = t.shield - before;
    } else if (e.kind === 'damage' && en) {
      const mult = typeMult(this.data, en.traits, e.type);
      res.mult = mult;
      let dmg = e.amount * mult;
      if (e.type === 'thermal') {
        const perTurn = dmg * this.B.ThermalBurnPerTurn;
        en.burns.push({ dmg: perTurn, turns: this.B.ThermalBurnTurns });
        dmg *= this.B.ThermalNow;
      }
      res.value = this.hurtEnemy(dmg);
    } else if (e.kind === 'emp' && en) {
      if (!e.blast && e.size >= 5) {
        en.stunned = true;
        res.stun = true;
      } else {
        const add = e.blast ? 1 : e.size >= 4 ? 2 : 1;
        const cap = en.intent.Wind + this.B.EmpCountdownCapExtra;
        const before = en.countdown;
        en.countdown = Math.min(cap, en.countdown + add);
        res.value = en.countdown - before;
      }
    }
    return res;
  }

  hurtEnemy(dmg) {
    const en = this.enemy;
    const before = en.hp;
    en.hp = Math.max(0, en.hp - dmg);
    // Boss phase change: new traits, so the loadout that won phase 1 is not enough.
    if (en.def.PhaseAt && en.phase === 1 && en.hp > 0 && en.hp <= en.maxHp * en.def.PhaseAt) {
      en.phase = 2;
      en.traits = en.def.Phase2Traits.slice();
      en.phaseChanged = true;
    }
    return before - en.hp;
  }

  get enemyDead() {
    return !!this.enemy && this.enemy.hp <= 0;
  }

  get towerDead() {
    return this.tower.hp <= 0;
  }

  // Called once the board is still after a player move.
  // Returns {burn, action} where action is null or the intent carried out.
  enemyTurn() {
    const en = this.enemy;
    const out = { burn: 0, action: null };
    if (!en || en.hp <= 0) return out;
    for (const b of en.burns) {
      out.burn += this.hurtEnemy(b.dmg);
      b.turns--;
    }
    en.burns = en.burns.filter((b) => b.turns > 0);
    if (en.hp <= 0) return out;

    en.countdown--;
    if (en.countdown > 0) return out;
    if (en.stunned) {
      en.stunned = false;
      out.action = { Type: 'stunned' };
    } else {
      out.action = { ...en.intent };
      const it = en.intent;
      if (it.Type === 'strike' || it.Type === 'heavy') {
        const absorbed = Math.min(this.tower.shield, it.Value);
        this.tower.shield -= absorbed;
        this.tower.hp = Math.max(0, this.tower.hp - (it.Value - absorbed));
        out.action.absorbed = absorbed;
        out.action.hpLoss = it.Value - absorbed;
      } else if (it.Type === 'repair') {
        const before = en.hp;
        en.hp = Math.min(en.maxHp, en.hp + it.Value);
        out.action.healed = en.hp - before;
      }
      // 'scrap' is carried out by the scene on the board (Board.addJunk).
    }
    en.intentIndex = (en.intentIndex + 1) % en.def.Intents.length;
    en.intent = en.def.Intents[en.intentIndex];
    en.countdown = en.intent.Wind;
    return out;
  }
}
