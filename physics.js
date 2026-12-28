class CarPhysics {
  constructor(terrain) {
    this.terrain = terrain;
    this.reset();
  }

  reset() {
    this.x = 120;
    this.y = this.terrain.getHeight(120) - 34;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.angularVel = 0;
    this.wheelRotation = 0;
    this.wheelBase = 62;
    this.wheelRadius = 16;
    this.fuel = 100;
    this.coins = 0;
    this.crashed = false;
    this.crashTimer = 0;
    this.grounded = false;
    this.distance = 0;
  }

  update(dt, input) {
    if (this.crashed) {
      this.crashTimer += dt;
      return;
    }

    const gravity = 820;
    const maxSpeed = 620;
    const accel = 540;
    const brakeForce = 480;

    // Fuel consumption (balanced for longer runs)
    if (input.gas && this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - dt * 1.4);
    } else {
      this.fuel = Math.max(0, this.fuel - dt * 0.15);
    }

    // Wheel world positions
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const rearX = this.x - cos * (this.wheelBase / 2);
    const frontX = this.x + cos * (this.wheelBase / 2);

    const rearGroundY = this.terrain.getHeight(rearX);
    const frontGroundY = this.terrain.getHeight(frontX);
    const centerGroundY = (rearGroundY + frontGroundY) / 2;
    const groundAngle = Math.atan2(frontGroundY - rearGroundY, frontX - rearX);

    const bodyBottom = this.y + this.wheelRadius + 14;
    this.grounded = bodyBottom >= centerGroundY - 2;

    if (this.grounded) {
      this.y = centerGroundY - this.wheelRadius - 14;
      const slopeSin = Math.sin(groundAngle);
      const slopeCos = Math.cos(groundAngle);

      // Gravity along slope
      this.vx += slopeSin * gravity * 0.65 * dt;

      // Throttle & Brake
      if (input.gas && this.fuel > 0) {
        this.vx += accel * slopeCos * dt;
      }
      if (input.brake) {
        this.vx -= brakeForce * slopeCos * dt;
      }

      // Rolling friction
      this.vx *= Math.pow(0.92, dt * 60);
      this.vx = Math.max(-240, Math.min(maxSpeed, this.vx));

      this.vy = 0;

      // Smoothly align car angle with terrain slope
      const angleDiff = groundAngle - this.angle;
      this.angle += angleDiff * Math.min(1, dt * 10);
      this.angularVel *= 0.8;
    } else {
      // Airborne
      this.vy += gravity * dt;
      if (input.gas) this.angularVel -= 3.2 * dt; // pitch back
      if (input.brake) this.angularVel += 3.2 * dt; // pitch forward
      this.angularVel = Math.max(-4.5, Math.min(4.5, this.angularVel));
      this.angle += this.angularVel * dt;
    }

    // Integrate position
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Left boundary
    if (this.x < 60) {
      this.x = 60;
      this.vx = Math.max(0, this.vx);
    }

    this.wheelRotation += (this.vx / this.wheelRadius) * dt;
    this.distance = Math.max(this.distance, Math.floor((this.x - 120) / 10));

    // Check flip / head collision
    const normalizedAngle = Math.atan2(Math.sin(this.angle), Math.cos(this.angle));
    if (Math.abs(normalizedAngle) > 2.05 && this.grounded) {
      this.crashed = true;
    }
    if (this.fuel <= 0 && Math.abs(this.vx) < 12 && this.grounded) {
      this.crashed = true;
    }
  }
}

window.CarPhysics = CarPhysics;
---
