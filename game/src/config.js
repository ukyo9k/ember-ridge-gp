// Ember Ridge GP — configuration: canvas, race rules, cars, physics tuning.
// Every number here is original tuning for this game.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const RACE_LAPS = 3;
export const ROAD_HALF_WIDTH = 36;
export const CAR_COUNT = 4;

// Display speed: world px/s multiplied by this reads as km/h.
export const KMH_PER_PXS = 0.42;

// The circuit lives in a 1200 x 680 world; the camera fits it whole.
export const WORLD_W = 1200;
export const WORLD_H = 680;

// Closed-loop control points, clockwise, starting on the start/finish straight.
// Shape: long bottom straight, tight right-hand hairpin, top esses,
// sweeping top-left, big left carousel back onto the straight.
export const TRACK_POINTS = [
  [300, 600], [560, 612], [860, 600], [1010, 560], [1105, 470],
  [1115, 330], [1040, 215], [880, 165], [720, 150], [600, 205],
  [520, 150], [380, 130], [230, 165], [130, 260], [95, 380],
  [130, 500], [180, 555],
];

export const TRACK_SAMPLES_PER_SEGMENT = 48;

// Car roster. The player picks one of the first three; the AI drives the rest
// plus a fourth rival. Each car plays differently: top speed vs grip vs punch.
export const CARS = [
  {
    id: 'comet', name: 'Ember Comet', driver: 'You', color: '#ff7a1a',
    dark: '#c24e00', accent: '#ffd23e', topSpeed: 520, accel: 430,
    grip: 8.0, steer: 2.45, shape: 'balanced',
  },
  {
    id: 'falcon', name: 'Dusk Falcon', driver: 'Vex', color: '#22d3ee',
    dark: '#0e7490', accent: '#f0f9ff', topSpeed: 565, accel: 380,
    grip: 6.4, steer: 2.15, shape: 'long',
  },
  {
    id: 'badger', name: 'Ridge Badger', driver: 'Mira', color: '#a3e635',
    dark: '#4d7c0f', accent: '#1c1917', topSpeed: 485, accel: 470,
    grip: 10.5, steer: 2.8, shape: 'stubby',
  },
  {
    id: 'wasp', name: 'Cinder Wasp', driver: 'Juno', color: '#e879f9',
    dark: '#86198f', accent: '#fdf4ff', topSpeed: 540, accel: 410,
    grip: 7.2, steer: 2.6, shape: 'balanced',
  },
];

export const PHYSICS = {
  brake: 760,
  reverseMax: 130,
  drag: 0.22,
  offTrackDrag: 1.15,
  offTrackTopSpeed: 265,
  offTrackAccel: 0.45,
  handbrakeGrip: 2.1,
  wallBounce: 0.35,
  latAccelMax: 940,
  aiLookaheadTime: 0.85,
  aiRubberBand: 0.07,
};

export const COLORS = {
  sandA: '#e8b06a',
  sandB: '#df9d4e',
  asphalt: '#3a3f4a',
  asphaltEdge: '#23262e',
  curbRed: '#d43d2a',
  curbWhite: '#f5f0e6',
  lineWhite: 'rgba(245,240,230,0.55)',
  grassTuft: '#7a9a4d',
  rock: '#8a6f52',
  cactus: '#4d7c4f',
  hudPanel: 'rgba(12,14,20,0.78)',
  hudText: '#f5f0e6',
  hudAccent: '#ffb347',
  gold: '#ffd23e',
};
