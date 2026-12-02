// Ember Ridge GP — the game loop and race state machine: title (pick your car)
// → countdown → three laps against three rivals → results. It wires input,
// physics, AI, particles, sound and the renderer together, and stages the
// deterministic ?shot= scenes the screenshots are taken from.

import { VIEW_W, VIEW_H, RACE_LAPS, CARS, KMH_PER_PXS } from './config.js';
import { Track } from './track.js';
import { Car, separateCars } from './car.js';
import { AiDriver } from './ai.js';
import { Renderer, formatTime } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { readShot, stagedResults } from './shots.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const track = new Track();
const renderer = new Renderer(canvas, track);
const input = new Input(canvas);
const audio = new AudioEngine();
const shot = readShot();
const shotRng = makeRng(7);

const state = {
  phase: 'title', // title | countdown | racing | paused | finished
  cars: [],
  player: null,
  drivers: [],
  positions: [],
  raceTime: 0,
  countdownStep: 0,
  countdownTimer: 0,
  finishTimer: 0,
  message: null,
  messageTimer: 0,
  particles: [],
  skids: [],
  selectedCar: 0,
  carCards: [],
  startButton: { x: 520, y: 452, w: 240, h: 56 },
  againButton: { x: 520, y: 480, w: 240, h: 56 },
  autopilot: false,
  muted: false,
};

function buildCarCards() {
  state.carCards = [0, 1, 2].map((i) => ({
    def: CARS[i],
    selected: i === state.selectedCar,
    x: 290 + i * 240,
    y: 218,
    w: 220,
    h: 210,
  }));
}

function setupRace() {
  const playerDef = CARS[state.selectedCar];
  const rivalDefs = CARS.filter((c) => c !== playerDef);
  // Grid: fastest rival on pole, the player third, the grippy Badger last.
  const order = [rivalDefs[0], rivalDefs[1], playerDef, rivalDefs[2]];
  state.cars = order.map((def, slot) => new Car(def, slot));
  state.player = state.cars[2];
  state.drivers = state.cars.map((car, i) => {
    if (car === state.player) return null;
    return new AiDriver(car, 0.55 + i * 0.14);
  });
  state.cars.forEach((car, slot) => {
    const grid = track.gridSlot(slot);
    car.placeAt(grid.x, grid.y, grid.angle, grid.sample, track.length - (46 + Math.floor(slot / 2) * 52));
  });
  state.raceTime = 0;
  state.particles = [];
  state.skids = [];
  state.message = null;
  state.messageTimer = 0;
  state.finishTimer = 0;
  state.finalLapShown = false;
  state.playerDriver = null;
  updatePositions();
}

function updatePositions() {
  state.positions = [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
}

function showMessage(text, seconds) {
  state.message = text;
  state.messageTimer = seconds;
}

function startCountdown() {
  setupRace();
  state.phase = 'countdown';
  state.countdownStep = 0;
  state.countdownTimer = 0;
  audio.ensure();
  audio.resume();
  audio.countdownTick(false);
}

function finishRace() {
  state.phase = 'finished';
  // Rivals still out there get a projected finish from their pace.
  for (const car of state.cars) {
    if (!car.finished) {
      const remaining = RACE_LAPS * track.length - car.raceDist;
      car.finishTime = state.raceTime + remaining / Math.max(150, car.speed());
      car.finished = true;
    }
  }
  updatePositions();
  audio.fanfare();
  if (statusEl) {
    statusEl.textContent = `Race over. You finished ${state.positions.indexOf(state.player) + 1} of ${state.cars.length}.`;
  }
}

function spawnParticles(dt) {
  for (const car of state.cars) {
    const speed = car.speed();
    if (speed < 40) continue;
    if (car.offTrack) {
      state.particles.push({
        x: car.x, y: car.y,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
        life: 0.7, maxLife: 0.7, size: 5 + Math.random() * 5,
        color: '#c9a06a', kind: 'dust',
      });
    }
    if (car.drifting) {
      const bx = car.x - Math.cos(car.angle) * 12;
      const by = car.y - Math.sin(car.angle) * 12;
      state.particles.push({
        x: bx, y: by,
        vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24,
        life: 0.55, maxLife: 0.55, size: 4 + Math.random() * 4,
        color: '#d8d8d8', kind: 'smoke',
      });
    }
    if (car.scraping) {
      state.particles.push({
        x: car.x, y: car.y,
        vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
        life: 0.3, maxLife: 0.3, size: 2,
        color: '#ffd23e', kind: 'spark',
      });
    }
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function updateParticles(dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateSkids(dt) {
  for (const car of state.cars) {
    if (!car.drifting || car.speed() < 120) continue;
    const px = car.x - Math.cos(car.angle) * 12;
    const py = car.y - Math.sin(car.angle) * 12;
    const prev = car._skidPrev;
    if (prev) {
      state.skids.push({
        x1: prev.x, y1: prev.y, x2: px, y2: py, alpha: 1,
      });
    }
    car._skidPrev = { x: px, y: py };
  }
  for (const car of state.cars) {
    if (!car.drifting) car._skidPrev = null;
  }
  for (const s of state.skids) s.alpha -= dt * 0.12;
  state.skids = state.skids.filter((s) => s.alpha > 0);
  if (state.skids.length > 600) state.skids.splice(0, state.skids.length - 600);
}

function stepRace(dt) {
  state.raceTime += dt;
  const player = state.player;
  // Player: keyboard, or the autopilot in the play screenshot.
  let playerInput;
  if (state.autopilot) {
    if (!state.playerDriver) state.playerDriver = new AiDriver(player, 0.8);
    playerInput = state.playerDriver.drive(dt, track, player.raceDist, shotRng);
  } else {
    playerInput = input.drive();
  }
  player.step(playerInput, dt, track, state.raceTime, RACE_LAPS);
  for (let i = 0; i < state.cars.length; i++) {
    const car = state.cars[i];
    if (car === player) continue;
    const drv = state.drivers[i];
    car.step(drv.drive(dt, track, player.raceDist, shotRng), dt, track, state.raceTime, RACE_LAPS);
  }
  separateCars(state.cars);
  updatePositions();
  // Final-lap callout.
  if (player.lap === RACE_LAPS - 1 && !state.finalLapShown) {
    state.finalLapShown = true;
    showMessage('FINAL LAP!', 2.2);
  }
  if (player.finished && state.finishTimer <= 0) {
    state.finishTimer = 1.2;
    showMessage('FINISH!', 1.2);
  }
  if (state.finishTimer > 0) {
    state.finishTimer -= dt;
    if (state.finishTimer <= 0) finishRace();
  }
  spawnParticles(dt);
  updateParticles(dt);
  updateSkids(dt);
  audio.update(
    Math.min(1, player.speed() / player.def.topSpeed),
    player.drifting,
    playerInput.throttle,
  );
  if (statusEl && Math.floor(state.raceTime * 2) !== state._lastStatus) {
    state._lastStatus = Math.floor(state.raceTime * 2);
    const pos = state.positions.indexOf(player) + 1;
    statusEl.textContent = `Lap ${Math.min(player.lap + 1, RACE_LAPS)} of ${RACE_LAPS}, position ${pos} of ${state.cars.length}, ${Math.round(player.speed() * KMH_PER_PXS)} kilometres per hour.`;
  }
}

// ---- screenshot staging -------------------------------------------------

function stagePlayShot() {
  // Mid-race, lap 2, the field bunched: cars pre-placed around the esses.
  // raceDist 2L + arc means two line crossings behind them: on lap 2.
  setupRace();
  state.raceTime = 52.4;
  const arcs = [0.42, 0.415, 0.425, 0.41];
  state.cars.forEach((car, i) => {
    const arc = arcs[i] * track.length;
    const idx = track.sampleAtArc(arc);
    const lat = (i % 2 === 0 ? -1 : 1) * 12;
    car.placeAt(
      track.x[idx] + -track.ty[idx] * lat,
      track.y[idx] + track.tx[idx] * lat,
      Math.atan2(track.ty[idx], track.tx[idx]),
      idx,
      2 * track.length + arc,
    );
    car.crossings = 2;
    car.lapsCompleted = 1;
    car.lap = 1;
    car.lapStart = state.raceTime;
    car.vx = Math.cos(car.angle) * 430;
    car.vy = Math.sin(car.angle) * 430;
  });
  state.autopilot = true;
  state.phase = 'racing';
  updatePositions();
}

function stageEndShot() {
  // A finished race: cars parked past the line, results table up.
  setupRace();
  const results = stagedResults();
  const order = ['Vex', 'You', 'Mira', 'Juno'];
  state.cars.forEach((car, i) => {
    // Parked mid-way along the start straight, clear of the HUD panels.
    const idx = track.sampleAtArc(320 + i * 42);
    car.placeAt(
      track.x[idx], track.y[idx],
      Math.atan2(track.ty[idx], track.tx[idx]),
      idx, RACE_LAPS * track.length,
    );
    car.lap = RACE_LAPS - 1;
    car.finished = true;
  });
  for (const r of results) {
    const car = state.cars.find((c) => c.def.driver === r.driver);
    car.finishTime = r.total;
    car.bestLap = r.best;
  }
  state.raceTime = 163.55;
  state.phase = 'finished';
  updatePositions();
  state.positions.sort((a, b) => order.indexOf(a.def.driver) - order.indexOf(b.def.driver));
}

// ---- menus ---------------------------------------------------------------

function handleTitleClicks() {
  for (const c of input.consumeClicks()) {
    for (let i = 0; i < state.carCards.length; i++) {
      const card = state.carCards[i];
      if (c.x >= card.x && c.x <= card.x + card.w && c.y >= card.y && c.y <= card.y + card.h) {
        state.selectedCar = i;
        buildCarCards();
        audio.ensure();
        audio.beep(660, 0.08);
      }
    }
    const b = state.startButton;
    if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
      startCountdown();
      return;
    }
  }
  if (input.pressed('Enter')) startCountdown();
  if (input.pressed('Digit1') || input.pressed('Numpad1')) { state.selectedCar = 0; buildCarCards(); }
  if (input.pressed('Digit2') || input.pressed('Numpad2')) { state.selectedCar = 1; buildCarCards(); }
  if (input.pressed('Digit3') || input.pressed('Numpad3')) { state.selectedCar = 2; buildCarCards(); }
}

function handleResultsInput() {
  for (const c of input.consumeClicks()) {
    const b = state.againButton;
    if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
      startCountdown();
      return;
    }
  }
  if (input.pressed('KeyR') || input.pressed('Enter')) startCountdown();
}

function handleGlobalKeys() {
  if (input.pressed('KeyM')) {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (input.pressed('KeyP')) {
    if (state.phase === 'racing') state.phase = 'paused';
    else if (state.phase === 'paused') state.phase = 'racing';
  }
}

// ---- boot -----------------------------------------------------------------

buildCarCards();
setupRace();
state.finalLapShown = false;

if (shot === 'play') {
  stagePlayShot();
} else if (shot === 'end') {
  stageEndShot();
} else {
  state.phase = 'title';
}

// First gesture wakes the audio (browsers require it).
window.addEventListener('keydown', () => { audio.ensure(); audio.resume(); }, { once: true });
window.addEventListener('mousedown', () => { audio.ensure(); audio.resume(); }, { once: true });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  handleGlobalKeys();
  if (state.messageTimer > 0) state.messageTimer -= dt;
  else state.message = null;

  if (state.phase === 'title') {
    handleTitleClicks();
  } else if (state.phase === 'countdown') {
    state.countdownTimer += dt;
    const step = Math.floor(state.countdownTimer / 0.75);
    if (step !== state.countdownStep) {
      state.countdownStep = step;
      if (step < 3) audio.countdownTick(false);
      else audio.countdownTick(true);
    }
    if (state.countdownTimer >= 3 * 0.75) {
      state.phase = 'racing';
      state.raceTime = 0;
      showMessage('GO!', 0.9);
    }
  } else if (state.phase === 'racing') {
    input.consumeClicks(); // clicks do nothing mid-race; don't let them pile up
    stepRace(dt);
  } else if (state.phase === 'finished') {
    handleResultsInput();
    updateParticles(dt);
  }
  renderer.draw(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
