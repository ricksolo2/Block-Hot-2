import { VIEW } from "../config/tuning.js";
import { rectsOverlap } from "./math.js";

export class Level {
  constructor(data) {
    this.name = data.name || "THE FIRST BLOCK";
    this.subtitle = data.subtitle || "Keep moving. Keep cool.";
    this.tileSize = data.tileSize || VIEW.tileSize;
    this.legend = { ".": 0, "#": 1, "-": 2, "!": 3, ...(data.legend || {}) };
    this.tiles = (data.tiles || []).map((row) =>
      [...row].map((char) => this.legend[char] ?? 0)
    );
    this.height = this.tiles.length;
    this.width = this.tiles[0]?.length || 0;
    if (this.tiles.some((row) => row.length !== this.width)) {
      throw new Error("Level tile rows must all be the same width.");
    }

    this.worldWidth = this.width * this.tileSize;
    this.worldHeight = this.height * this.tileSize;
    this.playerSpawn = point(data.spawns?.player, this.tileSize);
    this.enemySpawns = [
      ...(data.spawns?.snakes || []).map((spawn) => spawnPoint(spawn, "snake", this.tileSize)),
      ...(data.spawns?.ninjas || []).map((spawn) => spawnPoint(spawn, "ninja", this.tileSize)),
      ...(data.spawns?.cops || []).map((spawn) => spawnPoint(spawn, "cop", this.tileSize)),
    ];
    this.coins = (data.coins || []).map((item) => {
      const position = point(item, this.tileSize, true);
      const radius = 10;
      return {
        x: position.x,
        y: position.y - (this.tileSize * 0.5 + radius + 2),
        r: radius,
        collected: false,
      };
    });
    this.safehouses = (data.safehouses || []).map((item) => ({
      ...rect(item, this.tileSize),
      activated: false,
    }));
    this.pickups = (data.pickups || []).map((item) => ({
      ...item,
      ...point(item, this.tileSize, true),
      collected: false,
    }));
    this.exit = rect(data.exit, this.tileSize);
    this.minCoinsToExit = data.minCoinsToExit ?? 8;
    this.zones = (data.zones || []).map((zone) => ({
      ...zone,
      startX: (zone.startTx || 0) * this.tileSize,
    }));
  }

  static async load(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load level: ${url}`);
    return new Level(await response.json());
  }

  getTile(tx, ty) {
    if (tx < 0 || tx >= this.width) return 1;
    if (ty < 0 || ty >= this.height) return 0;
    return this.tiles[ty][tx];
  }

  isSolid(tile) {
    return tile === 1 || tile === 3;
  }

  isPlatform(tile) {
    return tile === 2;
  }

  moveBody(body, dt, allowPlatforms = true) {
    const maxTravel = Math.max(Math.abs(body.vx * dt), Math.abs(body.vy * dt));
    const steps = Math.max(1, Math.ceil(maxTravel / (this.tileSize * 0.45)));
    if (steps > 1) {
      let onGround = false;
      let onPlatform = false;
      let touchingLeft = false;
      let touchingRight = false;
      const stepTime = dt / steps;
      for (let i = 0; i < steps; i += 1) {
        this.moveBody(body, stepTime, allowPlatforms);
        onGround ||= body.onGround;
        onPlatform ||= body.onPlatform;
        touchingLeft ||= body.touchingLeft;
        touchingRight ||= body.touchingRight;
      }
      body.onGround = onGround;
      body.onPlatform = onPlatform;
      body.touchingLeft = touchingLeft;
      body.touchingRight = touchingRight;
      return;
    }

    body.onGround = false;
    body.onPlatform = false;
    body.touchingLeft = false;
    body.touchingRight = false;

    const nextX = body.x + body.vx * dt;
    if (body.vx !== 0) {
      const direction = Math.sign(body.vx);
      const edgeX = direction > 0 ? nextX + body.w : nextX;
      const tx = Math.floor((edgeX - (direction < 0 ? 0.001 : 0)) / this.tileSize);
      const startY = Math.floor((body.y + 1) / this.tileSize);
      const endY = Math.floor((body.y + body.h - 1) / this.tileSize);
      let collision = false;

      for (let ty = startY; ty <= endY; ty += 1) {
        if (!this.isSolid(this.getTile(tx, ty))) continue;
        collision = true;
        body.x = direction > 0
          ? tx * this.tileSize - body.w
          : (tx + 1) * this.tileSize;
        body.touchingRight = direction > 0;
        body.touchingLeft = direction < 0;
        body.vx = 0;
        break;
      }
      if (!collision) body.x = nextX;
    }

    const nextY = body.y + body.vy * dt;
    if (body.vy !== 0) {
      const direction = Math.sign(body.vy);
      const edgeY = direction > 0 ? nextY + body.h : nextY;
      const ty = Math.floor((edgeY - (direction < 0 ? 0.001 : 0)) / this.tileSize);
      const startX = Math.floor((body.x + 2) / this.tileSize);
      const endX = Math.floor((body.x + body.w - 2) / this.tileSize);
      const previousBottom = body.y + body.h;
      let collision = false;

      for (let tx = startX; tx <= endX; tx += 1) {
        const tile = this.getTile(tx, ty);
        const platformTop = ty * this.tileSize;
        const platformHit =
          allowPlatforms &&
          !body.dropThrough &&
          direction > 0 &&
          this.isPlatform(tile) &&
          previousBottom <= platformTop + 0.01;
        if (!this.isSolid(tile) && !platformHit) continue;

        collision = true;
        body.y = direction > 0
          ? ty * this.tileSize - body.h
          : (ty + 1) * this.tileSize;
        body.onGround = direction > 0;
        body.onPlatform = platformHit;
        body.vy = 0;
        break;
      }
      if (!collision) body.y = nextY;
    }
  }

  touchesHazard(body) {
    const footProbe = {
      x: body.x + 2,
      y: body.y,
      w: Math.max(1, body.w - 4),
      h: body.h + 3,
    };
    return this.tilesForRect(footProbe).some(({ tile }) => tile === 3);
  }

  hasGroundAhead(body, direction, distance = 16) {
    const sampleX = direction > 0
      ? body.x + body.w + distance
      : body.x - distance;
    const tx = Math.floor(sampleX / this.tileSize);
    const ty = Math.floor((body.y + body.h + 4) / this.tileSize);
    const tile = this.getTile(tx, ty);
    return this.isSolid(tile) || this.isPlatform(tile);
  }

  lineOfSight(fromX, fromY, toX, toY) {
    const distance = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(1, Math.ceil(distance / (this.tileSize * 0.5)));
    for (let i = 1; i < steps; i += 1) {
      const x = fromX + ((toX - fromX) * i) / steps;
      const y = fromY + ((toY - fromY) * i) / steps;
      const tile = this.getTile(
        Math.floor(x / this.tileSize),
        Math.floor(y / this.tileSize)
      );
      if (this.isSolid(tile)) return false;
    }
    return true;
  }

  currentZone(x) {
    let active = this.zones[0] || null;
    for (const zone of this.zones) {
      if (x >= zone.startX) active = zone;
    }
    return active;
  }

  tilesForRect(body) {
    const results = [];
    const startX = Math.floor(body.x / this.tileSize);
    const endX = Math.floor((body.x + body.w - 1) / this.tileSize);
    const startY = Math.floor(body.y / this.tileSize);
    const endY = Math.floor((body.y + body.h - 1) / this.tileSize);
    for (let ty = startY; ty <= endY; ty += 1) {
      for (let tx = startX; tx <= endX; tx += 1) {
        results.push({ tx, ty, tile: this.getTile(tx, ty) });
      }
    }
    return results;
  }

  overlapsExit(body) {
    return rectsOverlap(body, this.exit);
  }
}

function point(value = {}, tileSize, centered = false) {
  if (Number.isFinite(value.tx) && Number.isFinite(value.ty)) {
    return {
      x: (value.tx + (centered ? 0.5 : 0)) * tileSize,
      y: (value.ty + (centered ? 0.5 : 0)) * tileSize,
    };
  }
  return { x: value.x || 0, y: value.y || 0 };
}

function rect(value = {}, tileSize) {
  if (Number.isFinite(value.tx) && Number.isFinite(value.ty)) {
    return {
      x: value.tx * tileSize,
      y: value.ty * tileSize,
      w: (value.tw || value.w || 1) * tileSize,
      h: (value.th || value.h || 1) * tileSize,
    };
  }
  return { x: value.x || 0, y: value.y || 0, w: value.w || 0, h: value.h || 0 };
}

function spawnPoint(value, type, tileSize) {
  return { ...value, ...point(value, tileSize), type };
}
