import { BRAIN_STATES } from "../entities/EnemyBrain.js";
import { COLORS, PLAYER, VIEW } from "../config/tuning.js";
import { clamp } from "../core/math.js";

const UI_FONT = '"Arial Black", Impact, sans-serif';
const BODY_FONT = '"Trebuchet MS", sans-serif';

export class Renderer {
  constructor(canvas, ctx, atlas, background) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.atlas = atlas;
    this.background = background;
    this.dpr = 1;
    this.playerScale = atlas.characterScale("mc_idle_standing_right", PLAYER.artHeight);
    this.enemyScales = new Map();
    this.resize();
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, VIEW.dprCap);
    this.canvas.width = Math.round(VIEW.width * this.dpr);
    this.canvas.height = Math.round(VIEW.height * this.dpr);
    this.canvas.style.aspectRatio = `${VIEW.width} / ${VIEW.height}`;
    this.ctx.imageSmoothingEnabled = true;
  }

  render(game) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    this.drawBackground(ctx, game.camera);

    ctx.save();
    ctx.translate(-game.camera.renderX, -game.camera.renderY);
    this.drawLevel(ctx, game);
    this.drawWorldObjects(ctx, game);
    this.drawProjectiles(ctx, game);
    for (const enemy of game.enemies) this.drawEnemy(ctx, enemy);
    this.drawPlayer(ctx, game.player);
    this.drawParticles(ctx, game.effects.particles);
    ctx.restore();

    this.drawHud(ctx, game);
    this.drawOverlay(ctx, game);
  }

  drawBackground(ctx, camera) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    gradient.addColorStop(0, "#131c27");
    gradient.addColorStop(0.6, "#31414a");
    gradient.addColorStop(1, "#d2773d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    if (this.background) {
      const parallax = camera.x * 0.025;
      drawImageCover(ctx, this.background, -parallax, 0, VIEW.width + 90, VIEW.height);
      ctx.fillStyle = "rgba(8, 13, 17, 0.27)";
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }

    const haze = ctx.createLinearGradient(0, VIEW.height * 0.35, 0, VIEW.height);
    haze.addColorStop(0, "rgba(239, 75, 50, 0)");
    haze.addColorStop(1, "rgba(239, 75, 50, 0.16)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  drawLevel(ctx, game) {
    const level = game.level;
    const size = level.tileSize;
    const startX = Math.max(0, Math.floor(game.camera.x / size) - 1);
    const endX = Math.min(level.width - 1, Math.ceil((game.camera.x + VIEW.width) / size) + 1);
    const startY = Math.max(0, Math.floor(game.camera.y / size) - 1);
    const endY = Math.min(level.height - 1, Math.ceil((game.camera.y + VIEW.height) / size) + 1);

    for (let ty = startY; ty <= endY; ty += 1) {
      for (let tx = startX; tx <= endX; tx += 1) {
        const tile = level.getTile(tx, ty);
        if (!tile) continue;
        const x = tx * size;
        const y = ty * size;
        if (tile === 1) this.drawBrick(ctx, x, y, size, tx, ty);
        else if (tile === 2) this.drawPlatform(ctx, x, y, size);
        else if (tile === 3) this.drawHazard(ctx, x, y, size, game.time);
      }
    }
  }

  drawBrick(ctx, x, y, size, tx, ty) {
    ctx.fillStyle = (tx + ty) % 2 ? "#303238" : "#393b40";
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = "#55585e";
    ctx.fillRect(x, y, size, 4);
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fillRect(x, y + size - 3, size, 3);
    ctx.fillRect(x + size - 2, y, 2, size);
    ctx.fillStyle = "rgba(239, 75, 50, 0.2)";
    ctx.fillRect(x + 4, y + 9, size - 9, 2);
  }

  drawPlatform(ctx, x, y, size) {
    ctx.fillStyle = "#17191c";
    ctx.fillRect(x, y + 5, size, 9);
    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(x, y + 2, size, 4);
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.fillRect(x + 3, y + 2, size - 6, 1);
    ctx.fillStyle = "#24272b";
    ctx.fillRect(x + 5, y + 14, 5, 10);
    ctx.fillRect(x + size - 10, y + 14, 5, 10);
  }

  drawHazard(ctx, x, y, size, time) {
    const pulse = 0.55 + Math.sin(time * 8 + x) * 0.2;
    ctx.fillStyle = `rgba(239, 75, 50, ${pulse})`;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = COLORS.gold;
    for (let i = 0; i < size; i += 16) {
      ctx.beginPath();
      ctx.moveTo(x + i, y + size);
      ctx.lineTo(x + i + 8, y);
      ctx.lineTo(x + i + 14, y);
      ctx.lineTo(x + i + 6, y + size);
      ctx.fill();
    }
  }

  drawWorldObjects(ctx, game) {
    for (const safehouse of game.level.safehouses) {
      ctx.fillStyle = safehouse.activated ? "rgba(98, 210, 111, 0.38)" : "rgba(76, 201, 240, 0.24)";
      ctx.fillRect(safehouse.x - 6, safehouse.y - 54, safehouse.w + 12, safehouse.h + 58);
      ctx.strokeStyle = safehouse.activated ? COLORS.green : COLORS.blue;
      ctx.lineWidth = 4;
      ctx.strokeRect(safehouse.x - 6, safehouse.y - 54, safehouse.w + 12, safehouse.h + 58);
      ctx.fillStyle = COLORS.paper;
      ctx.font = `900 13px ${BODY_FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("SAFE", safehouse.x + safehouse.w * 0.5, safehouse.y - 16);
    }

    const exitReady = game.coins >= game.level.minCoinsToExit;
    const exit = game.level.exit;
    ctx.fillStyle = exitReady ? "rgba(98, 210, 111, 0.36)" : "rgba(239, 75, 50, 0.3)";
    ctx.fillRect(exit.x, exit.y, exit.w, exit.h);
    ctx.strokeStyle = exitReady ? COLORS.green : COLORS.hot;
    ctx.lineWidth = 5;
    ctx.strokeRect(exit.x, exit.y, exit.w, exit.h);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `900 14px ${BODY_FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(exitReady ? "EXIT" : `${game.level.minCoinsToExit} COINS`, exit.x + exit.w * 0.5, exit.y - 12);

    for (const coin of game.level.coins) {
      if (coin.collected) continue;
      const bob = Math.sin(game.time * 5 + coin.x * 0.02) * 5;
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.arc(coin.x, coin.y + bob, coin.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff1a6";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#8c5c18";
      ctx.fillRect(coin.x - 2, coin.y - 6 + bob, 4, 12);
    }

    for (const pickup of game.level.pickups) {
      if (pickup.collected) continue;
      const key = pickup.type === "health" ? "health_power_up" : "gun_power_up";
      const frame = this.atlas.get(key);
      const bob = Math.sin(game.time * 4 + pickup.x) * 5;
      if (frame) {
        const height = 46;
        const width = (frame.w / frame.h) * height;
        ctx.drawImage(frame.image, pickup.x - width * 0.5, pickup.y - height * 0.5 + bob, width, height);
      }
    }
  }

  drawProjectiles(ctx, game) {
    for (const projectile of game.projectiles) {
      ctx.shadowBlur = 16;
      ctx.shadowColor = projectile.enemy ? COLORS.hot : COLORS.blue;
      ctx.fillStyle = projectile.enemy ? COLORS.hot : "#d9f7ff";
      ctx.fillRect(projectile.x, projectile.y, projectile.w, projectile.h);
    }
    ctx.shadowBlur = 0;
  }

  drawPlayer(ctx, player) {
    const pulse = player.invulnerabilityTimer > 0 && Math.floor(player.invulnerabilityTimer * 18) % 2;
    if (pulse) return;
    this.drawShadow(ctx, player, 42);
    const pose = player.spritePose();
    const bounce = player.state === "run" ? Math.sin(player.animationTime * 16) * 2 : 0;
    const placement = this.atlas.draw(
      ctx,
      pose.key,
      player.x + player.w * 0.5,
      player.y + player.h + bounce,
      this.playerScale,
      pose.flip
    );
    if (!placement) this.drawFallbackPerson(ctx, player, COLORS.blue);
    if (player.blocking) {
      ctx.strokeStyle = "rgba(76, 201, 240, 0.88)";
      ctx.lineWidth = 6;
      ctx.beginPath();
      const shieldX = player.x + player.w * 0.5 + player.facing * 16;
      ctx.arc(shieldX, player.y + player.h * 0.48, 29, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    }
  }

  drawEnemy(ctx, enemy) {
    if (enemy.hp <= 0 && enemy.deathTimer <= 0) return;
    const hidden = enemy.brain.state === BRAIN_STATES.HIDDEN;
    this.drawShadow(ctx, enemy, enemy.type === "snake" ? 50 : 42);
    const pose = enemy.spritePose();
    const scaleKey = `${enemy.type}:${pose.key}`;
    let scale = this.enemyScales.get(scaleKey);
    if (!scale) {
      scale = this.atlas.characterScale(pose.key, enemy.config.artHeight);
      this.enemyScales.set(scaleKey, scale);
    }

    ctx.save();
    if (hidden) ctx.globalAlpha = 0.52;
    if (enemy.hp <= 0) ctx.globalAlpha = clamp(enemy.deathTimer / 0.35, 0, 1);
    if (enemy.flashTimer > 0) ctx.globalAlpha *= 0.5 + Math.sin(enemy.flashTimer * 90) * 0.3;
    const jitter = enemy.brain.state === BRAIN_STATES.TELEGRAPH
      ? Math.sin(enemy.brain.timer * 75) * 3
      : 0;
    const placement = this.atlas.draw(
      ctx,
      pose.key,
      enemy.x + enemy.w * 0.5 + jitter,
      enemy.y + enemy.h,
      scale,
      pose.flip
    );
    if (!placement) this.drawFallbackPerson(ctx, enemy, COLORS.hot);
    ctx.restore();

    if (enemy.brain.state === BRAIN_STATES.TELEGRAPH) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = `900 22px ${UI_FONT}`;
      ctx.textAlign = "center";
      ctx.fillText("!", enemy.x + enemy.w * 0.5, enemy.y - 18);
    }

    if (enemy.hp > 0 && enemy.hp < enemy.maxHp) {
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(enemy.x, enemy.y - 12, enemy.w, 5);
      ctx.fillStyle = COLORS.hot;
      ctx.fillRect(enemy.x, enemy.y - 12, enemy.w * (enemy.hp / enemy.maxHp), 5);
    }
  }

  drawShadow(ctx, body, width) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
    ctx.beginPath();
    ctx.ellipse(body.x + body.w * 0.5, body.y + body.h + 3, width * 0.5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawFallbackPerson(ctx, body, color) {
    ctx.fillStyle = color;
    ctx.fillRect(body.x, body.y, body.w, body.h);
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(body.x + 8, body.y + 13, body.w - 16, 8);
  }

  drawParticles(ctx, particles) {
    for (const particle of particles) {
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
  }

  drawHud(ctx, game) {
    ctx.save();
    ctx.textBaseline = "middle";
    this.panel(ctx, 28, 26, 340, 90);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `900 16px ${BODY_FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("STREET HEALTH", 50, 52);
    for (let i = 0; i < game.player.maxHealth; i += 1) {
      ctx.fillStyle = i < game.player.health ? COLORS.hot : "#382d2a";
      ctx.fillRect(50 + i * 53, 72, 42, 20);
      ctx.fillStyle = i < game.player.health ? "#ff8c6e" : "#574641";
      ctx.fillRect(50 + i * 53, 72, 42, 4);
    }

    this.panel(ctx, VIEW.width - 374, 26, 346, 90);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `900 16px ${BODY_FONT}`;
    ctx.fillText("HEAT", VIEW.width - 350, 52);
    ctx.fillStyle = COLORS.hot;
    ctx.font = `900 25px ${UI_FONT}`;
    ctx.fillText("*".repeat(game.heatStars), VIEW.width - 350, 82);
    ctx.fillStyle = "#61534a";
    ctx.fillText("*".repeat(6 - game.heatStars), VIEW.width - 350 + game.heatStars * 21, 82);
    ctx.textAlign = "right";
    ctx.fillStyle = COLORS.gold;
    ctx.font = `900 20px ${UI_FONT}`;
    ctx.fillText(`${game.coins} COINS`, VIEW.width - 50, 80);

    const zone = game.level.currentZone(game.player.x);
    if (zone && game.zoneCardTimer > 0) this.drawZoneCard(ctx, zone, game.zoneCardTimer);

    this.panel(ctx, VIEW.width - 328, VIEW.height - 102, 300, 72);
    ctx.textAlign = "left";
    ctx.fillStyle = COLORS.blue;
    ctx.font = `900 17px ${BODY_FONT}`;
    ctx.fillText(game.player.reloadTimer > 0 ? "RELOADING" : "BLUE PELLETS", VIEW.width - 306, VIEW.height - 76);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `900 27px ${UI_FONT}`;
    ctx.fillText(`${game.player.ammo} / ${game.player.maxAmmo}`, VIEW.width - 306, VIEW.height - 48);

    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(242,230,207,0.7)";
    ctx.font = `700 14px ${BODY_FONT}`;
    ctx.fillText("MOVE A/D   JUMP SPACE   SHOOT X   DASH C   RELOAD R", 32, VIEW.height - 34);
    ctx.restore();
  }

  drawZoneCard(ctx, zone, timer) {
    const alpha = clamp(Math.min(timer, 1.2, 3 - timer) * 1.8, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.gold;
    ctx.font = `900 18px ${BODY_FONT}`;
    ctx.fillText(zone.kicker || "LEVEL 01", VIEW.width * 0.5, 56);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `900 36px ${UI_FONT}`;
    ctx.fillText(zone.name || "THE BLOCK", VIEW.width * 0.5, 89);
    ctx.globalAlpha = 1;
  }

  drawOverlay(ctx, game) {
    if (game.state === "playing") return;
    ctx.fillStyle = "rgba(10, 9, 8, 0.76)";
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = "center";

    if (game.state === "menu") {
      ctx.fillStyle = COLORS.hot;
      ctx.font = `900 94px ${UI_FONT}`;
      ctx.fillText("BLOCK HOT 2", VIEW.width * 0.5, 260);
      ctx.fillStyle = COLORS.gold;
      ctx.font = `900 24px ${BODY_FONT}`;
      ctx.fillText("A CHICAGO STREET HERO STORY", VIEW.width * 0.5, 318);
      ctx.fillStyle = COLORS.paper;
      ctx.font = `700 22px ${BODY_FONT}`;
      ctx.fillText("PRESS ENTER TO HIT THE BLOCK", VIEW.width * 0.5, 430);
    } else if (game.state === "paused") {
      this.overlayTitle(ctx, "PAUSED", "PRESS P TO KEEP MOVING");
    } else if (game.state === "complete") {
      this.overlayTitle(ctx, "BLOCK CLEARED", `${game.coins} COINS  /  ${game.neutralized} THREATS NEUTRALIZED`);
      ctx.fillStyle = COLORS.paper;
      ctx.font = `700 20px ${BODY_FONT}`;
      ctx.fillText("PRESS ENTER TO RUN IT AGAIN", VIEW.width * 0.5, 455);
    } else if (game.state === "gameover") {
      this.overlayTitle(ctx, "BLOCK GOT HOT", "PRESS ENTER TO TRY AGAIN");
    }
  }

  overlayTitle(ctx, title, subtitle) {
    ctx.fillStyle = COLORS.hot;
    ctx.font = `900 72px ${UI_FONT}`;
    ctx.fillText(title, VIEW.width * 0.5, 320);
    ctx.fillStyle = COLORS.paper;
    ctx.font = `700 22px ${BODY_FONT}`;
    ctx.fillText(subtitle, VIEW.width * 0.5, 382);
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = "rgba(17, 16, 15, 0.82)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = COLORS.hot;
    ctx.fillRect(x, y, 6, h);
    ctx.strokeStyle = "rgba(242, 230, 207, 0.18)";
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
}

function drawImageCover(ctx, image, x, y, width, height) {
  const imageRatio = image.width / image.height;
  const targetRatio = width / height;
  let sourceX = 0;
  let sourceY = 0;
  let sourceWidth = image.width;
  let sourceHeight = image.height;
  if (imageRatio > targetRatio) {
    sourceWidth = image.height * targetRatio;
    sourceX = (image.width - sourceWidth) * 0.5;
  } else {
    sourceHeight = image.width / targetRatio;
    sourceY = (image.height - sourceHeight) * 0.5;
  }
  ctx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, x, y, width, height);
}
