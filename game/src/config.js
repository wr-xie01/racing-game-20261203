// Crimson Apex — constants for the top-down circuit racer.
// All units are world pixels; speeds are pixels per second.
export const STEP = 1 / 60;
export const LAPS = 3;
export const BEST_KEY = 'crimson-apex-best-lap-ms';
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The circuit, clockwise. The start/finish straight is the bottom one,
// heading east from the first point. The loop has a long main straight,
// a right-hand sweeper, a top S-curve and a tight left hairpin.
export const TRACK_POINTS = [
  [258, 1885], [933, 1975], [1683, 1915], [2358, 1735],
  [2883, 1360], [3123, 835], [2958, 385], [2508, 115],
  [1908, 85], [1458, 265], [1008, 130], [483, 205],
  [153, 610], [63, 1135], [123, 1585],
];
// World bounds the track fits in (with a margin for the run-off).
export const WORLD_W = 3200;
export const WORLD_H = 2100;
export const TRACK_WIDTH = 110;
export const TRACK_HALF = TRACK_WIDTH / 2;
export const CHECKPOINTS = 8;

// Player car: quick off the line, top speed a touch above the AI.
export const PLAYER_SPEC = {
  accel: 260, brake: 540, maxSpeed: 432, reverseMax: 130,
  turn: 2.75, grip: 6.5, drag: 0.6, color: '#e33f2e', number: '7',
};
// Two AI rivals: one fast and tidy, one slower but steadier.
export const AI_SPECS = [
  { accel: 250, brake: 520, maxSpeed: 408, reverseMax: 120, turn: 2.6, grip: 6.5, drag: 0.61, color: '#2e6fe3', number: '12', skill: 0.98 },
  { accel: 240, brake: 500, maxSpeed: 388, reverseMax: 120, turn: 2.5, grip: 6.5, drag: 0.62, color: '#e8b92e', number: '23', skill: 0.94 },
];
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// Grass: heavy drag and a low speed cap, the penalty for leaving the road.
export const GRASS = { maxSpeed: 175, drag: 1.7 };

export const COLORS = {
  grass: '#3f7a37',
  grassDark: '#386b31',
  asphalt: '#3a3d42',
  asphaltEdge: '#e8e8e8',
  curbA: '#d8352a',
  curbB: '#f2f2f2',
  dirt: '#8a6f4d',
};
