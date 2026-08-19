# Block Hot V2 — Claude Code Handoff Brief

## Current implementation status (August 18, 2026)

The first V2 vertical slice now exists in this repository. The browser boots
from `src/main.js`; V2 runtime code is under `src/v2`, and the imported V1
source is isolated under `src/v1` for reference only.

Implemented: 1280x720 DPR-capped rendering, 32 px tiles, 80 px character art,
fixed-step simulation, input, movement, double jump, dash, collision, camera,
baked sprite atlas rendering, projectiles, reloads, Heat, coins, pickups,
safehouse checkpoints, Level 1 exit gating, HUD, audio, particles, and explicit
enemy brain states. Player movement is a scaled port of V1's proven controller,
and `npm test` currently covers 16 core behaviors.

Levels 2-4, boss integration, progression, and a full browser play verdict are
not part of the current V2 slice. See `README.md`, `ARCHITECTURE.md`,
`ENEMIES.md`, `CAMERA.md`, `ASSETS.md`, and `TESTING.md` for current behavior.

You are picking up an in-progress overhaul of **Block Hot**, a Chicago-themed 2D
action platformer (vanilla JS, Canvas 2D, no engine, no build step).

A full audit of V1 has already been done. **Do not re-audit.** Read
`BLOCKHOT_V1_AUDIT.md` and `blockhot-v2/PIPELINE.md` first — they contain
verified findings with line numbers. Everything below assumes them.

Repo: `github.com/ricksolo2/Block-Hot-Game`

---

## 0. Ground rules

These matter more than velocity.

- **Do not claim a test passed unless you ran it.** The audit and pipeline docs
  both carry explicit "not verified" sections. Keep that convention. If you
  can't launch a browser, say so and state what was covered by static checks or
  node tests instead.
- **Do not rewrite working systems.** Player movement in particular is better
  than it looks (§3 of the audit). Tune, don't replace.
- **Correct the prior work when it's wrong.** The pipeline doc already
  overturned one audit claim after measuring it. Do the same — if a finding
  here doesn't survive contact with the code, say so in the commit message and
  update the doc.
- Work in vertical slices. Level 1 to the target quality bar before touching
  Levels 2–4.

---

## 1. Locked decisions

### Render target

| | value |
|---|---|
| Logical resolution | **1280 × 720** |
| Device rendering | `canvas.width = cssWidth * min(devicePixelRatio, 2)`, context scaled |
| Tile size | **32 logical px** |
| Character height | **2.5 tiles** (80 logical px) |
| Vertical view | **~14 tiles** |
| Character on screen | ~128 px @720p, ~192 px @1080p |

Rationale, so you don't relitigate it: logical resolution and camera zoom are
independent levers. Zoom is what makes the illustrated art legible — V1's
character occupied 4.5% of screen height, this puts it at ~18%. Resolution is a
tunable via the DPR cap; zoom is not, because it drives level geometry.

Source art median height is 842 px, so 128 px on screen is a 6.5:1 downscale
with headroom. **Do not upscale any source asset.**

If vertical platforming feels cramped during the Level 1 slice, the escape
hatch is 18 visible tiles (character 11% of screen height). Flag it, don't
silently change it.

### Art direction

Illustrated, not pixel art. The 42 baked sprites are AI-generated illustrated
characters. Pixel art was considered and rejected — it means hand-redrawing
every asset. `imageSmoothingEnabled` should be **true** in V2 (V1 sets it false
at `main.js:14`, which is correct for pixel art and wrong for this).

---

## 2. Already done — do not redo

`blockhot-v2/` contains a built and tested offline sprite pipeline:

```
tools/bake_sprites.py    flood fill, decontaminate, trim, anchor, manifest
tools/compare_v1_v2.py   ports V1's processSprite for A/B measurement
tools/test_anchor.mjs    placement test (2 assertions, passing)
src/v2/spriteAtlas.js    runtime loader + anchor-stable draw
```

Measured: **48.8 MB → 8.0 MB across 42 sprites (83.6% smaller)**, zero failures.

Your integration tasks:

1. Run `python3 tools/bake_sprites.py --src assets --out assets_baked --max-height 640`.
   (640, not the 512 used for measurement — matches the 192 px @1080p target
   with headroom.)
2. Commit `assets_baked/`.
3. Delete from `main.js`: `processSprite`, `processSpriteSequentially`,
   `processSourceSequentially`, `processSpritesSequentially`, and the
   "Processing sprites..." loader stage. ~120 lines.
4. Replace image loading with `SpriteAtlas.load()`.
5. Rewrite `drawPlayer` (`game.js:3085`) and `drawEnemies` (`game.js:2928`) to
   use `atlas.draw(ctx, key, anchorX, anchorY, scale, flip)` where
   `anchorX = entity.x + entity.w/2`, `anchorY = entity.y + entity.h`, and
   `scale = atlas.characterScale(referenceKey, targetHeight)` — **computed once
   per character, never per frame.**

### The bug this fixes

`drawPlayer` centres each frame on its own trimmed width and scales by it. Idle
trims to 181 px, shooting to 515 px. The player balloons ~2.8× and slides
**7.62 world units — 64% of hitbox width** — when firing. Measured, reproducible
via `test_anchor.mjs`.

### Two dead asset references

Confirmed missing from disk but referenced in the `main.js` manifest:

- `Boss_Enforcer.png` — the boss's `idleRight`, silently null
- `Level 3 background .png` (lowercase b) — the `background3Alt` fallback

Fix the references or remove the entries. Also remove the fallback chains that
were hiding them, and delete the committed `.DS_Store`.

---

## 3. Split `game.js`

3,427 lines, ~100 methods, one class doing simulation *and* rendering. **883
lines (26%) sit in `draw*()` methods.** This blocks lighting, parallax, and
post-processing, so it comes before any visual work.

Target structure:

```
src/v2/
  core/
    Game.js            orchestration + state machine only
    Simulation.js      update(dt): physics, collision, combat, heat, bust
    Spawner.js         createCop/Snake/Ninja/Bulldog/Swat, selectEnemySpawn,
                       getEnemySpacingBias, isEnemyCrowded, updateEnemySpawns
    Director.js        cutscenes, boss phases, intro, defeat/victory sequences
  render/
    Renderer.js        render() orchestration, layer order
    WorldLayer.js      background, parallax, tiles, barriers, exit, safehouses
    EntityLayer.js     player, enemies, boss, projectiles, shadows
    FxLayer.js         particles, screen flash, shake, floating text
    spriteAtlas.js     (already written)
  config/
    tuning.js          ALL balance numbers, single source of truth
```

Move by line range, don't retype:

- **Renderer**: `render` (2393), `drawBackground` (2635) through
  `drawTintedAnimationFrame` (3315), `drawScreenFlash` (3351)
- **Fx**: `addShake` (3359), `getShakeOffset` (3365), `spawnParticles` (3375),
  `updateParticles` (3413)
- **Spawner**: `spawnInitialEnemies` (182) through `selectEnemySpawn` (340),
  `updateEnemySpawns` (1911)
- **Director**: `startIntro` (645) through `updateBossVictoryCinematic` (1250),
  `drawIntroSequence` (2447), `drawArrestSequence` (2495), boss cinematics
  (2531, 2577)
- **Simulation**: the rest of `update` (402) and the `handle*` / `apply*`
  methods

`update()` is 239 lines and `applyProjectileHit` is 98 — break those down as
you move them, but keep behaviour identical. **Commit the split separately from
any behaviour change**, so a regression is bisectable.

### Centralise tuning

Currently scattered: `constants.js` has gravity and heat thresholds, `JUMP`
lives inside `entities.js`, enemy speeds are inline literals in each `updateX`
method (`updateCop` has `40 + heat * 8` and `70 + heat * 12`), enemy HP is a
ternary in the `Enemy` constructor (`entities.js:360`).

All of it into `config/tuning.js`. Nothing numeric outside that file except
loop indices.

---

## 4. Rebuild enemy AI

The weakest system. Grep `entities.js` for `lineOfSight`, `canSee`, `detect`,
`investigate`, `alert`, `search` — **zero hits**. The entire perception system
is one line in `updateCop`:

```js
const inRange = Math.abs(dx) < 140 && dy < 48 && !masked;
```

Enemies see through walls and floors, detect instantly, forget instantly, never
investigate, never take cover, never coordinate. Difficulty scales by
multiplying speed and HP — the one approach the V2 brief explicitly prohibits.

**Keep** the existing timing skeleton: `telegraphTimer`, `attackTimer`,
`cooldown`, `graceTimer`, `shootPending`. That already models
anticipation → execution → recovery correctly.

**Build** a shared `EnemyBrain`:

```
PATROL → SUSPICIOUS → SEARCH → ENGAGE → REPOSITION → RETREAT
```

- Tilemap raycast for line of sight (`level.js` already has the grid).
- Detection cone from `facing`, not a symmetric radius.
- Time-to-detect, so the player can break contact.
- Last-known-position memory; on losing sight, move there and enter SEARCH.
- Per-archetype config in a data table: detection range, cone angle, reaction
  time, preferred engagement distance, aggression, cover-seeking.

`redNinja` and `blueNinja` currently both route to `updateNinja` — they are
colour variants, not archetypes. Give them genuinely different behaviour or
merge them.

Difficulty comes from archetype combinations and smarter behaviour, not stat
inflation.

---

## 5. Camera

`updateCamera` (`game.js:701`) is velocity look-ahead plus a fixed lerp, with
level-bound and boss-arena clamping. Two problems:

- `camera.x += (target - camera.x) * 0.12` is **per-frame, not per-second**.
  Camera feel changes on 120 Hz displays. Use
  `1 - Math.exp(-rate * dt)`.
- No dead zone, so the camera micro-jitters on every small player movement.

Add: dead zone, separate vertical framing (grounded vs airborne), landing
response, and integration with the existing `addShake`/`getShakeOffset`.

---

## 6. Order of work

1. Bake + atlas integration (§2). Smallest diff, biggest visible win.
2. `game.js` split (§3), behaviour-identical, separate commit.
3. `tuning.js` centralisation.
4. Render target switch to 1280×720 / 32 px tiles / 2.5-tile character.
   Level JSON tile grids stay valid; only scale changes.
5. Camera rebuild (§5).
6. Enemy AI rebuild (§4).
7. Rebuild Level 1 as the vertical slice, using the teach → challenge →
   combine → vary structure.

Stop after step 7 and get a play verdict before touching Levels 2–4.

Not in scope yet, deliberately: save system, upgrade system, lighting,
parallax. All were designed in `BlockHot_Gameplay_Design_Doc.md` §12 but never
implemented. They come after the slice proves the quality bar.

---

## 7. Documentation

Update as you go, describing what exists — not what's planned. V1's four
markdown docs already over-describe the build relative to reality (the upgrade
system is documented but was never written). Don't extend that habit.

Minimum: `ARCHITECTURE.md` (post-split), `ENEMIES.md` (the brain + archetype
table), `CAMERA.md`, `ASSETS.md` (bake pipeline + naming), `TESTING.md` (what
is actually covered).

---

## 8. Known constraints

- No build step currently; modules use hand-maintained `?v=N` cache-bust query
  strings that have already drifted between importers. Adding a bundler is
  reasonable — propose it before doing it.
- PWA with a service worker (`sw.js`) and mobile onboarding. Mobile Canvas 2D
  perf is a real constraint; that's why the DPR cap is 2.
- Deployed on Vercel (`vercel.json`).
- Asset filenames contain spaces, parentheses, and a typo
  (`Swat with Gub left.png`). The bake output already normalises to
  `snake_case` — use the baked names everywhere and retire the originals.
