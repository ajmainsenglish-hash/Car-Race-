class Terrain {
  constructor(seed = 42) {
    this.seed = seed;
    this.baseY = 380;
    this.segmentWidth = 36;
  }

  setSeed(seed) {
    this.seed = seed;
  }

  // Deterministic pseudo-noise based on x and seed
  getHeight(x) {
    if (x < 220) return this.baseY;
    const t = (x - 220) / 180;
    const s = this.seed * 0.137;
    const difficulty = Math.min(1 + t * 0.035, 2.4);

    const h1 = Math.sin(t * 0.9 + s) * 65 * difficulty;
    const h2 = Math.sin(t * 2.1 + s * 1.7) * 28 * difficulty;
    const h3 = Math.cos(t * 0.35 + s * 0.6) * 45;
    return this.baseY - (h1 + h2 + h3);
  }

  getSlope(x) {
    const dx = 4;
    const y1 = this.getHeight(x - dx);
    const y2 = this.getHeight(x + dx);
    return Math.atan2(y2 - y1, dx * 2);
  }

  // Deterministic pickups (coins & fuel cans)
  getPickupsInRange(startX, endX) {
    const items = [];
    const step = 140;
    const first = Math.max(4, Math.floor(startX / step));
    const last = Math.ceil(endX / step);

    for (let i = first; i <= last; i++) {
      const x = i * step;
      const y = this.getHeight(x) - 28;
      if (i % 9 === 0) {
        items.push({ id: `fuel_${i}`, type: "fuel", x, y });
      } else if (i % 2 === 0) {
        items.push({ id: `coin_${i}`, type: "coin", x, y });
      }
    }
    return items;
  }
}

window.Terrain = Terrain;
---
