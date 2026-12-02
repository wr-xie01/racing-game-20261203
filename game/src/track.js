// The circuit: a Catmull-Rom loop through TRACK_POINTS, sampled into a
// dense centreline. Everything lap-related reads off the samples:
// checkpoints, the finish line, nearest-point queries and curvature.
import { TRACK_POINTS, TRACK_WIDTH, CHECKPOINTS } from './config.js';

const SAMPLE_STEP = 8;

/** Catmull-Rom point for four control points at parameter t (0..1). */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  // Walk the spline in small steps and keep points ~SAMPLE_STEP apart.
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let t = 0; t < 1; t += 0.02) raw.push(catmull(p0, p1, p2, p3, t));
  }
  const samples = [];
  let acc = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc += d;
    if (acc >= SAMPLE_STEP) {
      acc = 0;
      samples.push({ x: a[0], y: a[1], dist: 0, angle: 0, curve: 0 });
    }
  }
  const count = samples.length;
  // Distance along the loop, tangent angle and local curvature per sample.
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    const s = samples[i];
    s.angle = Math.atan2(b.y - a.y, b.x - a.x);
    // Curvature: how much the tangent turns across the two neighbours.
    const a1 = Math.atan2(samples[i].y - a.y, samples[i].x - a.x);
    const a2 = Math.atan2(b.y - samples[i].y, b.x - samples[i].x);
    let turn = a2 - a1;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    s.curve = Math.abs(turn);
  }
  const checkpoints = [];
  for (let k = 0; k < CHECKPOINTS; k += 1) checkpoints.push(Math.floor((k * count) / CHECKPOINTS));
  return {
    samples, count, length: total, width: TRACK_WIDTH, checkpoints,
    startIndex: 0,
  };
}

/** Sample at a distance along the loop (wraps). */
export function sampleAt(track, dist) {
  const d = ((dist % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  return track.samples[lo];
}

/**
 * Nearest sample to (x, y), searched in a window around `hint` (the last
 * known index) so a car cutting the infield cannot teleport its progress.
 * Returns { index, dist } with dist the lateral distance to the centreline.
 */
export function nearestSample(track, x, y, hint) {
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % track.count) + track.count) % track.count;
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Full-loop nearest search (used once, at reset). */
export function nearestSampleFull(track, x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const s = track.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Worst curvature in the next `ahead` pixels from sample `index`. */
export function curveAhead(track, index, ahead) {
  let worst = 0;
  const steps = Math.ceil(ahead / SAMPLE_STEP);
  for (let k = 0; k < steps; k += 1) {
    const s = track.samples[(index + k) % track.count];
    if (s.curve > worst) worst = s.curve;
  }
  return worst;
}
