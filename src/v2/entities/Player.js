import { PHYSICS, PLAYER } from "../config/tuning.js";
import { approach, clamp } from "../core/math.js";

export const PLAYER_STATES = Object.freeze({
  IDLE: "idle",
  RUN: "run",
  JUMP: "jump",
  FALL: "fall",
  DASH: "dash",
  SHOOT: "shoot",
  HURT: "hurt",
  DEAD: "dead",
});

export class Player {
  constructor(spawn) {
    this.w = PLAYER.width;
    this.h = PLAYER.height;
    this.spawn = { ...spawn };
    this.maxHealth = PLAYER.maxHealth;
    this.maxAmmo = PLAYER.maxAmmo;
    this.reset(spawn);
  }

  reset(spawn = this.spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.onGround = false;
    this.onPlatform = false;
    this.touchingLeft = false;
    this.touchingRight = false;
    this.wallSliding = false;
    this.dropThrough = false;
    this.health = this.maxHealth;
    this.ammo = this.maxAmmo;
    this.state = PLAYER_STATES.IDLE;
    this.animationTime = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpHoldTimer = 0;
    this.airJumps = 1;
    this.airDashAvailable = true;
    this.dashTimer = 0;
    this.dashDirection = 1;
    this.dashCooldown = 0;
    this.shootCooldown = 0;
    this.shootPoseTimer = 0;
    this.reloadTimer = 0;
    this.invulnerabilityTimer = 0;
    this.hurtTimer = 0;
    this.dropTimer = 0;
    this.blocking = false;
    this.pendingShot = null;
  }

  update(dt, input, level) {
    const events = [];
    this.animationTime += dt;
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.shootPoseTimer = Math.max(0, this.shootPoseTimer - dt);
    this.invulnerabilityTimer = Math.max(0, this.invulnerabilityTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.dropTimer = Math.max(0, this.dropTimer - dt);
    this.dropThrough = this.dropTimer > 0;

    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt);
      if (this.reloadTimer === 0) {
        this.ammo = this.maxAmmo;
        events.push({ type: "reloaded" });
      }
    }

    if (this.health <= 0) {
      this.state = PLAYER_STATES.DEAD;
      this.vx = approach(this.vx, 0, PLAYER.groundFriction * dt);
      this.applyGravity(dt);
      level.moveBody(this, dt);
      return events;
    }

    const wasGrounded = this.onGround;
    if (this.onGround) {
      this.coyoteTimer = PLAYER.coyoteTime;
      this.airJumps = 1;
      this.airDashAvailable = true;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const jumpPressed = input.consume("jump");
    const dashPressed = input.consume("dash");
    if (jumpPressed) this.jumpBufferTimer = PLAYER.jumpBuffer;
    else this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (input.consume("reload") && this.ammo < this.maxAmmo) this.startReload();

    const moveAxis = Number(input.held("right")) - Number(input.held("left"));
    this.wallSliding =
      !this.onGround &&
      this.vy > 0 &&
      ((this.touchingLeft && input.held("left")) ||
        (this.touchingRight && input.held("right")));
    this.blocking =
      (input.held("down") || (input.held("dash") && moveAxis === 0)) &&
      this.onGround &&
      this.dashTimer <= 0;

    if (this.blocking) {
      this.vx = 0;
      this.jumpBufferTimer = 0;
      this.jumpHoldTimer = 0;
      this.wallSliding = false;
      this.applyGravity(dt);
      level.moveBody(this, dt, true);
      this.updateState(moveAxis);
      return events;
    }

    if (moveAxis !== 0) this.facing = moveAxis;

    if (
      dashPressed &&
      this.dashCooldown <= 0 &&
      this.hurtTimer <= 0 &&
      (this.onGround || this.airDashAvailable)
    ) {
      this.dashTimer = PLAYER.dashDuration;
      this.dashCooldown = PLAYER.dashCooldown;
      this.dashDirection = moveAxis || this.facing;
      this.vx = this.dashDirection * PLAYER.dashSpeed;
      this.vy = 0;
      if (!this.onGround) this.airDashAvailable = false;
      events.push({ type: "dash" });
    }

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.vx = this.dashDirection * PLAYER.dashSpeed;
      this.vy = 0;
    } else {
      const acceleration = this.onGround
        ? PLAYER.groundAcceleration
        : PLAYER.airAcceleration;
      const targetSpeed = moveAxis === 0 ? 0 : moveAxis * PLAYER.runSpeed;
      const rate = moveAxis !== 0
        ? acceleration
        : this.onGround
          ? PLAYER.groundFriction
          : PLAYER.airFriction;
      this.vx = approach(this.vx, targetSpeed, rate * dt);
      this.tryJump(input, events);
      if (
        input.held("jump") &&
        this.vy < 0 &&
        this.jumpHoldTimer < PLAYER.jumpHoldTime
      ) {
        this.vy -= PLAYER.jumpHoldBoost * dt;
        this.jumpHoldTimer += dt;
      }
      this.applyGravity(dt);
    }

    this.tryShoot(input, events);
    const landingSpeed = this.vy;
    level.moveBody(this, dt, true);
    if (!wasGrounded && this.onGround && landingSpeed > 0) {
      events.push({ type: "landed", speed: landingSpeed });
    }
    if (this.onGround) {
      this.airJumps = 1;
      this.airDashAvailable = true;
      this.coyoteTimer = PLAYER.coyoteTime;
    }

    this.updateState(moveAxis);
    return events;
  }

  tryJump(input, events) {
    if (this.jumpBufferTimer <= 0) return;

    if (input.held("down") && this.onPlatform) {
      this.dropTimer = 0.18;
      this.y += 4;
      this.jumpBufferTimer = 0;
      return;
    }

    if (this.coyoteTimer > 0) {
      this.vy = -PLAYER.jumpSpeed;
      this.jumpHoldTimer = 0;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.onGround = false;
      events.push({ type: "jump", double: false });
      return;
    }

    const wallDirection = this.wallSliding
      ? this.touchingLeft
        ? -1
        : this.touchingRight
          ? 1
          : 0
      : 0;
    if (wallDirection !== 0) {
      this.vy = -PLAYER.jumpSpeed;
      this.vx = -wallDirection * PLAYER.wallKickSpeed;
      this.jumpHoldTimer = 0;
      this.jumpBufferTimer = 0;
      this.wallSliding = false;
      events.push({ type: "jump", double: false, wall: true });
    } else if (this.airJumps > 0) {
      this.vy = -PLAYER.doubleJumpSpeed;
      this.jumpHoldTimer = 0;
      this.airJumps -= 1;
      this.jumpBufferTimer = 0;
      events.push({ type: "jump", double: true });
    }
  }

  tryShoot(input, events) {
    const wantsShot = input.consume("shoot");
    if (!wantsShot || this.shootCooldown > 0 || this.reloadTimer > 0) return;
    if (this.ammo <= 0) {
      this.startReload();
      return;
    }

    this.ammo -= 1;
    this.shootCooldown = PLAYER.shootCooldown;
    this.shootPoseTimer = 0.14;
    const shot = {
      x: this.facing > 0 ? this.x + this.w + 5 : this.x - 15,
      y: this.y + 12,
      direction: this.facing,
    };
    this.pendingShot = shot;
    events.push({ type: "shoot", shot });
    if (this.ammo === 0) this.startReload();
  }

  startReload() {
    if (this.reloadTimer > 0 || this.ammo === this.maxAmmo) return;
    this.reloadTimer = PLAYER.reloadDuration;
  }

  applyGravity(dt) {
    if (this.wallSliding) {
      this.vy = Math.min(
        PLAYER.wallSlideSpeed,
        this.vy + PHYSICS.gravity * dt * 0.3
      );
      return;
    }
    this.vy = clamp(this.vy + PHYSICS.gravity * dt, -Infinity, PHYSICS.maxFallSpeed);
  }

  damage(amount, sourceX, options = {}) {
    if (this.invulnerabilityTimer > 0 || this.health <= 0) return false;
    if (this.blocking && !options.hazard) {
      this.invulnerabilityTimer = 0.3;
      this.vx = (this.x + this.w * 0.5 < sourceX ? -1 : 1) * 80;
      return "blocked";
    }
    this.health = Math.max(0, this.health - amount);
    this.invulnerabilityTimer = PLAYER.invulnerability;
    this.hurtTimer = 0.36;
    this.vx = (this.x + this.w * 0.5 < sourceX ? -1 : 1) * 320;
    this.vy = -400;
    this.state = this.health > 0 ? PLAYER_STATES.HURT : PLAYER_STATES.DEAD;
    return "damaged";
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  updateState(moveAxis) {
    if (this.health <= 0) this.state = PLAYER_STATES.DEAD;
    else if (this.hurtTimer > 0) this.state = PLAYER_STATES.HURT;
    else if (this.dashTimer > 0) this.state = PLAYER_STATES.DASH;
    else if (this.shootPoseTimer > 0) this.state = PLAYER_STATES.SHOOT;
    else if (!this.onGround) this.state = this.vy < 0 ? PLAYER_STATES.JUMP : PLAYER_STATES.FALL;
    else if (moveAxis !== 0 || Math.abs(this.vx) > 28) this.state = PLAYER_STATES.RUN;
    else this.state = PLAYER_STATES.IDLE;
  }

  spritePose() {
    if (this.state === PLAYER_STATES.SHOOT) {
      return { key: "mc_shooting_right", flip: this.facing < 0 };
    }
    if (this.state === PLAYER_STATES.JUMP || this.state === PLAYER_STATES.FALL) {
      return this.facing > 0
        ? { key: "mc_jumping_right", flip: false }
        : { key: "mc_jumping", flip: false };
    }
    if (this.state === PLAYER_STATES.RUN || this.state === PLAYER_STATES.DASH) {
      if (this.facing > 0) return { key: "mc_running_right_1_jpg", flip: false };
      const frame = Math.floor(this.animationTime * 8) % 2;
      return { key: frame ? "mc_running_left_2" : "mc_running_left_1", flip: false };
    }
    return this.facing > 0
      ? { key: "mc_idle_standing_right", flip: false }
      : { key: "mc_idle_standing_left", flip: false };
  }
}
