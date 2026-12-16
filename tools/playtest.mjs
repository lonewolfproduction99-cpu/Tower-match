// Play-test: drives the built game with real mouse swipes in headless Chromium.
// Usage: npm run build && node tools/playtest.mjs [outDir] [moves]
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const root = resolve('dist');
const out = resolve(process.argv[2] || 'playtest-out');
const MAX_MOVES = +(process.argv[3] || 40);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

const server = createServer(async (req, res) => {
  try {
    const p = join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
    res.end(await readFile(p));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;

await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: +(process.env.VW || 390), height: +(process.env.VH || 844) }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(url);
await page.waitForFunction(() => window.GS?.game?.scene?.isActive('Loadout'));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/1_loadout.png` });

// Game coords -> page coords.
const box = await page.locator('canvas').boundingBox();
const k = box.width / 720;
const at = (x, y) => [box.x + x * k, box.y + y * k];
const tap = async (x, y) => { await page.mouse.click(...at(x, y)); await page.waitForTimeout(120); };

// Swap EMP in for Plasma to prove the loadout toggles, then swap back, then deploy.
const cardPos = (i) => [190 + (i % 2) * 340, 690 + Math.floor(i / 2) * 138];
await tap(...cardPos(4)); // plasma off
await tap(...cardPos(5)); // emp on
await tap(...cardPos(5)); // emp off
await tap(...cardPos(4)); // plasma on
const GH = await page.evaluate(() => window.GS.layout.H);
await tap(360, GH - 120);
await page.waitForFunction(() => window.GS?.game?.scene?.isActive('Battle'));
if (process.env.STAGE) {
  // Jump straight to a later stage (state setup only; play still uses real input).
  await page.evaluate((s) => window.GS.game.scene.getScene('Battle').scene.restart({ stage: s, loadout: ['repair', 'shield', 'laser', 'cannon', 'plasma'] }), +process.env.STAGE);
  await page.waitForTimeout(300);
  await page.waitForFunction(() => window.GS.battle?.scene?.isActive());
}
if (process.env.BOSS_HALF) {
  // Put the boss just above its phase-2 line so the phase change shows up in a few moves.
  await page.evaluate(() => { const e = window.GS.battle.battle.enemy; e.hp = e.maxHp * 0.52; window.GS.battle.drawBars(); });
}
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/2_battle_start.png` });

// Find a valid swap from the live board (reading state only) and do it with a real swipe.
const CELL = 94, BX = Math.round((720 - CELL * 7) / 2), BY = GH - CELL * 7 - 16;
let moves = 0, shots = 0, last;
for (let i = 0; i < MAX_MOVES; i++) {
  await page.waitForFunction(() => !window.GS.battle.busy, null, { timeout: 15000 });
  last = await page.evaluate(() => window.GS.battle.debugState());
  if (last.over) break;
  const mv = await page.evaluate(() => {
    const b = window.GS.battle.board;
    const opts = [];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (!b.canSwap(r, c, r + dr, c + dc)) continue;
      if (b.at(r, c).special === 'nova' || b.at(r + dr, c + dc).special === 'nova') { opts.push([r, c, r + dr, c + dc]); continue; }
      b.rawSwap(r, c, r + dr, c + dc);
      if (b.findGroups().length) opts.push([r, c, r + dr, c + dc]);
      b.rawSwap(r, c, r + dr, c + dc);
    }
    return opts[Math.floor(Math.random() * opts.length)];
  });
  const [r, c, r2, c2] = mv;
  const [x1, y1] = at(BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2);
  const [x2, y2] = at(BX + c2 * CELL + CELL / 2, BY + r2 * CELL + CELL / 2);
  if (i % 2) {
    await page.mouse.move(x1, y1); await page.mouse.down();
    await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 3 });
    await page.mouse.move(x2, y2, { steps: 3 }); await page.mouse.up();
  } else {
    await page.mouse.click(x1, y1); await page.waitForTimeout(60); await page.mouse.click(x2, y2);
  }
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => window.GS.battle.debugState());
  if (after.moves === last.moves && !after.busy) throw new Error(`move ${i} not taken: ${mv}`);
  moves++;
  if (process.env.TRACE) console.log(i, JSON.stringify(last.enemy), JSON.stringify(last.tower));
  if (i === 2 || i === 12 || i === 30) await page.screenshot({ path: `${out}/3_mid_${++shots}.png` });
}
await page.waitForFunction(() => !window.GS.battle.busy, null, { timeout: 15000 });
last = await page.evaluate(() => window.GS.battle.debugState());
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/4_end.png` });
console.log(JSON.stringify({ moves, state: last, errors }, null, 1));
await browser.close();
server.close();
if (errors.length) process.exit(1);
