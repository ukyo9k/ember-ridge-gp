// Ember Ridge GP — the circuit: a closed Catmull-Rom loop sampled into a dense
// polyline, with arc-length lookup, tangents, curvature and a start line.
// Every car localises itself by its nearest sample index, which the race logic
// turns into lap / progress / position.

import { TRACK_POINTS, TRACK_SAMPLES_PER_SEGMENT, ROAD_HALF_WIDTH } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    this.x = [];
    this.y = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let k = 0; k < TRACK_SAMPLES_PER_SEGMENT; k++) {
        const [sx, sy] = catmullRom(p0, p1, p2, p3, k / TRACK_SAMPLES_PER_SEGMENT);
        this.x.push(sx);
        this.y.push(sy);
      }
    }
    this.count = this.x.length;
    // Tangents and cumulative arc length.
    this.tx = new Float64Array(this.count);
    this.ty = new Float64Array(this.count);
    this.cum = new Float64Array(this.count + 1);
    this.length = 0;
    for (let i = 0; i < this.count; i++) {
      const a = i;
      const b = (i + 1) % this.count;
      let dx = this.x[b] - this.x[a];
      let dy = this.y[b] - this.y[a];
      const d = Math.hypot(dx, dy);
      this.cum[i] = this.length;
      this.length += d;
      // Tangent from the neighbours, for a smooth heading.
      const p = (i - 1 + this.count) % this.count;
      const q = (i + 1) % this.count;
      dx = this.x[q] - this.x[p];
      dy = this.y[q] - this.y[p];
      const m = Math.hypot(dx, dy) || 1;
      this.tx[i] = dx / m;
      this.ty[i] = dy / m;
    }
    this.cum[this.count] = this.length;
    this.halfWidth = ROAD_HALF_WIDTH;
  }

  // Signed curvature (1/px) at sample i, from the turn of the tangent.
  curvatureAt(i) {
    const n = this.count;
    const a = (i - 6 + n) % n;
    const b = (i + 6) % n;
    const angA = Math.atan2(this.ty[a], this.tx[a]);
    const angB = Math.atan2(this.ty[b], this.tx[b]);
    let d = angB - angA;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const ds = this.distBetween(a, b);
    return ds > 0 ? d / ds : 0;
  }

  distBetween(a, b) {
    const n = this.count;
    if (b >= a) return this.cum[b] - this.cum[a];
    return this.length - this.cum[a] + this.cum[b];
  }

  // Arc distance from sample a to sample b going forward.
  arcTo(i, ahead) {
    return (i + ahead) % this.count;
  }

  // Nearest sample to (x, y), searching a window around the car's last index
  // so the lookup stays cheap and never jumps across the loop. The window is
  // deliberately narrow forward: where the road folds near itself, a wide
  // search would snap the car onto a different stretch of tarmac.
  nearest(x, y, hint) {
    const n = this.count;
    let best = hint;
    let bestD = Infinity;
    for (let k = -8; k <= 20; k++) {
      const i = (((hint + k) % n) + n) % n;
      const dx = this.x[i] - x;
      const dy = this.y[i] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Signed lateral offset from the centreline at sample i (positive = left).
  lateralOffset(x, y, i) {
    const dx = x - this.x[i];
    const dy = y - this.y[i];
    return dx * -this.ty[i] + dy * this.tx[i];
  }

  // Arc position (px along the loop) of sample i.
  arcAt(i) {
    return this.cum[i];
  }

  // Grid slot for car `slot` (0 = pole): staggered behind the start line.
  gridSlot(slot) {
    const behind = 46 + Math.floor(slot / 2) * 52;
    const s = this.length - behind;
    const i = this.sampleAtArc(s);
    const side = slot % 2 === 0 ? -1 : 1;
    const lat = side * 17;
    return {
      x: this.x[i] + -this.ty[i] * lat,
      y: this.y[i] + this.tx[i] * lat,
      angle: Math.atan2(this.ty[i], this.tx[i]),
      sample: i,
    };
  }

  // Sample index whose arc position is closest to s (0..length).
  sampleAtArc(s) {
    s = ((s % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] < s) lo = mid + 1;
      else hi = mid;
    }
    return Math.max(0, lo - 1);
  }

  // Point on the centreline `ahead` px in front of sample i.
  pointAhead(i, aheadPx) {
    const target = this.arcAt(i) + aheadPx;
    return this.sampleAtArc(target);
  }
}
