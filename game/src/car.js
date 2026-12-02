// Ember Ridge GP — car state and arcade physics. One step function drives both
// the player car (from keyboard input) and the AI cars (from ai.js), so every
// car on the grid obeys the same handling: engine force along the nose,
// steering that bites less at speed, lateral grip that bleeds off in a drift,
// and the desert sand punishing anyone who leaves the asphalt.

import { PHYSICS, ROAD_HALF_WIDTH } from './config.js';

export class Car {
  constructor(def, slot) {
    this.def = def;
    this.slot = slot;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.sample = 0; // nearest track sample
    this.raceDist = 0; // lap * trackLength + arc position
    this.lap = 0;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.offTrack = false;
    this.drifting = false;
    this.scraping = false;
    this.wrongWay = false;
    this.prevArc = 0;
    this.wrongWayTimer = 0;
    this.slip = 0; // lateral slip, for smoke and skid marks
    this.spin = 0; // visual body roll / yaw flair
  }

  placeAt(x, y, angle, sample, raceDist) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.sample = sample;
    this.raceDist = raceDist;
    this.prevArc = raceDist;
    this.lap = 0; // 0-based lap index: 0 means "on lap 1"
    this.crossings = 0; // times the car has crossed the start line
    this.lapsCompleted = 0;
    this.finished = false;
    this.finishTime = null;
    this.bestLap = null;
    this.lapStart = 0;
    this.offTrack = false;
    this.wrongWay = false;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }

  // input: { throttle: 0..1, brake: 0..1, steer: -1..1, handbrake: bool }
  // dt in seconds. track supplies the centreline for the wall and off-track.
  step(input, dt, track, raceTime, totalLaps) {
    const def = this.def;

    // Localise on the track before the wall test.
    const near = track.nearest(this.x, this.y, this.sample);
    this.sample = near.index;
    const latOff = track.lateralOffset(this.x, this.y, this.sample);
    this.offTrack = Math.abs(latOff) > track.halfWidth;

    // Steering: sharper when slow, calmer when flat out; a handbrake flick
    // throws the tail out instead of gripping.
    const speedFactor = 1 / (1 + Math.max(0, this.speed()) * 0.0032);
    const steerRate = def.steer * speedFactor * (input.handbrake ? 1.55 : 1);
    const dir = this.forwardSpeed() >= 0 ? 1 : -1;
    this.angle += input.steer * steerRate * dir * dt;

    // Grip: split the velocity into forward and lateral parts along the new
    // nose, then bleed the lateral part off. Handbrake keeps the slide alive.
    let fx = Math.cos(this.angle);
    let fy = Math.sin(this.angle);
    let fwd = this.vx * fx + this.vy * fy;
    const latX = this.vx - fwd * fx;
    const latY = this.vy - fwd * fy;
    const latSpeed = Math.hypot(latX, latY);
    const grip = input.handbrake ? PHYSICS.handbrakeGrip : def.grip;
    const keep = Math.exp(-grip * dt);
    this.vx = fwd * fx + latX * keep;
    this.vy = fwd * fy + latY * keep;
    this.slip = latSpeed * (1 - keep);

    // Engine, brake and reverse along the nose (after grip, so the force
    // just applied is not thrown away by the recomposition above).
    fwd = this.vx * fx + this.vy * fy;
    let accel = 0;
    if (input.throttle > 0) {
      accel += def.accel * input.throttle * (this.offTrack ? PHYSICS.offTrackAccel : 1);
    }
    if (input.brake > 0) {
      if (fwd > 12) accel -= PHYSICS.brake * input.brake;
      else accel -= def.accel * 0.55 * input.brake; // reverse
    }
    let top = def.topSpeed;
    if (this.offTrack) top = Math.min(top, PHYSICS.offTrackTopSpeed);
    if (fwd < top || accel < 0) {
      this.vx += fx * accel * dt;
      this.vy += fy * accel * dt;
    }

    // Drag and rolling resistance; sand drags much harder.
    const drag = PHYSICS.drag + (this.offTrack ? PHYSICS.offTrackDrag : 0);
    const dragKeep = Math.exp(-drag * dt);
    this.vx *= dragKeep;
    this.vy *= dragKeep;

    // Reverse is capped so a spin costs real time.
    fwd = this.vx * fx + this.vy * fy;
    if (fwd < -PHYSICS.reverseMax) {
      const s = -PHYSICS.reverseMax / fwd;
      this.vx *= s;
      this.vy *= s;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Wall: the desert verge is a soft wall — scrape along it, lose speed,
    // throw sparks. Never let a car leave the world.
    const near2 = track.nearest(this.x, this.y, this.sample);
    this.sample = near2.index;
    const lat2 = track.lateralOffset(this.x, this.y, this.sample);
    const limit = track.halfWidth + 7;
    this.scraping = false;
    if (Math.abs(lat2) > limit) {
      const push = Math.abs(lat2) - limit;
      const sign = lat2 > 0 ? 1 : -1;
      const nx = -track.ty[this.sample] * sign;
      const ny = track.tx[this.sample] * sign;
      this.x -= nx * push;
      this.y -= ny * push;
      const intoWall = this.vx * nx + this.vy * ny;
      if (intoWall > 0) {
        this.vx -= nx * intoWall * (1 + PHYSICS.wallBounce);
        this.vy -= ny * intoWall * (1 + PHYSICS.wallBounce);
        this.vx *= 0.985;
        this.vy *= 0.985;
        this.scraping = true;
      }
    }

    // Drift flag for smoke, sound and skid marks.
    this.drifting = this.slip > 26 || (input.handbrake && this.speed() > 120);

    // Race progress: arc position, with wrap handling at the start line.
    const arc = track.arcAt(this.sample);
    let dArc = arc - this.prevArc;
    if (dArc > track.length / 2) dArc -= track.length;
    if (dArc < -track.length / 2) dArc += track.length;
    this.raceDist += dArc;
    this.prevArc = arc;

    // Lap bookkeeping. The grid sits just behind the line, so the first
    // crossing starts the race (lap 1 begins, no lap time); every crossing
    // after that closes a lap, and three closed laps is the finish.
    const crossings = Math.floor(this.raceDist / track.length);
    if (crossings > this.crossings) {
      this.crossings = crossings;
      if (this.crossings === 1) {
        this.lapStart = raceTime;
      } else {
        const lapTime = raceTime - this.lapStart;
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
        this.lapStart = raceTime;
        this.lapsCompleted = this.crossings - 1;
        this.lap = this.lapsCompleted;
      }
    }
    if (!this.finished && this.lapsCompleted >= totalLaps) {
      this.finished = true;
      this.finishTime = raceTime;
    }

    // Wrong way: progress shrinking while moving.
    if (dArc < -1.5 && this.speed() > 60) {
      this.wrongWayTimer += dt;
    } else {
      this.wrongWayTimer = Math.max(0, this.wrongWayTimer - dt * 2);
    }
    this.wrongWay = this.wrongWayTimer > 0.6;
  }
}

// Circle-vs-circle separation so cars can rub and nudge each other.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 30;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Trade a little speed along the contact normal.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.4;
          a.vy += ny * rel * 0.4;
          b.vx -= nx * rel * 0.4;
          b.vy -= ny * rel * 0.4;
        }
      }
    }
  }
}
