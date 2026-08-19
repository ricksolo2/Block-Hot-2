import assert from "node:assert/strict";
import test from "node:test";
import { Camera } from "../src/v2/core/Camera.js";

test("camera stays inside a world larger than the viewport", () => {
  const camera = new Camera(3000, 1200);
  const target = { x: 2800, y: 1000, w: 40, h: 76, vx: 300, onGround: true };
  camera.snap(target);
  assert.ok(camera.x >= 0 && camera.x <= 1720);
  assert.ok(camera.y >= 0 && camera.y <= 480);
});

test("camera centers worlds smaller than the viewport", () => {
  const camera = new Camera(900, 500);
  assert.equal(camera.clampX(100), -190);
  assert.equal(camera.clampY(100), -110);
});

test("landing response is reserved for meaningful falls", () => {
  const camera = new Camera(2000, 900);
  camera.landed(200);
  assert.equal(camera.landingOffset, 0);
  camera.landed(700);
  assert.ok(camera.landingOffset > 0);
});
