import { COMBAT } from "../config/tuning.js";

export class Projectile {
  constructor(x, y, direction, enemy = false) {
    this.x = x;
    this.y = y;
    this.w = enemy ? 13 : 15;
    this.h = enemy ? 7 : 6;
    this.direction = direction;
    this.vx = direction * (enemy ? COMBAT.enemyShotSpeed : COMBAT.projectileSpeed);
    this.life = enemy ? COMBAT.enemyShotLife : COMBAT.projectileLife;
    this.damage = COMBAT.projectileDamage;
    this.enemy = enemy;
    this.dead = false;
  }

  update(dt, level) {
    this.life -= dt;
    this.x += this.vx * dt;
    if (this.life <= 0) this.dead = true;
    const tx = Math.floor((this.x + this.w * 0.5) / level.tileSize);
    const ty = Math.floor((this.y + this.h * 0.5) / level.tileSize);
    if (level.isSolid(level.getTile(tx, ty))) this.dead = true;
  }
}
