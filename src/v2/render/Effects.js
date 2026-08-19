import { COLORS } from "../config/tuning.js";

export class Effects {
  constructor() {
    this.particles = [];
  }

  burst(x, y, options = {}) {
    const count = options.count || 10;
    const color = options.color || COLORS.gold;
    const speed = options.speed || 220;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const magnitude = speed * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * magnitude,
        vy: Math.sin(angle) * magnitude - 60,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 3 + Math.random() * 6,
        color,
      });
    }
  }

  dust(x, y, direction = 1) {
    for (let i = 0; i < 5; i += 1) {
      this.particles.push({
        x: x + (Math.random() * 20 - 10),
        y,
        vx: -direction * (25 + Math.random() * 90),
        vy: -30 - Math.random() * 80,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        size: 4 + Math.random() * 7,
        color: "#c9b79c",
      });
    }
  }

  update(dt) {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.vy += 620 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }
}
