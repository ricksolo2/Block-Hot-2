import { CAMERA, VIEW } from "../config/tuning.js";
import { clamp, damp } from "./math.js";

export class Camera {
  constructor(levelWidth, levelHeight) {
    this.w = VIEW.width;
    this.h = VIEW.height;
    this.levelWidth = levelWidth;
    this.levelHeight = levelHeight;
    this.x = 0;
    this.y = 0;
    this.lookAhead = 0;
    this.landingOffset = 0;
    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.renderX = 0;
    this.renderY = 0;
  }

  snap(target) {
    const desired = this.getDesiredPosition(target);
    this.x = desired.x;
    this.y = desired.y;
    this.updateRenderPosition();
  }

  update(dt, target) {
    const targetLook = Math.abs(target.vx) > 20
      ? Math.sign(target.vx) * CAMERA.lookAhead
      : 0;
    this.lookAhead = damp(this.lookAhead, targetLook, 5.5, dt);

    const desired = this.getDesiredPosition(target);
    const screenX = target.x + target.w * 0.5 - this.x;
    const screenY = target.y + target.h * 0.5 - this.y;
    const deadLeft = this.w * 0.5 - CAMERA.deadZoneX;
    const deadRight = this.w * 0.5 + CAMERA.deadZoneX;
    const deadTop = this.h * 0.5 - CAMERA.deadZoneY;
    const deadBottom = this.h * 0.5 + CAMERA.deadZoneY;

    let targetX = this.x;
    if (screenX < deadLeft) targetX -= deadLeft - screenX;
    if (screenX > deadRight) targetX += screenX - deadRight;
    targetX = damp(targetX, desired.x, 2.2, dt);

    let targetY = this.y;
    if (screenY < deadTop) targetY -= deadTop - screenY;
    if (screenY > deadBottom) targetY += screenY - deadBottom;
    const verticalFollow = target.onGround
      ? CAMERA.groundedFollow
      : CAMERA.airborneFollow;

    this.x = damp(this.x, this.clampX(targetX), 8.5, dt);
    this.y = damp(this.y, this.clampY(targetY), verticalFollow, dt);
    this.landingOffset = damp(this.landingOffset, 0, CAMERA.landingRecovery, dt);

    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shakeTime <= 0) this.shakeStrength = 0;
    this.updateRenderPosition();
  }

  landed(speed) {
    if (speed < 380) return;
    this.landingOffset = Math.min(CAMERA.landingKick, speed * 0.022);
  }

  shake(strength = 5, duration = 0.12) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  getDesiredPosition(target) {
    const targetScreenY = target.onGround
      ? this.h * CAMERA.groundedScreenY
      : this.h * CAMERA.airborneScreenY;
    return {
      x: this.clampX(target.x + target.w * 0.5 + this.lookAhead - this.w * 0.5),
      y: this.clampY(target.y + target.h - targetScreenY),
    };
  }

  clampX(value) {
    if (this.levelWidth <= this.w) return (this.levelWidth - this.w) * 0.5;
    return clamp(value, 0, this.levelWidth - this.w);
  }

  clampY(value) {
    if (this.levelHeight <= this.h) return (this.levelHeight - this.h) * 0.5;
    return clamp(value, 0, this.levelHeight - this.h);
  }

  updateRenderPosition() {
    const shakeX = this.shakeStrength ? (Math.random() * 2 - 1) * this.shakeStrength : 0;
    const shakeY = this.shakeStrength ? (Math.random() * 2 - 1) * this.shakeStrength : 0;
    this.renderX = Math.round(this.x + shakeX);
    this.renderY = Math.round(this.y + this.landingOffset + shakeY);
  }
}
