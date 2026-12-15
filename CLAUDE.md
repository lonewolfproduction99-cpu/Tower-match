# Grid Sentinel: notes for Claude sessions

A sci-fi match-3 tower battler for mobile portrait. Phaser 3.90 and Vite. Design brief:
`docs/DESIGN.md`. Same owner as Last Knight: Depths (RetroKnight repo).

## Architecture
- `src/core/board.js`: pure board logic (no Phaser). `swap()` returns `steps` (cleared,
  created specials, moves, spawns, by gem id) for the scene to animate. It is seeded
  through `makeRng`.
- `src/core/combat.js`: `Battle` (tower, enemy, intents, burn, EMP, boss phases) and
  `effectsForStep` (match size, cascade and blast multipliers).
- `src/scenes/`: `Boot` draws the placeholder textures, then `Loadout`, then `Battle`.
  Scenes only render and animate. Rules belong in `core`.
- `src/layout.js`: 720 wide. `configure()` sets the height (1280 to 1600) from the
  screen's aspect ratio. The board is pinned to the bottom and the battle view takes the
  rest.
- All numbers are in `data/game.json`. After changing them, re-run
  `node tools/sim.mjs 200 greedy`. Current targets: stage 1 ~99%, stage 2 ~90%, boss
  ~60% for the greedy player.

## Tests
- `npm test` (node:test) covers the board and combat rules.
- `npm run build && node tools/playtest.mjs <out> [moves]` drives the real build with
  mouse taps and swipes in headless Chromium and fails on any page error. `VW`/`VH` set
  the viewport size. `window.GS.battle.debugState()` is the state hook.

## Rules
- No generative AI in shipped art or sound (owner's rule). Placeholders are allowed
  only while recorded in `art/asset_sources.json` and labelled PLACEHOLDER ART in game.
- Never claim an untested feature works.
