/**
 * Block Hot V2 — baked sprite atlas.
 *
 * Replaces the runtime processSprite() flood fill in main.js. Sprites arrive
 * pre-trimmed with alpha already baked, plus an anchorOffset that tells us
 * where the trimmed bitmap sits relative to a shared anchor point.
 *
 * Why the anchor matters
 * ----------------------
 * V1 trimmed every frame independently, then drew each trimmed bitmap
 * centred horizontally on the player and scaled by its own trimmed width:
 *
 *     drawW = frame.sw * scale
 *     drawX = player.x + player.w / 2 - drawW / 2
 *
 * Because the idle frame trims to 181px wide and the shooting frame trims to
 * 515px, the character visibly grew ~2.8x and slid sideways when firing.
 *
 * Here every frame is placed relative to an art-derived ground anchor and
 * scaled by one shared reference frame. Frames stay locked together.
 */

export class SpriteAtlas {
  constructor() {
    this.frames = new Map();
    this.loaded = false;
  }

  /**
   * @param {string} manifestUrl  path to manifest.json emitted by bake_sprites.py
   * @param {string} baseUrl      directory containing the baked PNGs
   */
  async load(manifestUrl, baseUrl) {
    const response = await fetch(manifestUrl);
    if (!response.ok) {
      throw new Error(`failed to load sprite manifest: ${manifestUrl}`);
    }
    const manifest = await response.json();
    const entries = Object.entries(manifest);
    this.frames.clear();

    await Promise.all(
      entries.map(async ([key, meta]) => {
        const image = await loadImage(`${baseUrl}/${meta.file}`);
        this.frames.set(key, {
          image,
          w: meta.size[0],
          h: meta.size[1],
          anchorX: meta.anchorOffset[0],
          anchorY: meta.anchorOffset[1],
          canvasW: meta.bakedCanvas[0],
          canvasH: meta.bakedCanvas[1],
        });
      })
    );

    this.loaded = true;
    return this;
  }

  get(key) {
    return this.frames.get(key) || null;
  }

  /**
   * One scale per CHARACTER, derived from a single reference frame and then
   * applied to every frame of that character.
   *
   * Never compute this per frame. V1 effectively did, which is why the player
   * ballooned to ~2.8x width the moment the shooting frame (trimmed to 515px)
   * replaced the idle frame (trimmed to 181px).
   *
   * @param referenceKey  e.g. "mc_idle_standing_right"
   * @param targetHeight  desired on-screen character height, in world units
   */
  characterScale(referenceKey, targetHeight) {
    const frame = this.get(referenceKey);
    if (!frame) return 1;
    return targetHeight / frame.h;
  }

  /**
   * Draw a frame anchored to a world position.
   *
   * @param ctx          canvas 2d context
   * @param key          frame key
   * @param anchorWorldX world x of the anchor (character's horizontal centre)
   * @param anchorWorldY world y of the anchor (character's feet)
   * @param scale        shared scale for this character
   * @param flip         mirror horizontally
   */
  draw(ctx, key, anchorWorldX, anchorWorldY, scale, flip = false) {
    const frame = this.get(key);
    if (!frame) return null;

    const drawW = frame.w * scale;
    const drawH = frame.h * scale;
    const offsetX = frame.anchorX * scale;
    const offsetY = frame.anchorY * scale;

    let drawX = anchorWorldX + offsetX;
    const drawY = anchorWorldY + offsetY;

    if (flip) {
      // Mirror the offset about the anchor so the silhouette stays put.
      drawX = anchorWorldX - offsetX - drawW;
      ctx.save();
      ctx.translate(anchorWorldX * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(
        frame.image,
        anchorWorldX * 2 - drawX - drawW,
        drawY,
        drawW,
        drawH
      );
      ctx.restore();
    } else {
      ctx.drawImage(frame.image, drawX, drawY, drawW, drawH);
    }

    return { drawX, drawY, drawW, drawH };
  }

  /** Placement maths only, no canvas. Used by tests. */
  placement(key, anchorWorldX, anchorWorldY, scale) {
    const frame = this.get(key);
    if (!frame) return null;
    return {
      x: anchorWorldX + frame.anchorX * scale,
      y: anchorWorldY + frame.anchorY * scale,
      w: frame.w * scale,
      h: frame.h * scale,
    };
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}
