// Track: a closed Catmull-Rom loop through the control points, resampled to
// uniform ~8 px spacing. Each sample carries its position, distance along the
// loop, tangent angle and curve (the tangent's turn across its neighbours, in
// radians — the raw turn is what the AI's braking and the curb painting use).
import { TRACK_POINTS } from './config.js';

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function createTrack(points = TRACK_POINTS) {
  const n = points.length;
  const SEG = 48;
  const dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < SEG; j++) {
      const t = j / SEG;
      dense.push([
        catmull(p0[0], p1[0], p2[0], p3[0], t),
        catmull(p0[1], p1[1], p2[1], p3[1], t),
      ]);
    }
  }

  // Arc-length resampling to uniform spacing.
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[dense.length];
  const count = Math.max(64, Math.round(length / 8));
  const spacing = length / count;
  const samples = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = i * spacing;
    while (seg < dense.length - 1 && cum[seg + 1] < d) seg++;
    const d0 = cum[seg];
    const d1 = cum[seg + 1];
    const f = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
    const a = dense[seg];
    const b = dense[(seg + 1) % dense.length];
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dist: d, angle: 0, curve: 0, index: i });
  }
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  // Curve is the tangent's turn from one sample to the next (radians).
  // On this track that peaks near 0.05 in the tightest corners — the scale
  // the AI's braking (x2.4) and the curb threshold (0.014) are tuned for.
  for (let i = 0; i < count; i++) {
    const next = samples[(i + 1) % count];
    samples[i].curve = wrapAngle(next.angle - samples[i].angle);
  }

  function wrapDist(d) {
    let r = d % length;
    if (r < 0) r += length;
    return r;
  }

  // The centreline sample at a distance along the loop (wraps).
  function sampleAt(dist) {
    const idx = Math.round(wrapDist(dist) / spacing) % count;
    return samples[idx];
  }

  function lateralOf(s, x, y) {
    const dx = x - s.x;
    const dy = y - s.y;
    // Signed perpendicular distance: cross(tangent, offset).
    return Math.cos(s.angle) * dy - Math.sin(s.angle) * dx;
  }

  function finish(s, x, y) {
    const dx = x - s.x;
    const dy = y - s.y;
    return { index: s.index, lateral: lateralOf(s, x, y), dist: Math.hypot(dx, dy) };
  }

  // Nearest sample over the whole loop (used when the hint is stale, e.g.
  // after a teleport, or to test whether a decoration sits off the road).
  function nearestSampleFull(x, y) {
    let best = samples[0];
    let bestD2 = Infinity;
    for (let i = 0; i < count; i++) {
      const s = samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = s;
      }
    }
    return finish(best, x, y);
  }

  // Nearest sample in a ±48-sample window around a hint index; falls back to
  // a full scan when the window's best is far away (stale hint).
  function nearestSample(x, y, hint) {
    let best = samples[0];
    let bestD2 = Infinity;
    for (let k = hint - 48; k <= hint + 48; k++) {
      const i = ((k % count) + count) % count;
      const s = samples[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = s;
      }
    }
    if (bestD2 > 200 * 200) return nearestSampleFull(x, y);
    return finish(best, x, y);
  }

  // Strongest turn anywhere in the next `aheadPx` of track.
  function curveAhead(index, aheadPx) {
    const steps = Math.ceil(aheadPx / spacing);
    let m = 0;
    for (let k = 0; k <= steps; k++) {
      const c = Math.abs(samples[(index + k) % count].curve);
      if (c > m) m = c;
    }
    return m;
  }

  return { samples, length, spacing, count, sampleAt, nearestSample, nearestSampleFull, curveAhead, wrapDist };
}
