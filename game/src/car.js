// Car physics, shared by the player and the AI: arcade grip model.
// Velocity is a vector; grip pulls it toward the heading so the car
// drifts a little in hard corners instead of snapping around.
import { GRASS, TRACK_HALF } from './config.js';
import { nearestSample } from './track.js';

export function createCar(spec, x, y, angle) {
  return {
    spec, x, y, angle,
    vx: 0, vy: 0,
    steer: 0, throttle: 0, brake: 0,
    offTrack: false, slipping: false,
    sample: 0, distance: 0, lap: 1,
    checkpoints: 0, finished: false, finishTime: 0,
  };
}

/** Signed speed along the car's heading. */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function speedKmh(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * 0.55);
}

/**
 * One physics step. Input: throttle 0..1, brake 0..1, steer -1..1.
 * Returns nothing; the car is updated in place.
 */
export function stepCar(car, input, dt, track) {
  const spec = car.spec;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const fwd = forwardSpeed(car);
  const spd = Math.hypot(car.vx, car.vy);

  // Steering: stronger at speed, none standing still, weaker reversing.
  const speedFactor = Math.min(Math.abs(fwd) / 150, 1);
  const dir = fwd >= 0 ? 1 : -1;
  car.angle += input.steer * spec.turn * speedFactor * dir * dt;

  // Engine and brakes along the (new) heading.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  if (input.throttle > 0) {
    car.vx += nx * spec.accel * input.throttle * dt;
    car.vy += ny * spec.accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (fwd > 5) {
      car.vx -= nx * spec.brake * input.brake * dt;
      car.vy -= ny * spec.brake * input.brake * dt;
    } else {
      // Standing still (or nearly): brake becomes reverse.
      car.vx -= nx * spec.accel * 0.55 * input.brake * dt;
      car.vy -= ny * spec.accel * 0.55 * input.brake * dt;
    }
  }

  // Grip: kill lateral velocity, keep forward velocity; drag on top.
  const f2 = car.vx * nx + car.vy * ny;
  const lx = car.vx - f2 * nx;
  const ly = car.vy - f2 * ny;
  const gripKeep = Math.exp(-spec.grip * dt);
  car.slipping = Math.hypot(lx, ly) > 60 && spd > 200;
  car.vx = f2 * nx + lx * gripKeep;
  car.vy = f2 * ny + ly * gripKeep;

  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > TRACK_HALF + 4;
  const cap = car.offTrack ? GRASS.maxSpeed : spec.maxSpeed;
  const drag = car.offTrack ? GRASS.drag : spec.drag;
  const dragKeep = Math.exp(-drag * dt);
  car.vx *= dragKeep;
  car.vy *= dragKeep;
  // Cap speed (reverse is capped by its own smaller limit).
  const s2 = Math.hypot(car.vx, car.vy);
  const fwd2 = car.vx * nx + car.vy * ny;
  const limit = fwd2 < 0 ? spec.reverseMax : cap;
  if (s2 > limit) {
    car.vx *= limit / s2;
    car.vy *= limit / s2;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Continuous progress along the loop (monotonic: never goes backwards).
  const s = track.samples[car.sample];
  let target = s.dist;
  const prev = car.distance % track.length;
  let delta = target - prev;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  if (delta > 0) car.distance += delta;
}

/** Push two overlapping cars apart and damp their relative velocity. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 36;
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const ux = dx / d;
  const uy = dy / d;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  // Exchange a little velocity along the contact normal.
  const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
  if (rel < 0) {
    const imp = -rel * 0.4;
    a.vx -= ux * imp;
    a.vy -= uy * imp;
    b.vx += ux * imp;
    b.vy += uy * imp;
  }
}
