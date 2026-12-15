// Balance sim: plays each stage many times with a simple player and reports outcomes.
// Player "random" picks any valid move; "greedy" picks the move that clears the most gems now.
// Usage: node tools/sim.mjs [runs] [random|greedy]
import { readFileSync } from 'node:fs';
import { Board, makeRng } from '../src/core/board.js';
import { Battle, effectsForStep } from '../src/core/combat.js';

const data = JSON.parse(readFileSync(new URL('../data/game.json', import.meta.url)));
const RUNS = +(process.argv[2] || 200);
const MODE = process.argv[3] || 'greedy';

function moves(b) {
  const out = [];
  for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const r2 = r + dr, c2 = c + dc;
    if (!b.canSwap(r, c, r2, c2)) continue;
    if (b.at(r, c).special === 'nova' || b.at(r2, c2).special === 'nova') { out.push([r, c, r2, c2, 9]); continue; }
    b.rawSwap(r, c, r2, c2);
    const g = b.findGroups();
    b.rawSwap(r, c, r2, c2);
    if (g.length) out.push([r, c, r2, c2, g.reduce((s, x) => s + x.size, 0)]);
  }
  return out;
}

function playStage(stage, loadout, seed) {
  const rng = makeRng(seed);
  const colors = loadout.map((id) => data.Modules.find((m) => m.id === id).Color);
  const board = new Board({ rows: 7, cols: 7, colors, rng });
  const battle = new Battle(data, { loadout, enemies: stage.Enemies });
  let n = 0;
  while (n < 400) {
    const ms = moves(board);
    let m;
    if (MODE === 'random') m = ms[Math.floor(rng() * ms.length)];
    else { const best = Math.max(...ms.map((x) => x[4])); const top = ms.filter((x) => x[4] === best); m = top[Math.floor(rng() * top.length)]; }
    const res = board.swap(m[0], m[1], m[2], m[3]);
    n++;
    for (const step of res.steps) for (const e of effectsForStep(data, step, battle.modules)) if (battle.enemy) battle.apply(e);
    if (battle.enemyDead) { if (!battle.spawnNext()) return { won: true, n, hp: battle.tower.hp }; continue; }
    const t = battle.enemyTurn();
    if (battle.enemyDead) { if (!battle.spawnNext()) return { won: true, n, hp: battle.tower.hp }; continue; }
    if (t.action?.Type === 'scrap') board.addJunk(t.action.Value);
    if (battle.towerDead) return { won: false, n, hp: 0 };
  }
  return { won: false, n, hp: battle.tower.hp };
}

// Each stage with the default loadout and with a loadout that answers its weaknesses.
const loadouts = {
  default: data.DefaultLoadout,
  noShield: ['repair', 'laser', 'cannon', 'plasma', 'emp'],
};
for (const [i, st] of data.Stages.entries()) {
  for (const [name, lo] of Object.entries(loadouts)) {
    let wins = 0, moves = 0, hp = 0;
    for (let s = 1; s <= RUNS; s++) {
      const r = playStage(st, lo, s * 7919 + i);
      if (r.won) { wins++; hp += r.hp; }
      moves += r.n;
    }
    console.log(`${MODE} stage ${i + 1} ${st.Name.padEnd(18)} ${name.padEnd(8)} win ${(100 * wins / RUNS).toFixed(0).padStart(3)}%  moves ${(moves / RUNS).toFixed(1).padStart(5)}  hp left ${wins ? (hp / wins).toFixed(0) : '-'}`);
  }
}
