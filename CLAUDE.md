# Tower Match: notes for Claude sessions

A sci-fi match-3 tower battler for mobile portrait. Phaser 3.90 and Vite. Design brief:
`docs/DESIGN.md`. Same owner as Last Knight: Depths (RetroKnight repo).

## Architecture
- `src/core/board.js`: pure board logic (no Phaser). `swap()` returns `steps` (cleared,
  created specials, moves, spawns, by gem id) for the scene to animate. It is seeded
  through `makeRng`.
- `src/core/combat.js`: `Battle` (tower, enemy, intents, burn, EMP, boss phases) and
  `effectsForStep` (match size, cascade and blast multipliers).
- `src/scenes/`: `Preload` loads `src/asset_manifest.json`, then `Loadout`, then `Battle`.
  Scenes only render and animate. Rules belong in `core`.
- `src/layout.js`: 720 wide. `configure()` sets the height (1280 to 1600) from the
  screen's aspect ratio. The board is pinned to the bottom and the battle view takes the
  rest.
- All numbers are in `data/game.json`. After changing them, re-run
  `node tools/sim.mjs 200 greedy`. Current results for the greedy player: stage 1 100%,
  stage 2 ~95%, boss ~68% with the default loadout and ~78% with EMP instead of Shield.
  Keep both loadouts viable.
- Enemy art is set in `Enemies.<id>.Art` (`Frames`, `Fps`, `Height`, `Hover` for flyers,
  `Tint`). The boss also has `Phase2Art` and `Phase2Name`. Enemy ids are the old ones
  (`swarmling` is the Grimhound, `walker` Shellback, `drone` Razorwing, `brute` Wrecker,
  `colossus` Scourger); names and art come from data.
- Each module has an `Art` sprite (`w_*`) placed on the tower by `MOUNTS` in
  `BattleScene.js`; effects fire from that weapon's muzzle.
- Kaiju must be original designs: no Pacific Rim, Godzilla or other franchise monsters.

## Art (no generative AI in shipped content)
- **3D:** `art/models.json` lists the Sketchfab models (author, uid, CC BY 4.0) and the
  render jobs. `tools/art/fetch_models.py` downloads the glTFs into
  `art/third_party/sketchfab/<key>/`; those are gitignored apart from each `license.txt`.
  `tools/art/render_3d.py [job ...]` (`pip install bpy`, Cycles on the CPU, about 1 min for
  everything) renders dark, rim-lit, transparent PNGs into `art/renders/`, which are
  committed. `rot` turns a model: yaw +90 turns a -Y front to face screen-right. Kaiju
  face left, weapons face right.
- **2D:** `tools/art/build_art.py` (`npm run art`) writes `public/assets/*.png` and
  `src/asset_manifest.json`. It:
  - composites the gems (Kenney's black tile plus a game-icons.net glyph);
  - crops the renders, with one crop box per animation so frames don't jitter;
  - brightens the weapons;
  - tints the city layers per stage theme (`THEMES`).
- **UI:** panels and buttons are drawn in code (`layout.js`). Fonts are Russo One (body)
  and Black Ops One (titles, size 34 and up), both OFL. `main.js` waits for them.
- **Records:** record every new shipped file in `art/asset_sources.json`, then run
  `python3 tools/check_assets.py --release`. It also writes CREDITS.md. Credit CC-BY
  authors in game (`src/credits.js`).
- **Sketchfab search:** the API token is a proxy-injected network secret for
  `api.sketchfab.com`, so never write it into files. Check each model's licence (CC0 or
  CC BY only), that it is the artist's own design (not fan art), and that it has no AI tags.

## Tests
- `npm test` (node:test) covers the board and combat rules.
- `npm run build && node tools/playtest.mjs <out> [moves]` drives the real build with
  mouse taps and swipes in headless Chromium and fails on any page error. `VW`/`VH` set
  the viewport size; `STAGE=n` jumps to a stage; `BOSS_HALF=1` puts the boss near its
  phase line. `window.GS.battle.debugState()` is the state hook.

## Rules
- No generative AI in shipped art or sound (owner's rule). Code-drawn placeholders are
  allowed only while marked `placeholder` in `art/asset_sources.json`.
- Never claim an untested feature works.
