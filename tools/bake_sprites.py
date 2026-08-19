#!/usr/bin/env python3
"""
Block Hot V2 — offline sprite bake.

Replaces the runtime processSprite() flood fill in src/main.js.
Run once at build time; commit the output. The browser should never
do getImageData work on startup again.

Improvements over the V1 runtime version:
  1. Seeded color-distance flood fill instead of brightness heuristics,
     so light-gray armour and white clothing survive.
  2. Soft alpha ramp at the boundary (antialiased edges, no hard stair-step).
  3. White-halo decontamination: unpremultiply partial-alpha edge pixels
     against the sampled background so they don't fringe bright.
  4. Anchor-stable trimming. V1 cropped every frame independently, so a
     character's feet moved between animation frames. We trim tight but
     record the offset relative to a shared anchor (bottom-centre of the
     source canvas) in the manifest, so the renderer can place frames
     without jitter.

Usage:
    python3 tools/bake_sprites.py --src assets --out assets_baked
    python3 tools/bake_sprites.py --src assets --out assets_baked --max-height 512
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

# --- tuning -----------------------------------------------------------------

# Max colour distance (0-255 space, per-channel euclidean) from the sampled
# background for a pixel to be considered fully background. Tight on purpose.
FILL_TOLERANCE = 22.0

# Distance at which a pixel is considered fully opaque. Between TOLERANCE and
# SOFT_EDGE we ramp alpha, which gives antialiased edges.
SOFT_EDGE = 52.0

# Border sampling inset, in pixels, used to estimate background colour.
BORDER_SAMPLE = 2

# Padding kept around the trimmed bounding box.
TRIM_PAD = 1


def sample_background(rgb: np.ndarray) -> np.ndarray:
    """Estimate background colour from the image border."""
    b = BORDER_SAMPLE
    strips = [
        rgb[:b].reshape(-1, 3),
        rgb[-b:].reshape(-1, 3),
        rgb[:, :b].reshape(-1, 3),
        rgb[:, -b:].reshape(-1, 3),
    ]
    border = np.concatenate(strips).astype(np.float64)
    # Median is robust to a subject that bleeds off the edge of the frame.
    return np.median(border, axis=0)


def flood_alpha(rgb: np.ndarray, bg: np.ndarray) -> np.ndarray:
    """
    Border-connected flood fill with a soft edge.

    Returns a uint8 alpha channel. Interior regions that happen to match the
    background colour but are NOT connected to the border stay opaque -- this
    is what protects white shirt highlights and pale armour panels.
    """
    h, w = rgb.shape[:2]
    dist = np.linalg.norm(rgb.astype(np.float64) - bg, axis=2)

    # Candidate background: anything close enough to be worth flooding into.
    candidate = dist < SOFT_EDGE

    visited = np.zeros((h, w), dtype=bool)
    queue = deque()

    for x in range(w):
        for y in (0, h - 1):
            if candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if candidate[y, x] and not visited[y, x]:
                visited[y, x] = True
                queue.append((y, x))

    while queue:
        y, x = queue.popleft()
        if y > 0 and candidate[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            queue.append((y - 1, x))
        if y < h - 1 and candidate[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            queue.append((y + 1, x))
        if x > 0 and candidate[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            queue.append((y, x - 1))
        if x < w - 1 and candidate[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            queue.append((y, x + 1))

    alpha = np.full((h, w), 255.0)
    # Within the flooded region, ramp alpha by distance from bg colour.
    ramp = np.clip((dist - FILL_TOLERANCE) / (SOFT_EDGE - FILL_TOLERANCE), 0.0, 1.0)
    alpha[visited] = ramp[visited] * 255.0
    return alpha.astype(np.uint8)


def decontaminate(rgb: np.ndarray, alpha: np.ndarray, bg: np.ndarray) -> np.ndarray:
    """
    Remove background bleed from partial-alpha edge pixels.

    An edge pixel observed as C is really a blend: C = a*F + (1-a)*bg.
    Solve for the true foreground F so edges don't fringe white.
    """
    a = (alpha.astype(np.float64) / 255.0)[..., None]
    safe = np.maximum(a, 0.15)  # avoid exploding near-transparent pixels
    fg = (rgb.astype(np.float64) - (1.0 - a) * bg) / safe
    out = np.where(a > 0.02, fg, rgb.astype(np.float64))
    return np.clip(out, 0, 255).astype(np.uint8)


def bake(path: Path, max_height: int | None) -> tuple[Image.Image, dict] | None:
    src = Image.open(path).convert("RGB")
    src_w, src_h = src.size

    if max_height and src_h > max_height:
        scale = max_height / src_h
        src = src.resize(
            (max(1, round(src_w * scale)), max(1, round(src_h * scale))),
            Image.LANCZOS,
        )

    rgb = np.asarray(src)
    bg = sample_background(rgb)
    alpha = flood_alpha(rgb, bg)

    if not (alpha > 0).any():
        return None

    rgb = decontaminate(rgb, alpha, bg)
    rgba = np.dstack([rgb, alpha])

    ys, xs = np.nonzero(alpha > 0)
    y0, y1 = ys.min(), ys.max()
    x0, x1 = xs.min(), xs.max()

    h, w = alpha.shape
    x0 = max(0, x0 - TRIM_PAD)
    y0 = max(0, y0 - TRIM_PAD)
    x1 = min(w - 1, x1 + TRIM_PAD)
    y1 = min(h - 1, y1 + TRIM_PAD)

    cropped = rgba[y0 : y1 + 1, x0 : x1 + 1]
    img = Image.fromarray(cropped)

    # Anchor: the character's actual ground contact, not the canvas bottom.
    #
    # AI-generated source art frames the subject differently in every image,
    # so the canvas bottom is meaningless -- anchoring to it makes the feet
    # float by a different amount per frame. Instead:
    #
    #   anchorY = bottom of the alpha bounding box   (the ground contact line)
    #   anchorX = horizontal centroid of the alpha mass in the bottom 25% of
    #             that box (the feet/base), which stays stable across poses
    #             even when arms and weapons swing the full-sprite centroid
    #             sideways.
    mask = alpha > 0
    anchor_y = float(y1 + 1)

    foot_band_top = int(y1 - max(1, (y1 - y0) * 0.25))
    band = mask[foot_band_top : y1 + 1, :]
    if band.any():
        cols = np.nonzero(band.any(axis=0))[0]
        weights = band.sum(axis=0)[cols].astype(np.float64)
        anchor_x = float((cols * weights).sum() / weights.sum())
    else:
        anchor_x = float((x0 + x1) / 2.0)

    meta = {
        "source": path.name,
        "sourceSize": [src_w, src_h],
        "bakedCanvas": [int(w), int(h)],
        "trim": [int(x0), int(y0), int(x1 - x0 + 1), int(y1 - y0 + 1)],
        "anchorOffset": [round(x0 - anchor_x, 2), round(y0 - anchor_y, 2)],
        "anchorPoint": [round(anchor_x, 2), round(anchor_y, 2)],
        "background": [int(v) for v in bg.round()],
        "coverage": round(float((alpha > 0).mean()), 4),
    }
    return img, meta


def slug(name: str) -> str:
    stem = Path(name).stem.lower()
    out = []
    for ch in stem:
        if ch.isalnum():
            out.append(ch)
        elif out and out[-1] != "_":
            out.append("_")
    return "".join(out).strip("_")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="assets")
    ap.add_argument("--out", default="assets_baked")
    ap.add_argument("--max-height", type=int, default=None)
    ap.add_argument("--only", nargs="*", default=None,
                    help="Bake only these source filenames.")
    ap.add_argument("--list", type=Path, default=None,
                    help="Text file containing one source filename per line.")
    args = ap.parse_args()

    src_dir = Path(args.src)
    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    targets = sorted(
        p for p in src_dir.iterdir()
        if p.suffix.lower() in {".png", ".jpg", ".jpeg"}
    )
    wanted = set(args.only or [])
    if args.list:
        wanted.update(
            line.strip()
            for line in args.list.read_text().splitlines()
            if line.strip() and not line.lstrip().startswith("#")
        )
    if wanted:
        targets = [p for p in targets if p.name in wanted]

    manifest: dict[str, dict] = {}
    bytes_in = bytes_out = 0
    failed = []

    for path in targets:
        try:
            result = bake(path, args.max_height)
        except Exception as exc:  # noqa: BLE001
            failed.append((path.name, str(exc)))
            continue
        if result is None:
            failed.append((path.name, "fully transparent after fill"))
            continue

        img, meta = result
        key = slug(path.name)
        dest = out_dir / f"{key}.png"
        img.save(dest, "PNG", optimize=True)

        meta["file"] = dest.name
        meta["size"] = list(img.size)
        manifest[key] = meta

        bytes_in += path.stat().st_size
        bytes_out += dest.stat().st_size
        print(f"  {path.name[:40]:42} -> {dest.name[:34]:36} "
              f"{img.size[0]:>5}x{img.size[1]:<5} "
              f"{path.stat().st_size // 1024:>6}KB -> {dest.stat().st_size // 1024:>5}KB")

    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))

    print(f"\nbaked   {len(manifest)}")
    print(f"failed  {len(failed)}")
    for name, why in failed:
        print(f"        {name}: {why}")
    if bytes_in:
        print(f"\nsize    {bytes_in / 1e6:.1f} MB -> {bytes_out / 1e6:.1f} MB "
              f"({100 * (1 - bytes_out / bytes_in):.1f}% smaller)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
