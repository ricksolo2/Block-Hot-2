import assert from "node:assert/strict";
import test from "node:test";
import { SpriteAtlas } from "../src/v2/spriteAtlas.js";

test("atlas placement keeps different frames on one ground anchor", () => {
  const atlas = new SpriteAtlas();
  atlas.frames.set("idle", { w: 100, h: 200, anchorX: -45, anchorY: -200 });
  atlas.frames.set("shoot", { w: 260, h: 240, anchorX: -70, anchorY: -240 });

  const idle = atlas.placement("idle", 400, 500, 0.25);
  const shoot = atlas.placement("shoot", 400, 500, 0.25);
  assert.equal(idle.y + idle.h, 500);
  assert.equal(shoot.y + shoot.h, 500);
});

test("character scale is derived once from a reference frame", () => {
  const atlas = new SpriteAtlas();
  atlas.frames.set("reference", { w: 50, h: 400, anchorX: 0, anchorY: -400 });
  assert.equal(atlas.characterScale("reference", 80), 0.2);
});
