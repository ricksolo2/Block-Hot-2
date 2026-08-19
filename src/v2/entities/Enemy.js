import { ENEMY_ARCHETYPES, PHYSICS } from "../config/tuning.js";
import { clamp } from "../core/math.js";
import { BRAIN_STATES, EnemyBrain } from "./EnemyBrain.js";

export class Enemy {
  constructor(spawn) {
    this.type = spawn.type;
    this.config = ENEMY_ARCHETYPES[this.type] || ENEMY_ARCHETYPES.ninja;
    this.w = this.config.width;
    this.h = this.config.height;
    this.x = spawn.x;
    this.y = spawn.y;
    this.homeX = spawn.x;
    this.homeY = spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = spawn.facing || -1;
    this.patrolDirection = spawn.patrolDirection || this.facing;
    this.patrolRange = spawn.patrolRange || 140;
    this.ambush = !!spawn.ambush;
    this.hp = this.config.hp;
    this.maxHp = this.config.hp;
    this.onGround = false;
    this.onPlatform = false;
    this.dropThrough = false;
    this.touchingLeft = false;
    this.touchingRight = false;
    this.stunTimer = 0;
    this.flashTimer = 0;
    this.deathTimer = 0;
    this.animationTime = Math.random();
    this.contactCooldown = 0;
    this.brain = new EnemyBrain(this);
  }

  update(dt, game) {
    this.animationTime += dt;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.contactCooldown = Math.max(0, this.contactCooldown - dt);
    if (this.hp <= 0) {
      this.deathTimer = Math.max(0, this.deathTimer - dt);
      this.vx = 0;
      return;
    }

    this.brain.update(this, game, dt);
    this.vy = clamp(this.vy + PHYSICS.gravity * dt, -Infinity, PHYSICS.maxFallSpeed);
    game.level.moveBody(this, dt, true);
    if (this.touchingLeft || this.touchingRight) this.patrolDirection *= -1;

    if (this.y > game.level.worldHeight + 180) {
      this.x = this.homeX;
      this.y = this.homeY;
      this.vx = 0;
      this.vy = 0;
    }
  }

  takeHit(projectile) {
    if (this.hp <= 0) return { hit: false, neutralized: false };
    this.hp = Math.max(0, this.hp - projectile.damage);
    this.flashTimer = 0.12;
    this.vx = projectile.direction * 170;
    this.vy = -120;
    const neutralized = this.hp <= 0;
    if (neutralized) {
      this.deathTimer = 0.35;
      this.brain.enter(BRAIN_STATES.NEUTRALIZED);
    } else {
      this.stunTimer = 0.26;
      this.brain.stun(this.stunTimer);
    }
    return { hit: true, neutralized };
  }

  spritePose() {
    if (this.type === "cop") return { key: "police_character", flip: this.facing > 0 };
    if (this.type === "snake") return { key: "snake_in_grass", flip: this.facing < 0 };
    return { key: "ninja_attacker", flip: this.facing > 0 };
  }
}
