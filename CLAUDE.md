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
- Enemy art is set in `Enemies.<id>.Art` (`Frames`, `Fps`, `Height`, and `Hover` for
  flyers). The boss also has `Phase2Art` and `Phase2Name`.

## Art (no generative AI in shipped content)
- `art/third_party/<pack>/` holds only the source files we use, plus their licence.
  `tools/art/build_art.py` (`npm run art`) writes `public/assets/*.png` and
  `src/asset_manifest.json`. Its steps:
  - render SVGs with Chromium (`render_svg.mjs`);
  - cut sprites out of Kenney's combined vector sheets (`extract_vector.py`);
  - add the shared #353541 outline to the flat packs;
  - flip robots to face the tower;
  - make the landscapes' white sky transparent.
- Record every new shipped file in `art/asset_sources.json`, then run
  `python3 tools/check_assets.py --release`.
- The text font is Lilita One (OFL, `@fontsource/lilita-one`). `main.js` waits for it
  before starting Phaser.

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
