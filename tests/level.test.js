import assert from "node:assert/strict";
import test from "node:test";
import { Level } from "../src/v2/core/Level.js";

function testLevel(rows) {
  return new Level({
    tileSize: 32,
    tiles: rows,
    spawns: { player: { tx: 1, ty: 1 } },
    exit: { tx: rows[0].length - 1, ty: rows.length - 2 },
  });
}

test("solid tiles stop a falling body at the tile boundary", () => {
  const level = testLevel([
    ".....",
    ".....",
    ".....",
    "#####",
  ]);
  const body = { x: 40, y: 40, w: 24, h: 40, vx: 0, vy: 300, dropThrough: false };
  level.moveBody(body, 0.2);
  assert.equal(body.y, 96 - body.h);
  assert.equal(body.vy, 0);
  assert.equal(body.onGround, true);
});

test("one-way platforms catch falls but allow upward travel", () => {
  const level = testLevel([
    ".....",
    ".....",
    ".---.",
    "#####",
  ]);
  const falling = { x: 40, y: 25, w: 24, h: 30, vx: 0, vy: 100, dropThrough: false };
  level.moveBody(falling, 0.2);
  assert.equal(falling.y, 64 - falling.h);
  assert.equal(falling.onPlatform, true);

  const rising = { x: 40, y: 76, w: 24, h: 30, vx: 0, vy: -100, dropThrough: false };
  level.moveBody(rising, 0.2);
  assert.equal(rising.y, 56);
  assert.equal(rising.onGround, false);
});

test("level constructor rejects ragged tile maps", () => {
  assert.throws(
    () => testLevel(["....", "..."]),
    /same width/
  );
});

test("hazard tiles damage a body standing on their surface", () => {
  const level = testLevel([
    ".....",
    ".....",
    ".....",
    ".!!!.",
  ]);
  const body = { x: 40, y: 56, w: 24, h: 40 };
  assert.equal(level.touchesHazard(body), true);
});

test("tile-authored coins are lifted above their supporting ledge", () => {
  const level = new Level({
    tileSize: 32,
    tiles: ["...", "---", "###"],
    spawns: { player: { tx: 0, ty: 0 } },
    coins: [{ tx: 1, ty: 1 }],
    exit: { tx: 2, ty: 1 },
  });
  assert.ok(level.coins[0].y + level.coins[0].r < 32);
});
