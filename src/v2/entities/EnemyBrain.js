import { centerX, centerY } from "../core/math.js";

export const BRAIN_STATES = Object.freeze({
  HIDDEN: "hidden",
  PATROL: "patrol",
  ALERT: "alert",
  CHASE: "chase",
  TELEGRAPH: "telegraph",
  ATTACK: "attack",
  RECOVER: "recover",
  STUNNED: "stunned",
  NEUTRALIZED: "neutralized",
});

export class EnemyBrain {
  constructor(enemy) {
    this.state = enemy.type === "snake" && enemy.ambush
      ? BRAIN_STATES.HIDDEN
      : BRAIN_STATES.PATROL;
    this.timer = 0;
    this.facing = enemy.facing;
    this.lostSightTimer = 0;
    this.shotFired = false;
  }

  update(enemy, game, dt) {
    if (enemy.hp <= 0) {
      this.enter(BRAIN_STATES.NEUTRALIZED);
      enemy.vx = 0;
      return;
    }

    if (enemy.stunTimer > 0) {
      this.state = BRAIN_STATES.STUNNED;
      enemy.vx *= Math.max(0, 1 - 9 * dt);
      return;
    }
    if (this.state === BRAIN_STATES.STUNNED) this.enter(BRAIN_STATES.ALERT, 0.12);

    const player = game.player;
    const dx = centerX(player) - centerX(enemy);
    const dy = centerY(player) - centerY(enemy);
    const distance = Math.hypot(dx, dy);
    const direction = Math.sign(dx) || this.facing || 1;
    const canSee =
      distance <= enemy.config.visionRange &&
      Math.abs(dy) < 150 &&
      game.level.lineOfSight(centerX(enemy), centerY(enemy), centerX(player), centerY(player));

    if (canSee) {
      this.lostSightTimer = 0;
      this.facing = direction;
      enemy.facing = direction;
    } else {
      this.lostSightTimer += dt;
    }

    this.timer = Math.max(0, this.timer - dt);
    switch (this.state) {
      case BRAIN_STATES.HIDDEN:
        enemy.vx = 0;
        if (distance < 150) this.enter(BRAIN_STATES.TELEGRAPH, enemy.config.telegraph);
        break;
      case BRAIN_STATES.PATROL:
        this.patrol(enemy, game);
        if (canSee) this.enter(BRAIN_STATES.ALERT, 0.18);
        break;
      case BRAIN_STATES.ALERT:
        enemy.vx = 0;
        if (this.timer <= 0) this.enter(BRAIN_STATES.CHASE);
        break;
      case BRAIN_STATES.CHASE:
        this.chase(enemy, game, distance, dx, canSee);
        break;
      case BRAIN_STATES.TELEGRAPH:
        enemy.vx = 0;
        if (this.timer <= 0) this.beginAttack(enemy, game);
        break;
      case BRAIN_STATES.ATTACK:
        if (enemy.config.ranged) {
          enemy.vx = 0;
        } else {
          enemy.vx = this.facing * enemy.config.attackSpeed;
        }
        if (this.timer <= 0) this.enter(BRAIN_STATES.RECOVER, enemy.config.recovery);
        break;
      case BRAIN_STATES.RECOVER:
        enemy.vx *= Math.max(0, 1 - 12 * dt);
        if (this.timer <= 0) this.enter(canSee ? BRAIN_STATES.CHASE : BRAIN_STATES.PATROL);
        break;
      default:
        break;
    }
  }

  patrol(enemy, game) {
    const range = enemy.patrolRange || 130;
    if (Math.abs(enemy.x - enemy.homeX) > range) enemy.patrolDirection *= -1;
    if (!game.level.hasGroundAhead(enemy, enemy.patrolDirection, 12)) {
      enemy.patrolDirection *= -1;
    }
    enemy.facing = enemy.patrolDirection;
    this.facing = enemy.patrolDirection;
    enemy.vx = enemy.patrolDirection * enemy.config.patrolSpeed;
  }

  chase(enemy, game, distance, dx, canSee) {
    if (!canSee && this.lostSightTimer > 1.4) {
      this.enter(BRAIN_STATES.PATROL);
      return;
    }

    const verticalGap = Math.abs(centerY(game.player) - centerY(enemy));
    const inAttackRange = distance <= enemy.config.attackRange && verticalGap < 105;
    const rangedSpacing = enemy.config.ranged && Math.abs(dx) > 155;
    if (inAttackRange && (!enemy.config.ranged || rangedSpacing)) {
      this.enter(BRAIN_STATES.TELEGRAPH, enemy.config.telegraph);
      return;
    }

    if (!game.level.hasGroundAhead(enemy, this.facing, 10)) {
      enemy.vx = 0;
      return;
    }
    enemy.vx = this.facing * enemy.config.chaseSpeed;
  }

  beginAttack(enemy, game) {
    this.shotFired = false;
    if (enemy.config.ranged) {
      game.spawnEnemyProjectile(enemy, this.facing);
      this.shotFired = true;
      this.enter(BRAIN_STATES.RECOVER, enemy.config.recovery);
      return;
    }

    if (enemy.type === "ninja" && enemy.onGround) enemy.vy = -260;
    game.audio.play(enemy.type === "snake" ? "snake" : "ninja", 0.35);
    this.enter(BRAIN_STATES.ATTACK, enemy.config.attackDuration);
  }

  stun(duration) {
    this.enter(BRAIN_STATES.STUNNED, duration);
  }

  enter(state, duration = 0) {
    this.state = state;
    this.timer = duration;
  }
}
