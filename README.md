# Grid Sentinel (working title)

A sci-fi match-3 battler for mobile portrait screens. The top of the screen shows your
defence tower fighting an enemy, and the bottom is a 7×7 board. Every match powers one of
the tower's modules (repair, shield, laser, autocannon, plasma, EMP). Before each stage
you pick 5 modules, and only their colours appear on the board. Enemies have weaknesses,
so the loadout matters.

Design: [docs/DESIGN.md](docs/DESIGN.md).

## Run

```bash
npm install
npm run dev        # http://localhost:5173 (also on your LAN, so you can open it on a phone)
npm test           # board and combat rules
npm run build      # production build in dist/
node tools/sim.mjs 200 greedy    # balance sim: win rate per stage
node tools/playtest.mjs out 40   # headless play-test with real swipes, screenshots in out/
```

## Status

A playable prototype with **placeholder art** drawn in code: loadout screen, 3 stages, a
boss with a trait-changing second phase, special gems (line, bomb, nova), junk tiles,
burn, EMP delay and stun.
