# Tower Match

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

A playable prototype with a dark, post-apocalyptic kaiju theme. The kaiju, weapons, tower
and ruined city are human-made Sketchfab models (CC BY 4.0) rendered in Blender. It has:

- a loadout screen where you arm 5 of 6 defence systems; each one is mounted on the tower;
- 3 stages (Outer Districts, Dead Harbor, Ground Zero), each with its own sky;
- the Scourger boss, which turns enraged in phase 2 with new weaknesses;
- special gems (line, bomb, nova);
- junk crates thrown onto the board;
- burn, plus EMP delay and stun;
- an in-game credits screen for every CC-BY author.

## Art

```bash
python3 tools/art/fetch_models.py        # download the Sketchfab models (needs a Sketchfab token)
python3 tools/art/render_3d.py           # render them into art/renders/ (needs `pip install bpy`)
npm run art                              # rebuild public/assets from art/third_party and art/renders
python3 tools/check_assets.py --release  # every shipped file must have a human-made source
```

Credits: [CREDITS.md](CREDITS.md).
