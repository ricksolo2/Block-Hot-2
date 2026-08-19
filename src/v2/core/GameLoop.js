import { LOOP } from "../config/tuning.js";

export class GameLoop {
  constructor(update, render) {
    this.update = update;
    this.render = render;
    this.running = false;
    this.accumulator = 0;
    this.lastTime = 0;
    this.frame = this.frame.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
  }

  frame(now) {
    if (!this.running) return;
    const elapsed = Math.min((now - this.lastTime) / 1000, LOOP.maxFrameTime);
    this.lastTime = now;
    this.accumulator += elapsed;

    let updates = 0;
    while (this.accumulator >= LOOP.fixedStep && updates < LOOP.maxUpdates) {
      this.update(LOOP.fixedStep);
      this.accumulator -= LOOP.fixedStep;
      updates += 1;
    }

    if (updates === LOOP.maxUpdates) this.accumulator = 0;
    this.render(this.accumulator / LOOP.fixedStep);
    requestAnimationFrame(this.frame);
  }
}
