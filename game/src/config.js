// Crimson Apex — constants: world, track, cars.
// All numbers are the game's own tuning; the track is an original club circuit.
export const WORLD_W = 3200;
export const WORLD_H = 2100;
export const TRACK_WIDTH = 110;
export const TOTAL_LAPS = 3;
export const CHECKPOINTS = 8;

// 15 control points, clockwise, start/finish on the bottom straight heading east.
export const TRACK_POINTS = [
  [258, 1885], [933, 1975], [1683, 1915], [2358, 1735], [2883, 1360],
  [3123, 835], [2958, 385], [2508, 115], [1908, 85], [1458, 265],
  [1008, 130], [483, 205], [153, 610], [63, 1135], [123, 1585],
];

// Player car: crimson #7, fastest on the grid but starts last.
export const PLAYER_SPEC = {
  number: 7, color: '#dc2626', dark: '#991b1b', name: 'YOU',
  accel: 260, brake: 540, maxSpeed: 432, turn: 2.75, skill: 1.0,
};

// AI rivals: blue #12 and yellow #23, slightly slower, start ahead of the player.
export const AI_SPECS = [
  { number: 12, color: '#2563eb', dark: '#1e40af', name: 'AZURE', accel: 250, brake: 520, maxSpeed: 408, turn: 2.6, skill: 0.98 },
  { number: 23, color: '#eab308', dark: '#a16207', name: 'ORIOLE', accel: 240, brake: 500, maxSpeed: 388, turn: 2.5, skill: 0.94 },
];

// Grid: distance behind the start line and lateral offset from the centreline.
// AI #23 sits 50 back, AI #12 100 back, the player 150 back.
export const GRID = [
  { spec: AI_SPECS[1], behind: 50, lateral: 24 },
  { spec: AI_SPECS[0], behind: 100, lateral: -24 },
  { spec: PLAYER_SPEC, behind: 150, lateral: 24, player: true },
];

export const COUNTDOWN_SECONDS = 3.6;
export const BEST_LAP_KEY = 'crimson-apex-best-lap-ms';
