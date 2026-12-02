// Car: arcade grip physics and car-to-car separation.
// A car is { x, y, angle, vx, vy, sample, distance, lap, lapsDone, passed,
// lastCp, finished, finishTime, offTrack } plus its tuning spec.
import { TRACK_WIDTH } from './config.js';

const OFF_TRACK_LATERAL = TRACK_WIDTH / 2 + 4; // 59 px from the centreline
const GRASS_MAX_SPEED = 175; // px/s — the grass cap (~96 km/h)
const REVERSE_MAX_SPEED = 130; // px/s

export function createCar(spec) {
  return {
    spec,
    number: spec.number,
    color: spec.color,
    dark: spec.dark,
    name: spec.name,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    sample: 0, distance: 0,
    lap: 1, lapsDone: 0, passed: new Set(), lastCp: 0,
    finished: false, finishTime: 0,
    offTrack: false,
    steer: 0, // last steering input, for skid marks and sound
  };
}

export function carSpeed(car) {
  return Math.hypot(car.vx, car.vy);
}

export function carSpeedKmh(car) {
  return carSpeed(car) * 0.55;
}

// One fixed step. input = { throttle: 0..1, brake: 0..1, steer: -1..1 }.
export function stepCar(car, input, dt, track) {
  const ax = Math.cos(car.angle);
  const ay = Math.sin(car.angle);
  const fwd = car.vx * ax + car.vy * ay;

  // Steering bites harder the faster the car travels forward, and reverses
  // when the car travels backwards.
  const grip = Math.min(Math.abs(fwd) / 150, 1) * (fwd >= 0 ? 1 : -1);
  car.angle += input.steer * car.spec.turn * grip * dt;
  car.steer = input.steer;

  // Recompute the heading after steering, then apply throttle / brake.
  const hx = Math.cos(car.angle);
  const hy = Math.sin(car.angle);
  const fwdNow = car.vx * hx + car.vy * hy;
  if (input.throttle > 0) {
    car.vx += hx * car.spec.accel * input.throttle * dt;
    car.vy += hy * car.spec.accel * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (fwdNow > 10) {
      car.vx -= hx * car.spec.brake * input.brake * dt;
      car.vy -= hy * car.spec.brake * input.brake * dt;
    } else {
      // Nearly stopped: the brake pedal reverses the car, gently.
      car.vx -= hx * car.spec.accel * 0.55 * input.brake * dt;
      car.vy -= hy * car.spec.accel * 0.55 * input.brake * dt;
    }
  }

  // Grip: the velocity is pulled toward the heading; the sideways part
  // decays with exp(-6.5 dt) so the car drifts a little, then sticks.
  const fwd2 = car.vx * hx + car.vy * hy;
  const lat = car.vx * -hy + car.vy * hx;
  const keep = Math.exp(-6.5 * dt);
  car.vx = hx * fwd2 + -hy * lat * keep;
  car.vy = hy * fwd2 + hx * lat * keep;

  // Drag: light on the road, heavy on the grass.
  const drag = Math.exp(-(car.offTrack ? 1.7 : 0.6) * dt);
  car.vx *= drag;
  car.vy *= drag;

  // Speed caps: road, grass, and reversing.
  const fwd3 = car.vx * hx + car.vy * hy;
  const maxSpeed = fwd3 >= 0 ? (car.offTrack ? GRASS_MAX_SPEED : car.spec.maxSpeed) : REVERSE_MAX_SPEED;
  const speed = Math.hypot(car.vx, car.vy);
  if (speed > maxSpeed) {
    car.vx *= maxSpeed / speed;
    car.vy *= maxSpeed / speed;
  }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position: nearest sample, lateral offset, forward progress.
  const near = track.nearestSample(car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = Math.abs(near.lateral) > OFF_TRACK_LATERAL;
  const inLap = track.wrapDist(car.distance);
  let delta = track.wrapDist(near.index * track.spacing - inLap);
  if (delta > track.length / 2) delta -= track.length;
  if (delta > 0) car.distance += delta;
}

// Push overlapping cars apart (min centre distance 36) and trade a little
// velocity along the line between them, so contact reads as a nudge.
export function separateCars(cars) {
  const MIN = 36;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d >= MIN) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (MIN - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const kick = -along * 0.4;
        a.vx -= nx * kick;
        a.vy -= ny * kick;
        b.vx += nx * kick;
        b.vy += ny * kick;
      }
    }
  }
}
