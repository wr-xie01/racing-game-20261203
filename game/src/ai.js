// AI: follow the centreline with a speed-dependent lookahead, brake early
// for corners, and rubber-band gently toward the player so the field stays
// close for a whole race. The autopilot is the same driving with full
// aggression and no rubber band.

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Steering + pedals for one car. ctx = { track, player, cars, aggression }.
// aggression 1.0 = full pace (autopilot); the AI rivals run at their skill.
//
// Overtaking: when a slower car sits on the racing line ahead, the driver
// pulls out to one side to pass it instead of sitting on its bumper and
// shoving it along. Without this the field locks into a train — the car
// behind keeps its nose on the leader and never gets past.
export function driveInput(car, ctx) {
  const track = ctx.track;
  const speed = Math.hypot(car.vx, car.vy);

  // Find a car directly ahead on the line, close enough to matter.
  let passOffset = 0;
  if (ctx.cars) {
    const hx = Math.cos(car.angle);
    const hy = Math.sin(car.angle);
    let best = null;
    for (const other of ctx.cars) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const fwd = dx * hx + dy * hy;
      if (fwd <= 0 || fwd > 170) continue;
      const side = -dx * hy + dy * hx;
      if (Math.abs(side) > 42) continue;
      if (!best || fwd < best.fwd) best = { fwd, side };
    }
    if (best) passOffset = best.side >= 0 ? -42 : 42;
  }
  if (car.passOffset === undefined) car.passOffset = 0;
  car.passOffset += (passOffset - car.passOffset) * 0.08;

  // Look ahead along the centreline: further when faster, shifted sideways
  // while passing.
  const look = 130 + speed * 0.45;
  const target = track.sampleAt(car.distance + look);
  const px = -Math.sin(target.angle);
  const py = Math.cos(target.angle);
  const tx = target.x + px * car.passOffset;
  const ty = target.y + py * car.passOffset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.2, -1, 1);

  // Corner speed: the strongest turn in the next 260 px of track.
  const curve = track.curveAhead(car.sample, 260);
  let targetSpeed = car.spec.maxSpeed * (1 - Math.min(0.55, curve * 2.4));
  targetSpeed *= car.spec.skill;
  if (ctx.aggression !== undefined) targetSpeed *= ctx.aggression;

  // Rubber band: up to ±6% by the gap to the player, so a rival that falls
  // behind catches up and one that pulls away eases off.
  if (ctx.player && ctx.player !== car) {
    const gap = ctx.player.distance - car.distance;
    targetSpeed *= 1 + clamp(gap / 1500, -1, 1) * 0.06;
  }

  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 25 ? 1 : 0;
  return { throttle, brake, steer };
}

// The autopilot drives the player's car at full pace, no rubber band.
export function autopilotInput(car, ctx) {
  return driveInput(car, { track: ctx.track, player: null, cars: ctx.cars, aggression: 1.0 });
}
