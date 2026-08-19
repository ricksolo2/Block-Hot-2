import assert from "node:assert/strict";
import test from "node:test";
import { Player } from "../src/v2/entities/Player.js";

test("stationary block absorbs a one-point non-hazard hit", () => {
  const player = new Player({ x: 0, y: 0 });
  player.blocking = true;
  const result = player.damage(1, 100);
  assert.equal(result, "blocked");
  assert.equal(player.health, player.maxHealth);
});

test("hazards bypass block", () => {
  const player = new Player({ x: 0, y: 0 });
  player.blocking = true;
  const result = player.damage(1, 100, { hazard: true });
  assert.equal(result, "damaged");
  assert.equal(player.health, player.maxHealth - 1);
});
