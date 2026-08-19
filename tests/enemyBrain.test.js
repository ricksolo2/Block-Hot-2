import assert from "node:assert/strict";
import test from "node:test";
import { Enemy } from "../src/v2/entities/Enemy.js";
import { BRAIN_STATES } from "../src/v2/entities/EnemyBrain.js";

test("a cop exposes alert and telegraph states before firing", () => {
  const enemy = new Enemy({ type: "cop", x: 100, y: 100, facing: 1 });
  enemy.onGround = true;
  let shots = 0;
  const game = {
    player: { x: 340, y: 100, w: 38, h: 76 },
    level: {
      lineOfSight: () => true,
      hasGroundAhead: () => true,
    },
    spawnEnemyProjectile: () => { shots += 1; },
    audio: { play: () => {} },
  };

  enemy.brain.update(enemy, game, 0.01);
  assert.equal(enemy.brain.state, BRAIN_STATES.ALERT);
  enemy.brain.update(enemy, game, 0.2);
  assert.equal(enemy.brain.state, BRAIN_STATES.CHASE);
  enemy.brain.update(enemy, game, 0.01);
  assert.equal(enemy.brain.state, BRAIN_STATES.TELEGRAPH);
  assert.equal(shots, 0);
  enemy.brain.update(enemy, game, 0.6);
  assert.equal(enemy.brain.state, BRAIN_STATES.RECOVER);
  assert.equal(shots, 1);
});
