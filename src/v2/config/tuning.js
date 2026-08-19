export const VIEW = Object.freeze({
  width: 1280,
  height: 720,
  tileSize: 32,
  dprCap: 2,
});

export const LOOP = Object.freeze({
  fixedStep: 1 / 120,
  maxFrameTime: 0.1,
  maxUpdates: 10,
});

export const PHYSICS = Object.freeze({
  gravity: 2800,
  maxFallSpeed: 1250,
});

export const PLAYER = Object.freeze({
  width: 32,
  height: 48,
  artHeight: 80,
  maxHealth: 5,
  maxAmmo: 10,
  runSpeed: 240,
  groundAcceleration: 3200,
  airAcceleration: 2200,
  groundFriction: 3400,
  airFriction: 1000,
  jumpSpeed: 760,
  doubleJumpSpeed: 646,
  jumpHoldTime: 0.18,
  jumpHoldBoost: 1800,
  wallKickSpeed: 440,
  wallSlideSpeed: 120,
  coyoteTime: 0.08,
  jumpBuffer: 0.1,
  dashSpeed: 560,
  dashDuration: 0.12,
  dashCooldown: 0.45,
  shootCooldown: 0.16,
  reloadDuration: 1,
  invulnerability: 1.8,
});

export const CAMERA = Object.freeze({
  deadZoneX: 190,
  deadZoneY: 105,
  lookAhead: 170,
  groundedScreenY: 0.68,
  airborneScreenY: 0.54,
  groundedFollow: 8.5,
  airborneFollow: 5.8,
  landingKick: 16,
  landingRecovery: 9,
});

export const COMBAT = Object.freeze({
  projectileSpeed: 820,
  projectileLife: 1.2,
  projectileDamage: 1,
  enemyShotSpeed: 420,
  enemyShotLife: 2,
  heatThresholds: [8, 18, 32, 50, 74, 102],
  maxHeatStars: 6,
});

export const ENEMY_ARCHETYPES = Object.freeze({
  snake: Object.freeze({
    width: 50,
    height: 30,
    artHeight: 44,
    hp: 1,
    patrolSpeed: 34,
    chaseSpeed: 70,
    attackSpeed: 390,
    attackRange: 105,
    visionRange: 220,
    telegraph: 0.34,
    attackDuration: 0.24,
    recovery: 0.7,
    contactDamage: 1,
  }),
  ninja: Object.freeze({
    width: 42,
    height: 72,
    artHeight: 78,
    hp: 3,
    patrolSpeed: 78,
    chaseSpeed: 180,
    attackSpeed: 470,
    attackRange: 94,
    visionRange: 460,
    telegraph: 0.4,
    attackDuration: 0.25,
    recovery: 0.8,
    contactDamage: 1,
  }),
  cop: Object.freeze({
    width: 42,
    height: 74,
    artHeight: 80,
    hp: 3,
    patrolSpeed: 64,
    chaseSpeed: 145,
    attackSpeed: 0,
    attackRange: 360,
    visionRange: 540,
    telegraph: 0.5,
    attackDuration: 0,
    recovery: 1.25,
    contactDamage: 1,
    ranged: true,
  }),
});

export const COLORS = Object.freeze({
  ink: "#11100f",
  paper: "#f2e6cf",
  hot: "#ef4b32",
  gold: "#ffc857",
  blue: "#4cc9f0",
  green: "#62d26f",
  concrete: "#34363a",
});
