import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board, makeRng, JUNK } from '../src/core/board.js';

const COLORS = ['red', 'blue', 'yellow', 'green', 'purple'];

// Builds a board from rows of letters (r b y g p, J = junk, H/V/B/N = specials as red).
function boardFrom(rows, seed = 1) {
  const b = new Board({ rows: rows.length, cols: rows[0].length, colors: COLORS, rng: makeRng(seed) });
  const map = { r: 'red', b: 'blue', y: 'yellow', g: 'green', p: 'purple', J: JUNK };
  const spec = { H: 'lineH', V: 'lineV', B: 'bomb', N: 'nova' };
  b.grid = rows.map((row) =>
    [...row].map((ch) => (spec[ch] ? b.newGem('red', spec[ch]) : b.newGem(map[ch]))),
  );
  return b;
}

function assertFull(b) {
  for (const row of b.grid) for (const g of row) assert.ok(g, 'no holes after resolve');
}

test('new boards have no matches and at least one move', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const b = new Board({ rows: 7, cols: 7, colors: COLORS, rng: makeRng(seed) });
    assert.equal(b.findGroups().length, 0, `seed ${seed}`);
    assert.ok(b.hasMove(), `seed ${seed}`);
  }
});

test('a swap that makes no match is refused and changes nothing', () => {
  const b = boardFrom(['rbyg', 'gyrb', 'bgyr', 'ybgp']);
  const before = JSON.stringify(b.grid);
  const res = b.swap(0, 0, 0, 1);
  assert.equal(res.valid, false);
  assert.equal(JSON.stringify(b.grid), before);
});

test('match 3 clears, drops and refills', () => {
  const b = boardFrom(['ybgp', 'rrgr', 'gyby', 'bpyp']);
  const res = b.swap(1, 2, 1, 3); // r r r g
  assert.equal(res.valid, true);
  const first = res.steps[0];
  assert.equal(first.groups[0].color, 'red');
  assert.equal(first.groups[0].size, 3);
  assert.equal(first.cleared.length, 3);
  assert.equal(first.spawns.filter((s) => s.r === 0).length, 3); // three columns refilled at the top
  assertFull(b);
});

test('match 4 makes a line gem at the swapped cell', () => {
  const b = boardFrom(['ybgpy', 'rrrgr', 'gybyp', 'bpypg']);
  const res = b.swap(1, 3, 1, 4);
  const c = res.steps[0].created[0];
  assert.deepEqual([c.r, c.c, c.special], [1, 3, 'lineH']);
  assert.equal(res.steps[0].cleared.length, 3);
});

test('L shape makes a bomb, 5 in a row makes a nova', () => {
  const ready = boardFrom(['rbyg', 'rgyb', 'rrrp', 'ygbp']);
  const groups = ready.findGroups();
  assert.equal(groups.length, 1);
  assert.equal(groups[0].shape, 'cross');
  assert.equal(groups[0].special, 'bomb');
  assert.deepEqual(groups[0].centre, [2, 0]);

  const five = boardFrom(['rrrrr', 'bgybg', 'ygbpy']);
  const g5 = five.findGroups();
  assert.equal(g5[0].special, 'nova');
  assert.equal(g5[0].shape, 'line5');
});

test('a line gem caught in a match clears its whole row', () => {
  // H is a red line gem. Swapping (1,2) g down makes row 1 r H r r: four reds.
  const b = boardFrom(['ybgpyb', 'rHgrpg', 'pyrbgy', 'bpypby']);
  const res = b.swap(1, 2, 2, 2);
  assert.equal(res.valid, true);
  const step = res.steps[0];
  assert.deepEqual(step.created.map((c) => [c.r, c.c, c.special]), [[1, 2, 'lineH']]);
  assert.equal(step.cleared.filter((c) => c.r === 1).length, 5, 'rest of row 1 cleared');
  assertFull(b);
});

test('nova swapped with a gem clears every gem of that color', () => {
  const b = boardFrom(['Nbyg', 'gyrb', 'bgyr', 'ybgp']);
  const res = b.swap(0, 0, 0, 1); // nova with blue
  assert.equal(res.valid, true);
  const first = res.steps[0];
  const blues = first.cleared.filter((c) => c.color === 'blue').length;
  assert.equal(blues, 4);
  assert.ok(first.cleared.some((c) => c.special === 'novaSpent'));
  assertFull(b);
});

test('junk next to a match is scraped away; junk alone never matches', () => {
  const b = boardFrom(['JJJy', 'rrgr', 'gyby', 'bpyp']);
  assert.equal(b.findGroups().length, 0, 'three junk in a row is not a match');
  const res = b.swap(1, 2, 1, 3);
  const junk = res.steps[0].cleared.filter((c) => c.color === JUNK);
  assert.equal(junk.length, 3);
});

test('addJunk turns plain gems into junk and keeps the board playable', () => {
  const b = new Board({ rows: 7, cols: 7, colors: COLORS, rng: makeRng(5) });
  const { junk } = b.addJunk(6);
  assert.equal(junk.length, 6);
  assert.ok(b.hasMove());
});

test('long random play never leaves holes or a stuck board', () => {
  const rng = makeRng(42);
  const b = new Board({ rows: 7, cols: 7, colors: COLORS, rng });
  let moves = 0;
  for (let i = 0; i < 50000 && moves < 400; i++) {
    const r = Math.floor(rng() * 7), c = Math.floor(rng() * 7);
    const [r2, c2] = rng() < 0.5 ? [r, c + 1] : [r + 1, c];
    if (!b.canSwap(r, c, r2, c2)) continue;
    const res = b.swap(r, c, r2, c2);
    if (!res.valid) continue;
    moves++;
    assertFull(b);
    assert.equal(b.findGroups().length, 0);
    assert.ok(b.hasMove());
    if (moves % 25 === 0) b.addJunk(3);
  }
  assert.ok(moves >= 400, `made ${moves} moves`);
});
