# Tower Match: game design (draft 2)

> Check the name is free on the stores and Playgama before release.

## Pitch

A sci-fi match-3 battler for mobile portrait screens. You command the last defence tower
on a frontier world. Every match on the board powers one of the tower's modules: lasers,
autocannons, plasma, repair drones, shields. You choose the modules before each fight,
and the enemy's weaknesses decide which ones are worth bringing.

## Screen layout (portrait, 720×1280 logical, scaled to fit)

```
┌──────────────────────────────┐
│▐      intent + countdown    ▌│  ← enemy intent ("HEAVY 30 in 2")
│▐  TOWER            ENEMY    ▌│
│▐  (modules light   (sprite) ▌│  battle view (~44%)
│▐   up and fire)    WEAK/RES ▌│  ← weakness chips
│▐ HP+shield bar   enemy HP   ▌│  vertical bars at the screen edges
├──────────────────────────────┤
│  combo / overdrive strip     │
│ ┌──┬──┬──┬──┬──┬──┬──┐       │
│ │  │  │  │  │  │  │  │ 7×7   │  board (~56%)
│ └──┴──┴──┴──┴──┴──┴──┘       │
└──────────────────────────────┘
```

- **Left edge:** a vertical tower HP bar. Shield is a blue section stacked on top of the
  HP fill, so the total you can absorb is visible at a glance.
- **Right edge:** a vertical enemy HP bar.
- **Above the enemy:** an intent icon, its value, and a move countdown.

## Core loop: turn-based

1. The player swaps two adjacent gems: swipe, or tap one gem then the next.
2. Each match fires its module straight away, and each cascade step fires again with a
   higher combo multiplier.
3. When the board settles, the enemy's countdown drops by 1. At 0 it carries out its
   telegraphed intent, then picks a new one.
4. Burn and other damage over time ticks on the enemy's turn.
5. Kill the enemy and the next one in the wave walks in. Lose the tower's HP and the
   stage is lost.

There is no move limit. The enemy is the pressure. Rewarded ads give a revive (50% HP),
not extra moves.

## Modules and the loadout

The tower has **5 module slots**. Each module owns one gem colour and shape, so only the
5 equipped colours spawn on the board. Shapes are distinct so the game stays playable
for colour-blind players.

| Module | Gem | Kind | Effect (per gem, before multipliers) |
|---|---|---|---|
| Repair Drones | red heart | heal | +2 HP |
| Shield Projector | blue pentagon | shield | +4 shield (capped at 50% of max HP) |
| Pulse Laser | yellow star | **Energy** damage | 6 |
| Autocannon | green square | **Kinetic** damage | 6 |
| Plasma Torch | orange triangle | **Thermal** damage | 60% now, then 20% burn for 2 enemy turns |
| EMP Emitter | pink circle | control | match 3: +1 enemy countdown; match 4: +2; match 5: stun (it skips its next action) |

Later unlocks, one new module per sector:

- **Railgun** (Kinetic, ignores the Plated trait)
- **Tesla Coil** (Energy, also hits the enemy's escorts)
- **Missile Pod** (Explosive, a 4th damage type)
- **Overcharger** (fills the Overdrive meter faster)
- **Nanite Field** (heal over time)

Swapping out a module you love for one the enemy is weak to is the main strategic
decision.

## Damage types and enemy traits

| Trait | Kinetic | Energy | Thermal |
|---|---|---|---|
| **Plated** (armoured mechs) | ×0.5 | ×1 | **×1.5** |
| **Shielded** (energy barriers) | ×1 | **×1.5** | ×0.5 |
| **Organic** (alien swarm) | **×1.5** | ×0.5 | ×1 |

- An enemy can have 0, 1 or 2 traits. The multipliers multiply together.
- Bosses switch traits between phases, so a single loadout can't trivialise them.
- The battle view always shows the WEAK and RESIST chips. Nothing is hidden.

## Match sizes and special gems

| Match | Power | Leaves behind |
|---|---|---|
| 3 in a line | ×1 | nothing |
| 4 in a line | ×1.5 | a **Line gem** that clears its row or column |
| L or T shape | ×1.75 | a **Bomb gem** that clears a 3×3 area |
| 5 in a line | ×2 | a **Nova gem**: swap it with a gem to clear every gem of that colour |

- **Cascades:** each extra step multiplies power by 1 + 0.25 per step.
- **Gems cleared by a blast** fire their own modules at ×1 each, with no group bonus.

## Enemy intents (telegraphed)

| Intent | What it does |
|---|---|
| Strike | Damage. The shield absorbs it first. |
| Heavy | Big damage on a longer countdown. Answer it with a shield, an EMP delay, or by killing the enemy first. |
| Scrap | Drops N **junk tiles** on the board. Junk can't be matched and is cleared by a match next to it. |
| Repair | The enemy heals. |
| (later) Jam | Locks one module colour for 2 turns: those gems match but do nothing. |
| (later) Summon | Escorts that a Tesla Coil can hit. |

## Overdrive (planned, not in the prototype)

A meter that fills from every match. When it's full, tap the tower for a screen-wide
strike that uses your strongest equipped damage type. It gives a big moment roughly once
per fight.

## Progression

- **Sectors:** each sector is 4 to 6 stages. A stage is 2 to 4 enemies, and the sector
  ends with a boss.
- **Scrap** (soft currency) upgrades module levels: +power per gem. The tower visibly
  grows parts as you upgrade.
- **Cores** (boss drops) unlock new modules and a 6th loadout slot. A 6th colour makes
  cascades rarer but gives more options, so the player decides whether it's worth it.
- **Daily challenge:** a fixed seed with a fixed loadout, plus a leaderboard (Playgama
  leaderboards).

## Monetisation (same approach as Last Knight)

- Rewarded ads: revive at 50% HP, double Scrap after a stage.
- Optional IAP: cosmetic tower skins and a starter pack. No pay-to-win modules.

## Tech

- **Phaser 3** and **Vite**. The game logic (`src/core`) is plain JS with no Phaser, and
  is unit-tested with `node --test`. Scenes in `src/scenes` only render and animate.
- **Data-driven:** modules, enemies, stages and balance numbers live in
  `data/game.json`.
- **Playgama Bridge:** to be added the same way as in Last Knight (boot waits for the
  Bridge, storage goes through it).

## Art

Dark post-apocalyptic kaiju theme: a burning night city, original giant monsters, and a
last fortified tower bristling with real weapons.

- **The rule:** no generative AI in anything players see or hear, the same rule as Last
  Knight.
- **Current art:** human-made Sketchfab models (CC BY 4.0, listed in `art/models.json`)
  rendered in Blender with moonlight and a fire rim light. Kenney CC0 particles, and
  game-icons.net (CC BY 3.0) glyphs on the gems.
- **Records:** every shipped file is listed in `art/asset_sources.json`, and
  `tools/check_assets.py --release` checks it. The game has a credits screen.
- **Cast:**
  - Tower: a fortified apartment block. Each equipped system has its own mount:
    - autocannon (kinetic, tracers);
    - railgun emitter (energy, slug trail);
    - napalm walker (thermal, burning arc);
    - shield generator (a dome);
    - repair drone (sparks);
    - EMP dish (a pulse wave).
  - Kaiju (all original designs):
    - Grimhound;
    - Shellback (armored);
    - Razorwing (flier);
    - Wrecker (armored brute);
    - the Scourger boss, which turns enraged in phase 2 with new weaknesses.
- **Stages:** Outer Districts (ember sky), Dead Harbor (toxic green), Ground Zero (storm
  with lightning).
- **Replacing art:** your own art can replace any sprite with the same key. Put the source
  in `art/`, add an `owner` entry, and rebuild.

## Open questions

- How many enemies should a stage have before it starts to drag? Play-test this.
- Should shields decay between enemy turns, or only be capped? The prototype only caps
  them.
- When should the 6th module slot unlock?
