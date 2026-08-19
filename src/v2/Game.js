import { COMBAT, COLORS, PLAYER } from "./config/tuning.js";
import { Camera } from "./core/Camera.js";
import { rectsOverlap } from "./core/math.js";
import { Enemy } from "./entities/Enemy.js";
import { BRAIN_STATES } from "./entities/EnemyBrain.js";
import { Player } from "./entities/Player.js";
import { Projectile } from "./entities/Projectile.js";
import { Effects } from "./render/Effects.js";

export class Game {
  constructor(level, input, audio) {
    this.level = level;
    this.input = input;
    this.audio = audio;
    this.effects = new Effects();
    this.camera = new Camera(level.worldWidth, level.worldHeight);
    this.state = "menu";
    this.time = 0;
    this.restart(false);
  }

  restart(startPlaying = true) {
    for (const coin of this.level.coins) coin.collected = false;
    for (const safehouse of this.level.safehouses) safehouse.activated = false;
    for (const pickup of this.level.pickups) pickup.collected = false;

    this.player = new Player(this.placePlayer(this.level.playerSpawn));
    this.enemies = this.level.enemySpawns.map((spawn) =>
      new Enemy(this.placeEnemy(spawn))
    );
    this.projectiles = [];
    this.effects.particles = [];
    this.coins = 0;
    this.score = 0;
    this.neutralized = 0;
    this.heat = 0;
    this.heatStars = 0;
    this.checkpoint = { ...this.player.spawn };
    this.zone = this.level.currentZone(this.player.x);
    this.zoneCardTimer = 3;
    this.camera.snap(this.player);
    if (startPlaying) this.state = "playing";
  }

  update(dt) {
    this.time += dt;
    if (this.input.consume("confirm")) {
      if (this.state === "menu") {
        this.state = "playing";
        this.audio.unlock();
      } else if (this.state === "complete" || this.state === "gameover") {
        this.restart(true);
        this.audio.unlock();
      }
    }

    if (this.input.consume("pause") && (this.state === "playing" || this.state === "paused")) {
      this.state = this.state === "playing" ? "paused" : "playing";
    }
    if (this.state !== "playing") return;

    this.zoneCardTimer = Math.max(0, this.zoneCardTimer - dt);
    const nextZone = this.level.currentZone(this.player.x);
    if (nextZone && nextZone !== this.zone) {
      this.zone = nextZone;
      this.zoneCardTimer = 3;
    }

    const playerEvents = this.player.update(dt, this.input, this.level);
    this.handlePlayerEvents(playerEvents);
    for (const enemy of this.enemies) enemy.update(dt, this);
    for (const projectile of this.projectiles) projectile.update(dt, this.level);
    this.resolveCombat();
    this.resolveCollectibles();
    this.resolveEnvironment();
    this.effects.update(dt);
    this.projectiles = this.projectiles.filter((projectile) => !projectile.dead);

    this.heat = Math.max(0, this.heat - dt * 0.2);
    this.heatStars = this.getHeatStars();
    this.camera.update(dt, this.player);
    if (this.player.health <= 0) this.state = "gameover";
  }

  handlePlayerEvents(events) {
    for (const event of events) {
      if (event.type === "shoot") {
        this.projectiles.push(
          new Projectile(event.shot.x, event.shot.y, event.shot.direction, false)
        );
        this.audio.play("shoot", 0.34);
        this.effects.dust(event.shot.x, event.shot.y, -event.shot.direction);
      } else if (event.type === "landed") {
        this.camera.landed(event.speed);
        if (event.speed > 520) this.effects.dust(this.player.x + this.player.w * 0.5, this.player.y + this.player.h);
      } else if (event.type === "dash") {
        this.effects.dust(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, this.player.facing);
      } else if (event.type === "jump" && event.double) {
        this.effects.burst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h, {
          count: 8,
          color: COLORS.blue,
          speed: 130,
        });
      }
    }
  }

  resolveCombat() {
    for (const projectile of this.projectiles) {
      if (projectile.dead) continue;
      if (projectile.enemy) {
        if (rectsOverlap(projectile, this.player)) {
          projectile.dead = true;
          this.damagePlayer(1, projectile.x);
        }
        continue;
      }

      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || !rectsOverlap(projectile, enemy)) continue;
        projectile.dead = true;
        const result = enemy.takeHit(projectile);
        if (!result.hit) break;
        this.effects.burst(projectile.x, projectile.y, {
          count: result.neutralized ? 16 : 7,
          color: result.neutralized ? COLORS.gold : COLORS.blue,
          speed: result.neutralized ? 300 : 170,
        });
        this.camera.shake(result.neutralized ? 7 : 3, 0.1);
        if (result.neutralized) this.onEnemyNeutralized(enemy);
        break;
      }
    }

    for (const enemy of this.enemies) {
      if (
        enemy.hp <= 0 ||
        enemy.contactCooldown > 0 ||
        enemy.brain.state !== BRAIN_STATES.ATTACK ||
        !rectsOverlap(enemy, this.player)
      ) {
        continue;
      }
      enemy.contactCooldown = 0.8;
      this.damagePlayer(enemy.config.contactDamage, enemy.x + enemy.w * 0.5);
    }
  }

  resolveCollectibles() {
    for (const coin of this.level.coins) {
      if (coin.collected) continue;
      const pickupBox = { x: coin.x - coin.r, y: coin.y - coin.r, w: coin.r * 2, h: coin.r * 2 };
      if (!rectsOverlap(this.player, pickupBox)) continue;
      coin.collected = true;
      this.coins += 1;
      this.score += 100;
      this.audio.play("coin", 0.38);
      this.effects.burst(coin.x, coin.y, { count: 10, color: COLORS.gold, speed: 180 });
    }

    for (const pickup of this.level.pickups) {
      if (pickup.collected) continue;
      const pickupBox = { x: pickup.x - 22, y: pickup.y - 22, w: 44, h: 44 };
      if (!rectsOverlap(this.player, pickupBox)) continue;
      pickup.collected = true;
      if (pickup.type === "health") this.player.heal(2);
      else this.player.ammo = this.player.maxAmmo;
      this.effects.burst(pickup.x, pickup.y, { count: 14, color: COLORS.green, speed: 210 });
    }

    for (const safehouse of this.level.safehouses) {
      const trigger = {
        x: safehouse.x - 8,
        y: safehouse.y - PLAYER.height,
        w: safehouse.w + 16,
        h: safehouse.h + PLAYER.height,
      };
      if (safehouse.activated || !rectsOverlap(this.player, trigger)) continue;
      safehouse.activated = true;
      this.player.heal(1);
      this.heat = Math.max(0, this.heat - 18);
      this.checkpoint = {
        x: safehouse.x + safehouse.w * 0.5 - PLAYER.width * 0.5,
        y: safehouse.y - PLAYER.height,
      };
      this.effects.burst(this.player.x + this.player.w * 0.5, this.player.y, {
        count: 18,
        color: COLORS.green,
        speed: 220,
      });
    }
  }

  resolveEnvironment() {
    if (this.level.touchesHazard(this.player)) {
      this.damagePlayer(1, this.player.x - 20, { hazard: true });
    }

    if (this.player.y > this.level.worldHeight + 150) {
      this.damagePlayer(1, this.player.x, { hazard: true });
      if (this.player.health > 0) {
        this.player.x = this.checkpoint.x;
        this.player.y = this.checkpoint.y;
        this.player.vx = 0;
        this.player.vy = 0;
        this.camera.snap(this.player);
      }
    }

    if (this.level.overlapsExit(this.player) && this.coins >= this.level.minCoinsToExit) {
      this.state = "complete";
      this.audio.play("coin", 0.6);
    }
  }

  damagePlayer(amount, sourceX, options = {}) {
    const result = this.player.damage(amount, sourceX, options);
    if (!result) return;
    if (result === "blocked") {
      this.camera.shake(3, 0.06);
      this.effects.burst(this.player.x + this.player.w * 0.5, this.player.y + 18, {
        count: 6,
        color: COLORS.blue,
        speed: 120,
      });
      return;
    }
    this.audio.play("hit", 0.42);
    this.camera.shake(10, 0.2);
    this.effects.burst(this.player.x + this.player.w * 0.5, this.player.y + 24, {
      count: 12,
      color: COLORS.hot,
      speed: 230,
    });
  }

  onEnemyNeutralized(enemy) {
    this.neutralized += 1;
    this.score += enemy.type === "cop" ? 500 : 300;
    if (enemy.type === "cop") {
      this.heat += 9;
      this.audio.play("siren", 0.2);
    }
  }

  spawnEnemyProjectile(enemy, direction) {
    const x = direction > 0 ? enemy.x + enemy.w + 5 : enemy.x - 18;
    const y = enemy.y + 27;
    this.projectiles.push(new Projectile(x, y, direction, true));
    this.audio.play("shoot", 0.24);
  }

  getHeatStars() {
    let stars = 0;
    for (const threshold of COMBAT.heatThresholds) {
      if (this.heat >= threshold) stars += 1;
    }
    return Math.min(COMBAT.maxHeatStars, stars);
  }

  placePlayer(spawn) {
    return {
      x: spawn.x + (this.level.tileSize - PLAYER.width) * 0.5,
      y: spawn.y + this.level.tileSize - PLAYER.height,
    };
  }

  placeEnemy(spawn) {
    const config = this.enemyConfig(spawn.type);
    const standsOnSpawnTile = spawn.type === "snake" && spawn.ambush;
    return {
      ...spawn,
      x: spawn.x + (this.level.tileSize - config.width) * 0.5,
      y: standsOnSpawnTile
        ? spawn.y - config.height
        : spawn.y + this.level.tileSize - config.height,
    };
  }

  enemyConfig(type) {
    const fallback = { width: 42, height: 72 };
    if (type === "snake") return { width: 50, height: 30 };
    if (type === "cop") return { width: 42, height: 74 };
    return fallback;
  }
}
