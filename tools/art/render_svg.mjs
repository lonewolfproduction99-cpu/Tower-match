// Renders SVG files to transparent PNGs at a given scale with the preinstalled Chromium.
// Usage: node tools/art/render_svg.mjs <scale> <in.svg> <out.png> [<in.svg> <out.png> ...]
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [scaleArg, ...pairs] = process.argv.slice(2);
const scale = +scaleArg;
const browser = await chromium.launch();
const page = await browser.newPage();
for (let i = 0; i < pairs.length; i += 2) {
  const svg = await readFile(pairs[i], 'utf8');
  const m = svg.match(/viewBox="([\d.\s-]+)"/);
  let [, , w, h] = m ? m[1].trim().split(/\s+/).map(Number) : [0, 0, 0, 0];
  if (!w) {
    w = parseFloat(svg.match(/width="([\d.]+)/)[1]);
    h = parseFloat(svg.match(/height="([\d.]+)/)[1]);
  }
  const W = Math.ceil(w * scale), H = Math.ceil(h * scale);
  await page.setViewportSize({ width: W, height: H });
  const b64 = Buffer.from(svg).toString('base64');
  await page.setContent(`<html><body style="margin:0;background:transparent"><img id="i" style="display:block;width:${W}px;height:${H}px" src="data:image/svg+xml;base64,${b64}"></body></html>`);
  await page.waitForFunction(() => document.getElementById('i').complete);
  await page.screenshot({ path: pairs[i + 1], omitBackground: true, clip: { x: 0, y: 0, width: W, height: H } });
}
await browser.close();
