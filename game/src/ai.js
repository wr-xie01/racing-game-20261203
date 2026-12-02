// AI rivals: chase a point ahead on the centreline, brake for corners,
// and rubber-band a little so the race stays close.
import { curveAhead, sampleAt } from './track.js';
import { forwardSpeed } from './car.js';

export function createAI(car, skill) {
  return { car, skill, steer: 0 };
}

/** Returns the { throttle, brake, steer } input for this AI car. */
export function aiInput(ai, race, dt) {
  const car = ai.car;
  const track = race.track;
  const speed = Math.abs(forwardSpeed(car));
  // Look further ahead the faster we go.
  const look = 130 + speed * 0.45;
  const ahead = sampleAt(track, car.distance + look);
  const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner speed: the tighter the road ahead, the slower the target.
  const curve = curveAhead(track, car.sample, 260);
  let target = car.spec.maxSpeed * (1 - Math.min(0.55, curve * 2.4));
  // Rubber band: catch up when behind the player, ease off when ahead.
  const player = race.cars[0];
  const gap = player.distance - car.distance;
  target *= 1 + Math.max(-0.06, Math.min(0.06, gap / 4000));
  target *= ai.skill;

  const throttle = speed < target ? 1 : 0;
  const brake = speed > target + 25 ? 1 : 0;
  return { throttle, brake, steer };
}

/** Simple autopilot for the player car (used by the screenshot scenes). */
export function autopilotInput(car, track, aggression) {
  const speed = Math.abs(forwardSpeed(car));
  const look = 120 + speed * 0.5;
  const ahead = sampleAt(track, car.distance + look);
  const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const curve = curveAhead(track, car.sample, 240);
  let target = car.spec.maxSpeed * (1 - Math.min(0.5, curve * 2.2)) * aggression;
  return {
    throttle: speed < target ? 1 : 0,
    brake: speed > target + 30 ? 1 : 0,
    steer,
  };
}
