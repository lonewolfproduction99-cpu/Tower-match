// Match-3 board logic. Plain JS, no Phaser: the scene animates the steps this returns.
// A cell holds a gem {id, color, special} or null while resolving.
// special: null | 'lineH' | 'lineV' | 'bomb' | 'nova'. Junk tiles have color 'junk'.

export const JUNK = 'junk';

// mulberry32: small seeded RNG so tests and daily challenges are repeatable.
export function makeRng(seed = Date.now()) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const key = (r, c) => r * 100 + c;

export class Board {
  constructor({ rows = 7, cols = 7, colors, rng = Math.random }) {
    if (!colors || colors.length < 3) throw new Error('Board needs at least 3 colors');
    this.rows = rows;
    this.cols = cols;
    this.colors = colors.slice();
    this.rng = rng;
    this.nextId = 1;
    this.grid = [];
    this.fill();
  }

  newGem(color, special = null) {
    return { id: this.nextId++, color, special };
  }

  randomColor() {
    return this.colors[Math.floor(this.rng() * this.colors.length)];
  }

  inside(r, c) {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  at(r, c) {
    return this.inside(r, c) ? this.grid[r][c] : null;
  }

  static matchable(g) {
    return !!g && g.color !== JUNK;
  }

  // Fresh board with no ready-made matches and at least one move.
  fill() {
    for (let tries = 0; tries < 100; tries++) {
      this.grid = [];
      for (let r = 0; r < this.rows; r++) {
        const row = [];
        this.grid.push(row);
        for (let c = 0; c < this.cols; c++) {
          let color;
          do {
            color = this.randomColor();
          } while (
            (c >= 2 && row[c - 1].color === color && row[c - 2].color === color) ||
            (r >= 2 && this.grid[r - 1][c].color === color && this.grid[r - 2][c].color === color)
          );
          row.push(this.newGem(color));
        }
      }
      if (this.hasMove()) return;
    }
    throw new Error('Could not build a playable board');
  }

  // All gems as {id, color, special, r, c}: for the scene to draw.
  cells() {
    const out = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const g = this.grid[r][c];
        if (g) out.push({ ...g, r, c });
      }
    return out;
  }

  // Runs of 3+ merged into groups (same color, sharing a cell). An L or T is one group.
  findGroups() {
    const runs = [];
    const scan = (horizontal) => {
      const outer = horizontal ? this.rows : this.cols;
      const inner = horizontal ? this.cols : this.rows;
      for (let o = 0; o < outer; o++) {
        let start = 0;
        for (let i = 1; i <= inner; i++) {
          const g = (ii) => (horizontal ? this.grid[o][ii] : this.grid[ii][o]);
          const prev = g(i - 1);
          const cur = i < inner ? g(i) : null;
          const same = cur && Board.matchable(cur) && Board.matchable(prev) && cur.color === prev.color;
          if (!same) {
            const len = i - start;
            if (len >= 3 && Board.matchable(prev)) {
              const cells = [];
              for (let k = start; k < i; k++) cells.push(horizontal ? [o, k] : [k, o]);
              runs.push({ color: prev.color, cells, dir: horizontal ? 'h' : 'v' });
            }
            start = i;
          }
        }
      }
    };
    scan(true);
    scan(false);

    // Union runs of the same color that share a cell.
    const parent = runs.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map();
    runs.forEach((run, i) => {
      for (const [r, c] of run.cells) {
        const k = key(r, c);
        if (owner.has(k)) parent[find(i)] = find(owner.get(k));
        else owner.set(k, i);
      }
    });
    const byRoot = new Map();
    runs.forEach((run, i) => {
      const root = find(i);
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root).push(run);
    });

    const groups = [];
    for (const rs of byRoot.values()) {
      const seen = new Map();
      for (const run of rs) for (const [r, c] of run.cells) seen.set(key(r, c), [r, c]);
      const cells = [...seen.values()];
      const maxRun = Math.max(...rs.map((x) => x.cells.length));
      const cross = rs.some((x) => x.dir === 'h') && rs.some((x) => x.dir === 'v');
      let special = null;
      if (maxRun >= 5) special = 'nova';
      else if (cross) special = 'bomb';
      else if (maxRun === 4) special = rs[0].dir === 'h' ? 'lineH' : 'lineV';
      // A cross's natural centre is the cell its runs share.
      let centre = cells[Math.floor(cells.length / 2)];
      if (cross) {
        const count = new Map();
        for (const run of rs) for (const [r, c] of run.cells) count.set(key(r, c), (count.get(key(r, c)) || 0) + 1);
        for (const [k, n] of count) if (n > 1) centre = seen.get(k);
      }
      groups.push({
        color: rs[0].color,
        cells,
        size: cells.length,
        maxRun,
        shape: cross ? 'cross' : `line${Math.min(maxRun, 5)}`,
        special,
        centre,
      });
    }
    return groups;
  }

  isAdjacent(r1, c1, r2, c2) {
    return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
  }

  canSwap(r1, c1, r2, c2) {
    if (!this.inside(r1, c1) || !this.inside(r2, c2) || !this.isAdjacent(r1, c1, r2, c2)) return false;
    return Board.matchable(this.grid[r1][c1]) && Board.matchable(this.grid[r2][c2]);
  }

  hasMove() {
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr, c2 = c + dc;
          if (!this.canSwap(r, c, r2, c2)) continue;
          if (this.grid[r][c].special === 'nova' || this.grid[r2][c2].special === 'nova') return true;
          this.rawSwap(r, c, r2, c2);
          const ok = this.findGroups().length > 0;
          this.rawSwap(r, c, r2, c2);
          if (ok) return true;
        }
    return false;
  }

  rawSwap(r1, c1, r2, c2) {
    const t = this.grid[r1][c1];
    this.grid[r1][c1] = this.grid[r2][c2];
    this.grid[r2][c2] = t;
  }

  // Player move. Returns {valid, steps, shuffle}. Invalid swaps leave the board unchanged.
  swap(r1, c1, r2, c2) {
    if (!this.canSwap(r1, c1, r2, c2)) return { valid: false, steps: [] };
    const a = this.grid[r1][c1];
    const b = this.grid[r2][c2];

    if (a.special === 'nova' || b.special === 'nova') {
      this.rawSwap(r1, c1, r2, c2);
      // Nova + nova clears the board; nova + gem clears that gem's color.
      const extra = [];
      if (a.special === 'nova' && b.special === 'nova') {
        for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) extra.push([r, c]);
      } else {
        const nova = a.special === 'nova' ? a : b;
        const other = nova === a ? b : a;
        for (let r = 0; r < this.rows; r++)
          for (let c = 0; c < this.cols; c++) {
            const g = this.grid[r][c];
            if (g === nova || (Board.matchable(g) && g.color === other.color)) extra.push([r, c]);
          }
        nova.special = 'novaSpent'; // so it does not trigger again when cleared
      }
      return this.resolve([], extra, null);
    }

    this.rawSwap(r1, c1, r2, c2);
    const groups = this.findGroups();
    if (!groups.length) {
      this.rawSwap(r1, c1, r2, c2);
      return { valid: false, steps: [] };
    }
    return this.resolve(groups, [], [[r1, c1], [r2, c2]]);
  }

  // Clear, blast, drop and refill until the board is still.
  resolve(groups, extraCells, swapCells) {
    const steps = [];
    let cascade = 0;
    while (groups.length || extraCells.length) {
      steps.push(this.resolveStep(groups, extraCells, cascade === 0 ? swapCells : null, cascade));
      cascade++;
      groups = this.findGroups();
      extraCells = [];
    }
    let shuffle = null;
    if (!this.hasMove()) shuffle = this.shuffle();
    return { valid: true, steps, shuffle };
  }

  resolveStep(groups, extraCells, swapCells, cascade) {
    const step = { cascade, groups: [], cleared: [], created: [], moves: [], spawns: [] };
    const clear = new Map(); // key -> {r, c, byBlast}
    const keep = new Set(); // cells that become a new special gem
    const isSwapCell = (r, c) => swapCells && swapCells.some(([sr, sc]) => sr === r && sc === c);

    for (const g of groups) {
      step.groups.push({ color: g.color, size: g.size, shape: g.shape, maxRun: g.maxRun });
      for (const [r, c] of g.cells) clear.set(key(r, c), { r, c, byBlast: false });
      if (!g.special) continue;
      // Put the new special where the player swapped, else at the group's centre.
      let spot = g.cells.find(([r, c]) => isSwapCell(r, c)) || g.centre;
      const free = ([r, c]) => !this.grid[r][c].special && !keep.has(key(r, c));
      if (!free(spot)) spot = g.cells.find(free);
      if (!spot) continue;
      keep.add(key(spot[0], spot[1]));
      step.created.push({ r: spot[0], c: spot[1], color: g.color, special: g.special });
    }
    for (const [r, c] of extraCells) if (!clear.has(key(r, c))) clear.set(key(r, c), { r, c, byBlast: true });

    // Specials caught in the clear go off, and can chain into each other.
    const queue = [...clear.values()];
    const blast = (r, c) => {
      if (!this.inside(r, c) || keep.has(key(r, c)) || clear.has(key(r, c))) return;
      const e = { r, c, byBlast: true };
      clear.set(key(r, c), e);
      queue.push(e);
    };
    while (queue.length) {
      const { r, c } = queue.shift();
      if (keep.has(key(r, c))) continue;
      const g = this.grid[r][c];
      if (!g) continue;
      if (g.special === 'lineH') for (let cc = 0; cc < this.cols; cc++) blast(r, cc);
      else if (g.special === 'lineV') for (let rr = 0; rr < this.rows; rr++) blast(rr, c);
      else if (g.special === 'bomb') for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) blast(r + dr, c + dc);
      else if (g.special === 'nova') {
        const color = this.mostCommonColor();
        for (let rr = 0; rr < this.rows; rr++)
          for (let cc = 0; cc < this.cols; cc++) {
            const o = this.grid[rr][cc];
            if (Board.matchable(o) && o.color === color) blast(rr, cc);
          }
      }
    }

    // A match next to junk scrapes it away.
    for (const e of [...clear.values()]) {
      if (e.byBlast) continue;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = this.at(e.r + dr, e.c + dc);
        if (o && o.color === JUNK && !clear.has(key(e.r + dr, e.c + dc)))
          clear.set(key(e.r + dr, e.c + dc), { r: e.r + dr, c: e.c + dc, byBlast: true });
      }
    }

    for (const { r, c, byBlast } of clear.values()) {
      if (keep.has(key(r, c))) continue;
      const g = this.grid[r][c];
      if (!g) continue;
      step.cleared.push({ id: g.id, r, c, color: g.color, special: g.special, byBlast });
      this.grid[r][c] = null;
    }
    for (const cr of step.created) {
      const g = this.grid[cr.r][cr.c];
      g.special = cr.special;
      cr.id = g.id;
    }

    // Gravity, then refill from above. Moves and spawns carry the gem id for animation.
    for (let c = 0; c < this.cols; c++) {
      let write = this.rows - 1;
      for (let r = this.rows - 1; r >= 0; r--) {
        const g = this.grid[r][c];
        if (!g) continue;
        if (write !== r) {
          this.grid[write][c] = g;
          this.grid[r][c] = null;
          step.moves.push({ id: g.id, fromR: r, r: write, c });
        }
        write--;
      }
      const missing = write + 1;
      for (let r = write; r >= 0; r--) {
        const g = this.newGem(this.randomColor());
        this.grid[r][c] = g;
        step.spawns.push({ id: g.id, color: g.color, special: null, r, c, fromR: r - missing });
      }
    }
    return step;
  }

  mostCommonColor() {
    const n = new Map();
    for (const row of this.grid) for (const g of row) if (Board.matchable(g)) n.set(g.color, (n.get(g.color) || 0) + 1);
    let best = this.colors[0], bestN = -1;
    for (const [c, k] of n) if (k > bestN) (best = c), (bestN = k);
    return best;
  }

  // Rearranges the gems in place (junk stays put) until there's a move and no match.
  shuffle() {
    const spots = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) if (Board.matchable(this.grid[r][c])) spots.push([r, c]);
    const gems = spots.map(([r, c]) => this.grid[r][c]);
    for (let tries = 0; tries < 300; tries++) {
      for (let i = gems.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [gems[i], gems[j]] = [gems[j], gems[i]];
      }
      spots.forEach(([r, c], i) => (this.grid[r][c] = gems[i]));
      if (!this.findGroups().length && this.hasMove()) return this.cells();
      // These colors may not allow a move at all: recolor them now and then.
      if (tries % 100 === 99) for (const g of gems) g.color = this.randomColor();
    }
    // Board is too clogged (mostly junk): start over with a fresh board.
    this.fill();
    return this.cells();
  }

  // Enemy "scrap" intent: turns up to n plain gems into junk. Returns the changed cells.
  addJunk(n) {
    const plain = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const g = this.grid[r][c];
        if (Board.matchable(g) && !g.special) plain.push([r, c]);
      }
    const out = [];
    for (let k = 0; k < n && plain.length; k++) {
      const i = Math.floor(this.rng() * plain.length);
      const [r, c] = plain.splice(i, 1)[0];
      const g = this.grid[r][c];
      g.color = JUNK;
      out.push({ id: g.id, r, c });
    }
    let shuffle = null;
    if (!this.hasMove()) shuffle = this.shuffle();
    return { junk: out, shuffle };
  }
}
