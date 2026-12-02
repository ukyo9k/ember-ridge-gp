// Ember Ridge GP — the rival drivers. Each AI reads the road ahead, brakes
// early for corners (target speed from the curvature in front of it), steers
// at a look-ahead point, and keeps the field close with a gentle rubber band:
// a rival far behind the player finds a little extra pace, one far ahead
// eases off, so a race stays a race for all three laps.

import { PHYSICS } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export class AiDriver {
  constructor(car, skill) {
    this.car = car;
    // skill 0..1: 1 is the sharpest rival. Jitter keeps rivals human.
    this.skill = skill;
    this.jitter = 0;
    this.jitterTimer = 0;
  }

  // Returns the same input shape car.step expects.
  drive(dt, track, playerRaceDist, rng) {
    const car = this.car;
    const speed = car.speed();

    // Fresh jitter every couple of seconds: a slightly different racing line.
    this.jitterTimer -= dt;
    if (this.jitterTimer <= 0) {
      this.jitterTimer = 1.6 + rng() * 1.8;
      this.jitter = (rng() - 0.5) * 22;
    }

    // Look-ahead point, further out the faster we go, offset by the jitter.
    const look = 52 + speed * PHYSICS.aiLookaheadTime;
    const targetIdx = track.pointAhead(car.sample, look);
    const tx = track.x[targetIdx] + -track.ty[targetIdx] * this.jitter;
    const ty = track.y[targetIdx] + track.tx[targetIdx] * this.jitter;
    const wantAngle = Math.atan2(ty - car.y, tx - car.x);
    const diff = angleDiff(wantAngle, car.angle);
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Corner speed: the sharpest bend in the next stretch of road sets it.
    let cornerSpeed = car.def.topSpeed;
    const scanAhead = 60 + speed * 1.15;
    const steps = Math.max(6, Math.floor(scanAhead / 26));
    for (let k = 0; k < steps; k++) {
      const idx = track.pointAhead(car.sample, 30 + (k * scanAhead) / steps);
      const k1 = Math.abs(track.curvatureAt(idx));
      if (k1 > 0.0001) {
        const v = Math.sqrt(PHYSICS.latAccelMax / k1);
        if (v < cornerSpeed) cornerSpeed = v;
      }
    }
    // Skill trims the corner speed a touch; nobody is perfect.
    cornerSpeed *= 0.88 + this.skill * 0.1;
    const floorSpeed = 185 + this.skill * 55;
    cornerSpeed = Math.max(floorSpeed, cornerSpeed);

    // Rubber band against the player: close the gap, never a runaway.
    let top = Math.min(car.def.topSpeed, cornerSpeed + 60);
    const gap = playerRaceDist - car.raceDist;
    if (gap > 260) top *= 1 + PHYSICS.aiRubberBand;
    else if (gap < -260) top *= 1 - PHYSICS.aiRubberBand;

    let throttle = 0;
    let brake = 0;
    const fwd = car.forwardSpeed();
    if (fwd < top) throttle = 1;
    if (fwd > cornerSpeed + 26) brake = 1;
    if (Math.abs(diff) > 1.15 && fwd > 240) brake = 1; // too sideways: slow down

    // Stuck or spun: reverse out, then carry on.
    if (fwd < 8 && Math.abs(diff) > 2.2) {
      brake = 1;
      throttle = 0;
    }

    return { throttle, brake, steer, handbrake: false };
  }
}
