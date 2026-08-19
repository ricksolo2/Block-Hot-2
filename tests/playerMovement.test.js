import assert from "node:assert/strict";
import test from "node:test";
import { PLAYER } from "../src/v2/config/tuning.js";
import { Level } from "../src/v2/core/Level.js";
import { Player } from "../src/v2/entities/Player.js";

const STEP = 1 / 120;

class TestInput {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
  }

  held(action) {
    return this.down.has(action);
  }

  consume(action) {
    if (!this.pressed.has(action)) return false;
    this.pressed.delete(action);
    return true;
  }

  consumeRelease(action) {
    if (!this.released.has(action)) return false;
    this.released.delete(action);
    return true;
  }
}

function movementLevel() {
  const width = 40;
  return new Level({
    tileSize: 32,
    tiles: [
      ".".repeat(width),
      ".".repeat(width),
      ".".repeat(width),
      ".".repeat(width),
      ".".repeat(width),
      ".".repeat(width),
      ".".repeat(width),
      "#".repeat(width),
    ],
    spawns: { player: { tx: 2, ty: 6 } },
    exit: { tx: 38, ty: 6 },
  });
}

test("scaled V1 movement reaches its cap and produces a held-jump arc", () => {
  const level = movementLevel();
  const player = new Player({ x: 64, y: 224 - PLAYER.height });
  const input = new TestInput();
  player.onGround = true;
  input.down.add("right");
  for (let i = 0; i < 120; i += 1) player.update(STEP, input, level);
  assert.ok(Math.abs(player.vx - PLAYER.runSpeed) < 0.001);

  input.down.delete("right");
  input.down.add("jump");
  input.pressed.add("jump");
  let highestY = player.y;
  for (let i = 0; i < 24; i += 1) {
    player.update(STEP, input, level);
    highestY = Math.min(highestY, player.y);
  }
  input.down.delete("jump");
  for (let i = 0; i < 180; i += 1) {
    player.update(STEP, input, level);
    highestY = Math.min(highestY, player.y);
  }
  assert.ok(highestY < 80, `held jump only reached y=${highestY}`);
  assert.equal(player.onGround, true);
});

test("stationary dash input enters the V1 block stance", () => {
  const level = movementLevel();
  const player = new Player({ x: 64, y: 224 - PLAYER.height });
  const input = new TestInput();
  player.onGround = true;
  input.down.add("dash");
  input.pressed.add("dash");
  player.update(STEP, input, level);
  assert.equal(player.blocking, true);
  assert.equal(player.dashTimer, 0);
});
