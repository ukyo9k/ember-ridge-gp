// Ember Ridge GP — every pixel the player sees: the desert ground and track,
// the cars (each with its own silhouette), skid marks and dust, the HUD with
// lap / speed / position / time, and the title, countdown and results screens.

import { VIEW_W, VIEW_H, COLORS, RACE_LAPS, KMH_PER_PXS } from './config.js';
import { makeRng, pickRng } from './random.js';

export function formatTime(s) {
  if (s === null || s === undefined || !Number.isFinite(s)) return '--:--.--';
  const m = Math.floor(s / 60);
  const sec = s - m * 60;
  return `${String(m).padStart(2, '0')}:${sec.toFixed(2).padStart(5, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
    this.ground = this.paintGround();
  }

  // The desert floor, painted once into an offscreen canvas: warm sand,
  // speckles, scrub tufts, rocks and cacti kept clear of the asphalt.
  paintGround() {
    const off = document.createElement('canvas');
    off.width = VIEW_W;
    off.height = VIEW_H;
    const g = off.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, COLORS.sandA);
    grad.addColorStop(1, COLORS.sandB);
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const rng = makeRng(20261202);
    // Sand speckles.
    for (let i = 0; i < 2600; i++) {
      const x = rng() * VIEW_W;
      const y = rng() * VIEW_H;
      g.fillStyle = rng() > 0.5 ? 'rgba(120,70,30,0.10)' : 'rgba(255,230,170,0.10)';
      g.fillRect(x, y, 2, 2);
    }
    // Scrub, rocks and cacti, all clear of the road.
    const ox = 40;
    const oy = 20;
    for (let i = 0; i < 220; i++) {
      const x = pickRng(rng, 30, 1170);
      const y = pickRng(rng, 30, 650);
      let clear = true;
      for (let s = 0; s < this.track.count; s += 6) {
        const dx = this.track.x[s] - x;
        const dy = this.track.y[s] - y;
        if (dx * dx + dy * dy < 78 * 78) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const kind = rng();
      const sx = x + ox;
      const sy = y + oy;
      if (kind < 0.45) {
        g.strokeStyle = COLORS.grassTuft;
        g.lineWidth = 1.6;
        for (let b = -1; b <= 1; b++) {
          g.beginPath();
          g.moveTo(sx + b * 3, sy);
          g.lineTo(sx + b * 5, sy - 7 - rng() * 4);
          g.stroke();
        }
      } else if (kind < 0.75) {
        g.fillStyle = COLORS.rock;
        g.beginPath();
        g.ellipse(sx, sy, 4 + rng() * 5, 3 + rng() * 3, rng() * 3, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillStyle = COLORS.cactus;
        g.fillRect(sx - 2, sy - 14, 4, 14);
        g.fillRect(sx - 8, sy - 9, 6, 3);
        g.fillRect(sx + 2, sy - 11, 6, 3);
      }
    }
    // Grandstand beside the start straight, with a crowd of dots.
    g.fillStyle = '#5b4a68';
    roundRect(g, 300, 468, 420, 34, 6);
    g.fill();
    for (let i = 0; i < 130; i++) {
      g.fillStyle = ['#ffd23e', '#ff7a1a', '#22d3ee', '#f5f0e6', '#e879f9'][i % 5];
      g.fillRect(308 + rng() * 404, 474 + rng() * 22, 3, 3);
    }
    g.fillStyle = 'rgba(245,240,230,0.85)';
    g.font = '700 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('EMBER RIDGE GRANDSTAND', 510, 462);
    return off;
  }

  // World (track) coordinates map 1:1 onto the canvas with a 40/20 margin.
  toScreen(x, y) {
    return [x + 40, y + 20];
  }

  draw(state) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.drawImage(this.ground, 0, 0);
    this.drawTrack(ctx);
    this.drawSkids(ctx, state.skids);
    this.drawParticles(ctx, state.particles);
    for (const car of state.cars) this.drawCar(ctx, car, car === state.player);
    this.drawSpeedStreaks(ctx, state);
    // The title screen has its own layout; the race HUD would clutter it.
    if (state.phase !== 'title') this.drawHud(ctx, state);
    if (state.phase === 'title') this.drawTitle(ctx, state);
    else if (state.phase === 'countdown') this.drawCountdown(ctx, state);
    else if (state.phase === 'paused') this.drawPaused(ctx);
    else if (state.phase === 'finished') this.drawResults(ctx, state);
    if (state.message) this.drawMessage(ctx, state.message, state.messageTimer);
  }

  drawTrack(ctx) {
    const t = this.track;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(t.x[0] + 40, t.y[0] + 20);
      for (let i = 1; i < t.count; i++) ctx.lineTo(t.x[i] + 40, t.y[i] + 20);
      ctx.closePath();
    };
    // Red/white curbs ringing the asphalt.
    ctx.strokeStyle = COLORS.curbRed;
    ctx.lineWidth = t.halfWidth * 2 + 12;
    path();
    ctx.stroke();
    ctx.strokeStyle = COLORS.curbWhite;
    ctx.setLineDash([46, 46]);
    ctx.lineWidth = t.halfWidth * 2 + 12;
    path();
    ctx.stroke();
    ctx.setLineDash([]);
    // Asphalt.
    ctx.strokeStyle = COLORS.asphalt;
    ctx.lineWidth = t.halfWidth * 2;
    path();
    ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = COLORS.asphaltEdge;
    ctx.lineWidth = 2;
    path();
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = COLORS.lineWhite;
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 30]);
    path();
    ctx.stroke();
    ctx.setLineDash([]);
    // Checkered start/finish line at sample 0.
    const i = 0;
    const nx = -t.ty[i];
    const ny = t.tx[i];
    const cx = t.x[i] + 40;
    const cy = t.y[i] + 20;
    const half = t.halfWidth;
    const cell = 9;
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < Math.ceil((half * 2) / cell); c++) {
        const along = -half + c * cell;
        const px = cx + t.tx[i] * (r * cell) + nx * along;
        const py = cy + t.ty[i] * (r * cell) + ny * along;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f0e6';
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.atan2(t.ty[i], t.tx[i]));
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
  }

  drawSkids(ctx, skids) {
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20,18,16,${0.34 * s.alpha})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1 + 40, s.y1 + 20);
      ctx.lineTo(s.x2 + 40, s.y2 + 20);
      ctx.stroke();
    }
  }

  drawParticles(ctx, particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a * (p.kind === 'spark' ? 0.95 : 0.5);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x + 40, p.y + 20, p.size * (p.kind === 'smoke' ? 2 - a : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Faint motion streaks at the frame edges when the player is flat out,
  // so speed reads in the picture even with a whole-track camera.
  drawSpeedStreaks(ctx, state) {
    const player = state.player;
    if (state.phase !== 'racing' || !player) return;
    const frac = player.speed() / player.def.topSpeed;
    if (frac < 0.82) return;
    const a = (frac - 0.82) * 1.6;
    ctx.strokeStyle = `rgba(255,255,255,${0.28 * a})`;
    ctx.lineWidth = 2;
    const dir = Math.atan2(player.vy, player.vx);
    const cx = 640;
    const cy = 360;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.35;
      const r0 = 300 + (i % 3) * 26;
      const x0 = cx + Math.cos(ang) * r0;
      const y0 = cy + Math.sin(ang) * r0;
      const x1 = x0 + Math.cos(dir) * 42;
      const y1 = y0 + Math.sin(dir) * 42;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  drawCar(ctx, car, isPlayer) {
    const def = car.def;
    const [sx, sy] = this.toScreen(car.x, car.y);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 19, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = def.shape === 'stubby' ? 10 : 9;
    for (const [wx, wy] of [[-11, -wheelY], [11, -wheelY], [-11, wheelY], [11, wheelY]]) {
      ctx.fillRect(wx - 4, wy - 3, 8, 6);
    }
    // Body: silhouette differs per car.
    const len = def.shape === 'long' ? 40 : def.shape === 'stubby' ? 30 : 35;
    const wid = def.shape === 'stubby' ? 21 : 18;
    ctx.fillStyle = def.color;
    roundRect(ctx, -len / 2, -wid / 2, len, wid, 6);
    ctx.fill();
    ctx.fillStyle = def.dark;
    roundRect(ctx, -len / 2 + 2, -wid / 2 + 2, len - 4, 4, 2);
    ctx.fill();
    // Nose stripe.
    ctx.fillStyle = def.accent;
    ctx.fillRect(len / 2 - 6, -wid / 2 + 3, 3, wid - 6);
    // Cabin.
    ctx.fillStyle = 'rgba(20,24,32,0.92)';
    roundRect(ctx, -6, -wid / 2 + 4, 13, wid - 8, 4);
    ctx.fill();
    // Spoiler: the Falcon's is a wide wing, the Badger's a stub.
    ctx.fillStyle = def.dark;
    const sw = def.shape === 'long' ? 24 : def.shape === 'stubby' ? 14 : 19;
    ctx.fillRect(-len / 2 - 2, -sw / 2, 4, sw);
    // Number on the roof.
    ctx.fillStyle = '#fff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.slot + 1), 1, 0.5);
    ctx.restore();
    // Player marker: a small gold chevron floating above the car.
    if (isPlayer) {
      const bob = Math.sin(performance.now() / 280) * 2;
      ctx.fillStyle = COLORS.gold;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 26 + bob);
      ctx.lineTo(sx - 7, sy - 34 + bob);
      ctx.lineTo(sx + 7, sy - 34 + bob);
      ctx.closePath();
      ctx.fill();
    }
  }

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = COLORS.hudPanel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  drawHud(ctx, state) {
    const player = state.player;
    const pos = state.positions.indexOf(player) + 1;
    ctx.textBaseline = 'alphabetic';
    // Lap, top-left.
    this.panel(ctx, 16, 14, 168, 64);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const lapShown = Math.min(player.lap + 1, RACE_LAPS);
    ctx.fillText(`LAP ${lapShown}/${RACE_LAPS}`, 30, 44);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = player.lap + 1 >= RACE_LAPS ? COLORS.gold : '#c9c2b4';
    ctx.fillText(player.lap + 1 >= RACE_LAPS ? 'FINAL LAP' : `TRACK: EMBER RIDGE`, 30, 66);
    // Time, top-centre.
    this.panel(ctx, 516, 14, 248, 64);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(formatTime(state.raceTime), 640, 42);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#c9c2b4';
    ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 640, 66);
    // Position, top-right.
    this.panel(ctx, 1096, 14, 168, 64);
    ctx.textAlign = 'right';
    ctx.fillStyle = pos === 1 ? COLORS.gold : COLORS.hudText;
    ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(`P${pos}`, 1214, 46);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c9c2b4';
    ctx.fillText(`of ${state.cars.length}`, 1214, 68);
    ctx.textAlign = 'left';
    // Speed, bottom-right.
    const kmh = Math.round(player.speed() * KMH_PER_PXS);
    this.panel(ctx, 1064, 632, 200, 74);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '700 40px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), 1196, 672);
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = '#c9c2b4';
    ctx.fillText('km/h', 1248, 672);
    const frac = Math.min(1, player.speed() / player.def.topSpeed);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 1078, 684, 172, 8, 4);
    ctx.fill();
    ctx.fillStyle = player.offTrack ? '#d43d2a' : COLORS.hudAccent;
    roundRect(ctx, 1078, 684, 172 * frac, 8, 4);
    ctx.fill();
    ctx.textAlign = 'left';
    // Position tower, bottom-left.
    this.panel(ctx, 16, 556, 218, 150);
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = COLORS.hudText;
    ctx.fillText('FIELD', 30, 580);
    state.positions.forEach((car, i) => {
      const y = 604 + i * 24;
      ctx.fillStyle = car.def.color;
      ctx.fillRect(30, y - 11, 12, 12);
      ctx.fillStyle = car === player ? COLORS.gold : COLORS.hudText;
      ctx.font = '600 14px system-ui, sans-serif';
      const gap = i === 0 ? 'Leader' : `+${((state.positions[0].raceDist - car.raceDist) / 340).toFixed(1)}s`;
      ctx.fillText(`${i + 1}. ${car.def.driver}`, 48, y);
      ctx.textAlign = 'right';
      ctx.fillText(gap, 220, y);
      ctx.textAlign = 'left';
    });
    // Wrong-way flash.
    if (player.wrongWay && state.phase === 'racing') {
      ctx.fillStyle = '#d43d2a';
      ctx.font = '700 34px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WRONG WAY — TURN AROUND', 640, 130);
      ctx.textAlign = 'left';
    }
  }

  drawMessage(ctx, text, timer) {
    const a = Math.min(1, timer * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = COLORS.gold;
    ctx.font = '700 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 640, 330);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  drawCountdown(ctx, state) {
    const step = state.countdownStep;
    ctx.fillStyle = 'rgba(12,14,20,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Three lights, then GO.
    for (let i = 0; i < 3; i++) {
      const lit = step > i;
      ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(580 + i * 60, 300, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = '700 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(step >= 3 ? 'GO!' : String(3 - step), 640, 430);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillStyle = '#e8e2d4';
    ctx.fillText('Hold UP / W to launch — brake late, carry speed', 640, 480);
    ctx.textAlign = 'left';
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(12,14,20,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = '700 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 340);
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText('Press P to resume', 640, 380);
    ctx.textAlign = 'left';
  }

  drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(20,12,8,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = '700 76px system-ui, sans-serif';
    ctx.fillText('EMBER RIDGE GP', 640, 138);
    ctx.fillStyle = '#fff';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('A sunset sprint around the ridge — 3 laps, 4 cars, 1 winner.', 640, 178);
    // Car select cards.
    const cards = state.carCards;
    cards.forEach((card, i) => {
      const x = 290 + i * 240;
      const y = 218;
      const w = 220;
      const h = 210;
      ctx.fillStyle = card.selected ? 'rgba(255,210,62,0.22)' : COLORS.hudPanel;
      roundRect(ctx, x, y, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = card.selected ? COLORS.gold : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = card.selected ? 3 : 1;
      roundRect(ctx, x, y, w, h, 14);
      ctx.stroke();
      // Car swatch.
      ctx.fillStyle = card.def.color;
      roundRect(ctx, x + 60, y + 22, 100, 34, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(card.def.name, x + w / 2, y + 92);
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillStyle = '#c9c2b4';
      ctx.fillText(card.def.driver === 'You' ? 'Your car' : `Rival: ${card.def.driver}`, x + w / 2, y + 116);
      // Stat bars: top speed / grip / punch.
      const stats = [
        ['Top speed', card.def.topSpeed / 565],
        ['Grip', card.def.grip / 10.5],
        ['Punch', card.def.accel / 470],
      ];
      stats.forEach(([label, frac], s) => {
        const by = y + 134 + s * 20;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#c9c2b4';
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(label, x + 16, by);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        roundRect(ctx, x + 92, by - 9, 112, 8, 4);
        ctx.fill();
        ctx.fillStyle = card.def.color;
        roundRect(ctx, x + 92, by - 9, 112 * frac, 8, 4);
        ctx.fill();
        ctx.textAlign = 'center';
      });
      if (card.selected) {
        ctx.fillStyle = COLORS.gold;
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.fillText('SELECTED', x + w / 2, y + h - 12);
      }
    });
    // Start button.
    const btn = state.startButton;
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('START RACE', 640, btn.y + 40);
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillStyle = '#e8e2d4';
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · SPACE handbrake (drift)', 640, 570);
    ctx.fillText('Click a car to pick it, or press 1 / 2 / 3 · ENTER starts · P pause · M mute', 640, 598);
    ctx.fillText('First across the line after 3 laps wins. Mind the hairpin — brake early.', 640, 626);
    ctx.textAlign = 'left';
  }

  drawResults(ctx, state) {
    ctx.fillStyle = 'rgba(20,12,8,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const player = state.player;
    const pos = state.positions.indexOf(player) + 1;
    const ord = ['1st', '2nd', '3rd', '4th'][pos - 1];
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? COLORS.gold : '#fff';
    ctx.font = '700 64px system-ui, sans-serif';
    ctx.fillText(`FINISH — ${ord.toUpperCase()} PLACE`, 640, 150);
    ctx.fillStyle = '#e8e2d4';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(
      `Total ${formatTime(player.finishTime)} · Best lap ${formatTime(player.bestLap)}`,
      640, 190,
    );
    // Results table.
    const x = 380;
    const w = 520;
    this.panel(ctx, x, 220, w, 240);
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.fillText('POS', x + 24, 252);
    ctx.fillText('DRIVER', x + 96, 252);
    ctx.textAlign = 'right';
    ctx.fillText('TOTAL', x + w - 110, 252);
    ctx.fillText('BEST LAP', x + w - 24, 252);
    state.positions.forEach((car, i) => {
      const y = 284 + i * 40;
      ctx.fillStyle = car.def.color;
      ctx.fillRect(x + 24, y - 12, 12, 12);
      ctx.fillStyle = car === player ? COLORS.gold : COLORS.hudText;
      ctx.font = '600 17px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}`, x + 48, y);
      ctx.fillText(`${car.def.driver} — ${car.def.name}`, x + 96, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(car.finishTime), x + w - 110, y);
      ctx.fillText(formatTime(car.bestLap), x + w - 24, y);
    });
    ctx.textAlign = 'center';
    const btn = state.againButton;
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('RACE AGAIN  (R)', 640, btn.y + 38);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = '#e8e2d4';
    ctx.fillText('Ember Ridge GP — built for the make.fun best racing game bounty', 640, 560);
    ctx.textAlign = 'left';
  }
}
