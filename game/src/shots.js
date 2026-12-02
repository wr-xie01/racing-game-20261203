// Screenshot scenes behind ?shot=start|play|overtake|finish. Each one
// plays the real rules forward from a fresh race with the autopilot
// driving the player car, so the frame is what a real race looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FINISH } from './race.js';

const SAMPLE = STEP;

/** Run the race forward for `seconds` of autopilot driving. */
function simulate(race, seconds, aggression) {
  race.phase = 'race';
  const steps = Math.round(seconds / SAMPLE);
  let lastDist = race.cars[0].distance;
  let stuck = 0;
  for (let i = 0; i < steps; i += 1) {
    race.step(SAMPLE, race.autopilot(aggression));
    if (race.phase === 'done') break;
    // If the player has not moved in 3 s (wedged after a collision),
    // put the car back on the racing line a little further on.
    if (i % 180 === 0) {
      if (race.cars[0].distance - lastDist < 10) {
        stuck += 1;
        race.placeOnTrack(race.cars[0], race.cars[0].distance + 60, 200);
      }
      lastDist = race.cars[0].distance;
    }
    void stuck;
  }
}

/** Drive until the player is going fast (a straight), up to `extra` s. */
function waitForSpeed(race, minKmh, extra) {
  const steps = Math.round(extra / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const kmh = Math.round(Math.hypot(race.cars[0].vx, race.cars[0].vy) * 0.55);
    if (kmh >= minKmh) return;
    race.step(SAMPLE, race.autopilot(1.0));
    if (race.phase === 'done') return;
  }
}

/**
 * Stage the named scene and return the screen to draw:
 * 'countdown' (grid, "3"), 'race' (mid-race) or 'done' (results).
 */
export function stageShot(name, race) {
  race.reset();
  if (name === 'finish') {
    // Drive the whole race out, then show the results screen.
    race.phase = 'race';
    for (let i = 0; i < 170 / SAMPLE; i += 1) {
      const events = race.step(SAMPLE, race.autopilot(1.0));
      if (events & EVENT_FINISH) break;
      if (race.phase === 'done') break;
    }
    return { screen: 'done' };
  }
  if (name === 'play') {
    simulate(race, 36, 1.0);
    waitForSpeed(race, 190, 6);
    return { screen: 'race' };
  }
  if (name === 'overtake') {
    // Early in lap 1, still chasing: close up behind the nearest rival
    // ahead and race on just long enough to sit on its tail.
    simulate(race, 10, 1.0);
    const player = race.cars[0];
    let rival = null;
    let gap = Infinity;
    for (const other of [race.cars[1], race.cars[2]]) {
      const g = other.distance - player.distance;
      if (g > 0 && g < gap) {
        gap = g;
        rival = other;
      }
    }
    if (rival) {
      const spd = Math.hypot(rival.vx, rival.vy);
      race.placeOnTrack(player, rival.distance - 55, spd);
    }
    simulate(race, 1.2, 1.0);
    return { screen: 'race' };
  }
  // 'start' (and anything else): the grid at the finish line, countdown 3.
  return { screen: 'countdown', count: 3 };
}
