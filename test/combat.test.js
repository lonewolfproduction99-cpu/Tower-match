import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Battle, effectsForStep, moduleByColor, typeMult, weakResist } from '../src/core/combat.js';

const data = JSON.parse(readFileSync(new URL('../data/game.json', import.meta.url)));

test('trait multipliers multiply and show as weak/resist', () => {
  assert.equal(typeMult(data, ['plated'], 'thermal'), 1.5);
  assert.equal(typeMult(data, ['organic', 'plated'], 'kinetic'), 0.75);
  assert.deepEqual(weakResist(data, ['plated']), { weak: ['thermal'], resist: ['kinetic'] });
});

test('match size and cascade raise power', () => {
  const mods = moduleByColor(data, data.DefaultLoadout);
  const e3 = effectsForStep(data, { cascade: 0, cleared: [], groups: [{ color: 'green', size: 3, maxRun: 3, shape: 'line3' }] }, mods)[0];
  const e4 = effectsForStep(data, { cascade: 0, cleared: [], groups: [{ color: 'green', size: 4, maxRun: 4, shape: 'line4' }] }, mods)[0];
  const c2 = effectsForStep(data, { cascade: 2, cleared: [], groups: [{ color: 'green', size: 3, maxRun: 3, shape: 'line3' }] }, mods)[0];
  assert.equal(e3.amount, 18);
  assert.equal(e4.amount, 36);
  assert.equal(c2.amount, 27);
});

test('unequipped colors do nothing; blasted gems still fire', () => {
  const mods = moduleByColor(data, ['repair', 'shield', 'laser']);
  const fx = effectsForStep(data, {
    cascade: 0,
    groups: [{ color: 'green', size: 3, maxRun: 3, shape: 'line3' }],
    cleared: [{ color: 'yellow', byBlast: true }, { color: 'yellow', byBlast: true }],
  }, mods);
  assert.equal(fx.length, 1);
  assert.equal(fx[0].module, 'laser');
  assert.equal(fx[0].amount, 12);
});

test('shield absorbs a strike before HP; shield is capped', () => {
  const b = new Battle(data, { loadout: data.DefaultLoadout, enemies: ['swarmling'] });
  b.apply({ kind: 'shield', amount: 999 });
  assert.equal(b.tower.shield, 60);
  b.tower.shield = 5;
  b.enemyTurn();
  const r = b.enemyTurn(); // swarmling's first intent is a strike after 2 turns
  const hit = data.Enemies.swarmling.Intents[0].Value;
  assert.equal(r.action.Type, 'strike');
  assert.equal(r.action.absorbed, 5);
  assert.equal(b.tower.hp, data.Balance.TowerMaxHp - (hit - 5));
});

test('thermal burns over the next turns; EMP delays and stuns', () => {
  const b = new Battle(data, { loadout: data.DefaultLoadout, enemies: ['walker'] });
  const r = b.apply({ kind: 'damage', type: 'thermal', amount: 20 });
  assert.equal(r.value, 20 * 1.5 * 0.6);
  const t = b.enemyTurn();
  assert.equal(t.burn, 20 * 1.5 * 0.2);

  const cd = b.enemy.countdown;
  b.apply({ kind: 'emp', size: 4 });
  assert.equal(b.enemy.countdown, Math.min(cd + 2, b.enemy.intent.Wind + 2));
  b.apply({ kind: 'emp', size: 5 });
  assert.equal(b.enemy.stunned, true);
  const hp = b.tower.hp;
  while (b.enemy.stunned) b.enemyTurn();
  assert.equal(b.tower.hp, hp, 'stunned enemy skipped its action');
});

test('boss changes traits at half HP', () => {
  const b = new Battle(data, { loadout: data.DefaultLoadout, enemies: ['colossus'] });
  // Energy does x1.5 to plated+shielded: deal 60% of max HP.
  b.apply({ kind: 'damage', type: 'energy', amount: (b.enemy.maxHp * 0.6) / 1.5 });
  assert.deepEqual(b.enemy.traits, ['organic']);
  assert.equal(b.enemy.phase, 2);
});
