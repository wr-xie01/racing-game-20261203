// Race state: the cars, laps, checkpoints, timers, particles and the
// seeded decorations. The player is cars[0]; the two AI rivals follow.
import { LAPS, CHECKPOINTS, PLAYER_SPEC, AI_SPECS, STEP, TRACK_HALF, WORLD_W, WORLD_H } from './config.js';
import { buildTrack, sampleAt, nearestSampleFull } from './track.js';
import { createCar, stepCar, separateCars, forwardSpeed } from './car.js';
import { createAI, aiInput, autopilotInput } from './ai.js';

export const EVENT_CHECKPOINT = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRace(seed) {
  const track = buildTrack();
  const race = {
    track, seed,
    cars: [], ais: [],
    phase: 'grid', // grid | race | done
    raceTime: 0, lapStart: 0,
    lapTimes: [], bestLapMs: 0,
    events: 0,
    skids: [], dust: [],
    decorations: null,
    countdownLeft: 0,
  };

  function gridSlot(car, back, lateral) {
    const dist = track.length - back;
    const s = sampleAt(track, dist);
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    car.x = s.x + nx * lateral;
    car.y = s.y + ny * lateral;
    car.angle = s.angle;
    car.vx = 0;
    car.vy = 0;
    car.sample = nearestSampleFull(track, car.x, car.y).index;
    car.distance = dist;
    car.startDistance = dist;
    car.lap = 1;
    car.lapsDone = 0;
    car.passed = new Set();
    car.lastCp = -1;
    car.finished = false;
    car.finishTime = 0;
  }

  race.reset = function () {
    race.cars = [];
    race.ais = [];
    const player = createCar(PLAYER_SPEC, 0, 0, 0);
    const ai1 = createCar(AI_SPECS[0], 0, 0, 0);
    const ai2 = createCar(AI_SPECS[1], 0, 0, 0);
    race.cars = [player, ai1, ai2];
    race.ais = [createAI(ai1, AI_SPECS[0].skill), createAI(ai2, AI_SPECS[1].skill)];
    gridSlot(ai2, 50, 24);
    gridSlot(ai1, 100, -24);
    gridSlot(player, 150, 24);
    race.phase = 'grid';
    race.raceTime = 0;
    race.lapStart = 0;
    race.lapTimes = [];
    race.events = 0;
    race.skids = [];
    race.dust = [];
    race.countdownLeft = 0;
    race.decorations = makeDecorations(track, mulberry32(seed));
  };

  /** Put a car back on the centreline at a distance along the loop. */
  race.placeOnTrack = function (car, dist, speed) {
    const s = sampleAt(track, dist);
    car.x = s.x;
    car.y = s.y;
    car.angle = s.angle;
    car.vx = Math.cos(s.angle) * speed;
    car.vy = Math.sin(s.angle) * speed;
    car.sample = nearestSampleFull(track, car.x, car.y).index;
    car.distance = ((dist % track.length) + track.length) % track.length;
  };

  function lapProgress(car) {
    return car.distance - car.startDistance;
  }

  function checkLap(car) {
    const lapLen = track.length;
    const prog = lapProgress(car);
    const inLap = ((prog % lapLen) + lapLen) % lapLen;
    const cp = Math.floor(inLap / (lapLen / CHECKPOINTS));
    if (cp !== car.lastCp) {
      car.lastCp = cp;
      car.passed.add(cp);
      if (car === race.cars[0]) race.events |= EVENT_CHECKPOINT;
    }
    const done = Math.floor(prog / lapLen);
    if (done > car.lapsDone && car.passed.size >= CHECKPOINTS) {
      car.lapsDone = done;
      car.passed.clear();
      car.lastCp = -1;
      if (car === race.cars[0]) {
        const lapMs = Math.round((race.raceTime - race.lapStart) * 1000);
        race.lapTimes.push(lapMs);
        race.lapStart = race.raceTime;
        race.events |= EVENT_LAP;
      }
      if (car.lapsDone >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.raceTime;
        if (car === race.cars[0]) race.events |= EVENT_FINISH;
      }
    }
    car.lap = Math.min(LAPS, car.lapsDone + 1);
  }

  /** 1-based position of a car by progress (finished cars by finish time). */
  race.positionOf = function (car) {
    // Absolute distance along the loop: the grid slots sit at different
    // distances, so this ranks the grid correctly (player starts 3rd).
    const score = (c) => (c.finished ? 1e9 - c.finishTime : c.distance);
    let pos = 1;
    for (const other of race.cars) {
      if (other !== car && score(other) > score(car)) pos += 1;
    }
    return pos;
  };

  race.step = function (dt, playerInput) {
    if (race.phase !== 'race') return 0;
    race.raceTime += dt;
    const player = race.cars[0];
    stepCar(player, playerInput, dt, track);
    for (const ai of race.ais) {
      stepCar(ai.car, aiInput(ai, race, dt), dt, track);
    }
    separateCars(race.cars[0], race.cars[1]);
    separateCars(race.cars[0], race.cars[2]);
    separateCars(race.cars[1], race.cars[2]);
    for (const car of race.cars) checkLap(car);
    // Skid marks and grass dust.
    for (const car of race.cars) {
      const spd = Math.hypot(car.vx, car.vy);
      if (car.slipping && spd > 200) {
        const bx = car.x - Math.cos(car.angle) * 14;
        const by = car.y - Math.sin(car.angle) * 14;
        race.skids.push({ x: bx, y: by, angle: car.angle, life: 1 });
        if (race.skids.length > 500) race.skids.shift();
      }
      if (car.offTrack && spd > 80 && Math.random() < 0.5) {
        race.dust.push({ x: car.x, y: car.y, r: 6 + Math.random() * 8, life: 1 });
        if (race.dust.length > 200) race.dust.shift();
      }
    }
    for (const s of race.skids) s.life -= dt * 0.12;
    race.skids = race.skids.filter((s) => s.life > 0);
    for (const d of race.dust) {
      d.life -= dt * 1.4;
      d.r += dt * 14;
    }
    race.dust = race.dust.filter((d) => d.life > 0);
    if (player.finished) race.phase = 'done';
    const events = race.events;
    race.events = 0;
    return events;
  };

  /** Autopilot input for the player car (screenshot scenes). */
  race.autopilot = function (aggression) {
    return autopilotInput(race.cars[0], track, aggression);
  };

  race.reset();
  return race;
}

/** Trees, bushes, tyre stacks and a grandstand, kept off the road. */
function makeDecorations(track, rng) {
  const trees = [];
  const bushes = [];
  const tyres = [];
  for (let i = 0; i < 260 && trees.length < 90; i += 1) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    const near = nearestSampleFull(track, x, y);
    if (near.dist > TRACK_HALF + 55) trees.push({ x, y, r: 14 + rng() * 16 });
  }
  for (let i = 0; i < 160 && bushes.length < 60; i += 1) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 60 + rng() * (WORLD_H - 120);
    const near = nearestSampleFull(track, x, y);
    if (near.dist > TRACK_HALF + 30) bushes.push({ x, y, r: 5 + rng() * 7 });
  }
  // Tyre stacks guard the outside of the tightest corners.
  for (let i = 0; i < track.count; i += 12) {
    const s = track.samples[i];
    if (s.curve > 0.02 && tyres.length < 14) {
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const side = (i % 24 < 12 ? 1 : -1);
      tyres.push({ x: s.x + nx * side * (TRACK_HALF + 26), y: s.y + ny * side * (TRACK_HALF + 26) });
    }
  }
  // Grandstand beside the main straight, just past the finish line.
  const start = track.samples[40];
  const nx = -Math.sin(start.angle);
  const ny = Math.cos(start.angle);
  const grandstand = { x: start.x + nx * (TRACK_HALF + 120), y: start.y + ny * (TRACK_HALF + 120), angle: start.angle };
  return { trees, bushes, tyres, grandstand };
}
