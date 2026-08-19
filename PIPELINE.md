# Block Hot V2 — Step 2: Offline Sprite Pipeline

## Current V2 slice

The checked-in V2 manifest contains the 15 assets used by Level 1. Rebuild it
with the explicit source list so opaque backgrounds and cutscenes are not
processed as sprites:

```bash
python3 tools/bake_sprites.py --src assets --out assets_baked \
  --max-height 640 --list assets_sprite_sources.txt
```

The larger measurements below document the original pipeline audit against V1.

Implements step 2 of the audit's recommended sequence: kill the runtime flood
fill, bake sprites once at build time, and fix frame placement.

Everything here was **run and tested** against the real V1 assets. Numbers
below are measured, not estimated.

---

## Corrections to the audit

Two claims in `BLOCKHOT_V1_AUDIT.md` §4 were tested and turned out to be wrong
or overstated. Recording them so the audit isn't trusted where it shouldn't be.

**Overstated: "the heuristic deletes light-coloured pixels inside characters."**
I ported V1's exact `processSprite` logic (`tools/compare_v1_v2.py`) and diffed
it against the new bake:

| sprite | V1 keeps | V2 keeps | V1 loses |
|---|---|---|---|
| Swat idle standing | 11.56% | 11.80% | 0.24% |
| Snake in Grass | 25.51% | 26.23% | 0.73% |
| Police Character | 13.48% | 13.73% | 0.25% |
| Red Ninja L2 | 11.23% | 11.56% | 0.34% |
| Bulldog L2 | 20.91% | 21.20% | 0.29% |

Then I checked *where* the lost pixels sit, by eroding the mask 7px and
classifying: **100% at edges, ~0% interior** (Snake was the sole exception at
2.9% interior, largest blob 27px — negligible).

So V1 is not gutting characters. Interior light regions survive because they
aren't border-connected. The actual damage is 1–3px of **edge erosion** plus
hard binary alpha with no antialiasing. That still matters at an HD render
target, but it is a much weaker argument than the audit implied.

**Understated: frame jitter.** The audit called this a risk. It's a confirmed,
visible bug — see below. Worse than described.

---

## The confirmed bug

`game.js:3085`, `drawPlayer()`:

```js
const drawW = frame.sw * scale;                    // sw = trimmed width
const drawX = player.x + player.w / 2 - drawW / 2; // centred on trim box
const drawY = player.y + player.h - drawH;         // bottom-aligned
```

Bottom-alignment keeps feet on the floor vertically. But each frame is trimmed
independently to a different width, then **centred on that trimmed width** and
**scaled by it**:

| frame | trimmed size |
|---|---|
| `mc_idle_standing_right` | 181 × 374 |
| `mc_with_gun_1` | 217 × 374 |
| `mc_running_right_1` | 279 × 369 |
| `mc_shooting_right` | **515 × 433** |

The shooting frame is 2.8× the idle width, so the player balloons and slides
sideways the instant you press X.

Measured by `tools/test_anchor.mjs`:

```
ground-contact drift across frames — V1 7.62, V2 0.00 world units
PASS: V2 ground contact is pixel-locked across all frames
PASS: reproduced the V1 defect — body slides 7.62 world units
      (64% of hitbox width) between frames

OK — 2 passed, 0 failed
```

7.62 world units on a 12px-wide hitbox. That is a very visible snap.

---

## The fix: art-derived anchors

First attempt anchored to the canvas bottom-centre. **The test caught it** —
feet still drifted 3.0 units. AI-generated source art frames the subject
differently in every image, so the canvas bottom is meaningless.

Current scheme, per frame:

- `anchorY` = bottom of the alpha bounding box — the actual ground-contact line.
- `anchorX` = horizontal centroid of alpha mass in the **bottom 25%** of the
  bbox. Using the feet/base rather than the whole silhouette keeps the anchor
  stable when arms and weapons swing the full-sprite centroid sideways.

Scale is computed **once per character** from a reference frame, never per
frame. That's the part V1 got wrong.

---

## Fill quality

Border colours measured across sprites: mean ~253/253/254, std < 2. Near-uniform
white. So a seeded colour-distance fill beats V1's brightness heuristics:

- Flood from the border with tolerance 22, soft ramp to 52 → antialiased edges
  instead of V1's binary alpha.
- Interior regions matching the background but not border-connected stay opaque.
- Edge pixels are decontaminated by unpremultiplying against the sampled
  background, so no white fringing.

---

## Results

Ran across all 43 `kind: "sprite"` assets in the `main.js` manifest:

```
baked   42
failed  0
size    48.8 MB -> 8.0 MB  (83.6% smaller)
```

Individual wins are large where sources were oversized: `Swat walking
right.png` 4,848 KB → 286 KB; `MC jumping right.png` 3,579 KB → 150 KB; `boss
Twan - with gun - right.png` 3,878 KB → 234 KB.

Note some JPEG sources grow slightly (`MC idle standing left` 31 KB → 69 KB).
That's expected and correct — JPEG has no alpha channel, so those sprites
*cannot* be shipped as-is. PNG with real transparency is the right output.

---

## Two more broken references found

Scanning the `main.js` manifest against disk — 65 referenced, 2 missing:

- `Level 3 background .png` (lowercase `b`) — the `background3Alt` fallback.
- `Boss_Enforcer.png` — the boss's `idleRight` sprite, **silently null**.

This confirms the audit's §5 suspicion that the fallback chains were papering
over broken paths rather than fixing them.

---

## Files

```
tools/bake_sprites.py    offline bake: fill, decontaminate, trim, anchor, manifest
tools/compare_v1_v2.py   ports V1's processSprite to quantify the difference
tools/test_anchor.mjs    placement test; reproduces the V1 defect, verifies the fix
src/v2/spriteAtlas.js    runtime loader + anchor-stable draw
```

## Running it

```bash
python3 tools/bake_sprites.py --src assets --out assets_baked \
  --max-height 640 --list assets_sprite_sources.txt
node   tools/test_anchor.mjs assets_baked/manifest.json
```

`--max-height` is tied to the locked HD render target. V2 uses 640.

## Integrating

1. Run the bake, commit `assets_baked/`.
2. Delete `processSprite`, `processSpriteSequentially`,
   `processSourceSequentially`, and `processSpritesSequentially` from `main.js`
   (~120 lines), plus the "Processing sprites..." loader stage.
3. Replace manifest image loading with `SpriteAtlas.load()`.
4. Rewrite `drawPlayer` / `drawEnemy` to call `atlas.draw(ctx, key, anchorX,
   anchorY, scale, flip)` with `anchorX = player.x + player.w/2`, `anchorY =
   player.y + player.h`, and `scale` from `atlas.characterScale(refKey, targetH)`.

## Not verified

The game still has not been run. The atlas module has not executed in a browser
— only its placement maths is covered by the node test. Load-time improvement
is inferred from the size reduction and the removal of main-thread
`getImageData`, not measured in a profiler.
