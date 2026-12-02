// Race: lap + checkpoint bookkeeping, timers, particles and the seeded
// trackside decorations. One Race owns the track and the three cars.
import { createTrack } from './track.js';
import { createCar, stepCar, separateCars, carSpeedKmh } from './car.js';
import { CHECKPOINTS, COUNTDOWN_SECONDS, GRID, TOTAL_LAPS, WORLD_W, WORLD_H } from './config.js';

// Deterministic PRNG for decorations and any seeded placement.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatTime(ms) {
  if (ms === null || ms === undefined || !isFinite(ms)) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const mm = total % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

export class Race {
  constructor() {
    this.track = createTrack();
    this.cars = [];
    this.player = null;
    this.phase = 'title'; // title | countdown | racing | paused | done
    this.pausedFrom = null;
    this.countdownT = 0;
    this.countdownShown = '';
    this.raceTime = 0; // seconds since GO
    this.lapTimes = []; // player lap times, ms
    this.lapStartTime = 0;
    this.bestLapMs = null;
    this.skids = []; // {x, y, angle, life}
    this.dust = []; // {x, y, r, life}
    this.decorations = [];
    this.toastText = '';
    this.toastUntil = 0;
    this.timeScale = 1;
    this.onLap = null; // (lapIndex, timeMs) => void
    this.onCheckpoint = null; // () => void
    this.onFinish = null; // () => void
    this.onCountdown = null; // (text) => void
    try {
      const stored = localStorage.getItem('crimson-apex-best-lap-ms');
      if (stored !== null) this.bestLapMs = Number(stored);
    } catch {
      this.bestLapMs = null;
    }
  }

  reset(seed = 1) {
    const track = this.track;
    this.cars = GRID.map((slot) => {
      const car = createCar(slot.spec);
      car.isPlayer = !!slot.player;
      const s = track.sampleAt(-slot.behind);
      const px = -Math.sin(s.angle);
      const py = Math.cos(s.angle);
      car.x = s.x + px * slot.lateral;
      car.y = s.y + py * slot.lateral;
      car.angle = s.angle;
      car.distance = -slot.behind;
      car.sample = s.index;
      const inLap = mod(car.distance, track.length);
      car.lastCp = Math.floor(inLap / (track.length / CHECKPOINTS));
      car.passed = new Set([car.lastCp]);
      car.lap = 1;
      return car;
    });
    this.player = this.cars.find((c) => c.isPlayer);
    // The player is cars[0]: the test harness and the shot driver both
    // drive and teleport cars[0], and the HUD shows the player's laps.
    this.cars = [this.player, ...this.cars.filter((c) => !c.isPlayer)];
    this.phase = 'title';
    this.countdownT = COUNTDOWN_SECONDS;
    this.countdownShown = '';
    this.raceTime = 0;
    this.lapTimes = [];
    this.lapStartTime = 0;
    this.skids = [];
    this.dust = [];
    this.toastText = '';
    this.toastUntil = 0;
    this.timeScale = 1;
    this.decorations = this.buildDecorations(seed);
  }

  buildDecorations(seed) {
    const rand = mulberry32(seed);
    const track = this.track;
    const list = [];
    const put = (type, x, y, extra) => {
      const near = track.nearestSampleFull(x, y);
      if (Math.abs(near.lateral) < 95) return false; // keep it off the road
      list.push({ type, x, y, ...(extra || {}) });
      return true;
    };
    for (let i = 0; i < 90 && list.filter((d) => d.type === 'tree').length < 42; i++) {
      put('tree', 60 + rand() * (WORLD_W - 120), 60 + rand() * (WORLD_H - 120), { r: 13 + rand() * 9 });
    }
    for (let i = 0; i < 60 && list.filter((d) => d.type === 'bush').length < 24; i++) {
      put('bush', 60 + rand() * (WORLD_W - 120), 60 + rand() * (WORLD_H - 120), { r: 7 + rand() * 5 });
    }
    for (let i = 0; i < 40 && list.filter((d) => d.type === 'tyres').length < 14; i++) {
      put('tyres', 60 + rand() * (WORLD_W - 120), 60 + rand() * (WORLD_H - 120), { r: 9 + rand() * 3 });
    }
    // Grandstand south of the main straight, facing the start/finish line.
    put('grandstand', 1600, 2042, { w: 420, h: 64 });
    return list;
  }

  startCountdown() {
    this.phase = 'countdown';
    this.countdownT = COUNTDOWN_SECONDS;
    this.countdownShown = '';
  }

  startRace() {
    this.phase = 'racing';
    this.raceTime = 0;
    this.lapStartTime = 0;
  }

  pause() {
    if (this.phase === 'racing' || this.phase === 'countdown') {
      this.pausedFrom = this.phase;
      this.phase = 'paused';
    }
  }

  resume() {
    if (this.phase === 'paused' && this.pausedFrom) {
      this.phase = this.pausedFrom;
      this.pausedFrom = null;
    }
  }

  // Put a car back on the centreline at a distance along the track, rolling
  // at a speed. Lap bookkeeping is left untouched: this is a rescue, not a
  // restart, so a car placed mid-race keeps the checkpoints it already has.
  placeOnTrack(car, distance, speed) {
    const s = this.track.sampleAt(distance);
    car.x = s.x;
    car.y = s.y;
    car.angle = s.angle;
    car.vx = Math.cos(s.angle) * speed;
    car.vy = Math.sin(s.angle) * speed;
    car.distance = distance;
    car.sample = s.index;
    car.offTrack = false;
    const inLap = mod(distance, this.track.length);
    car.lastCp = Math.floor(inLap / (this.track.length / CHECKPOINTS));
  }

  toast(text, seconds = 2) {
    this.toastText = text;
    this.toastUntil = this.raceTime + seconds;
  }

  bestLap() {
    if (this.lapTimes.length === 0) return this.bestLapMs;
    const runBest = Math.min(...this.lapTimes);
    if (this.bestLapMs === null) return runBest;
    return Math.min(this.bestLapMs, runBest);
  }

  // Position by absolute distance; a finished car ranks by its finish time.
  positionOf(car) {
    const score = (c) => (c.finished ? 1e9 - c.finishTime : c.distance);
    const mine = score(car);
    let pos = 1;
    for (const other of this.cars) {
      if (other !== car && score(other) > mine) pos++;
    }
    return pos;
  }

  stepCountdown(dt) {
    const prev = this.countdownShown;
    this.countdownT -= dt;
    const t = this.countdownT;
    const shown = t > 2.6 ? '3' : t > 1.6 ? '2' : t > 0.6 ? '1' : 'GO';
    if (shown !== prev) {
      this.countdownShown = shown;
      if (this.onCountdown) this.onCountdown(shown);
    }
    if (t <= 0) this.startRace();
  }

  // One fixed step of the race. inputs[i] = { throttle, brake, steer }.
  step(dt, inputs) {
    this.raceTime += dt;
    for (let i = 0; i < this.cars.length; i++) {
      stepCar(this.cars[i], inputs[i], dt, this.track);
    }
    separateCars(this.cars);
    for (const car of this.cars) this.updateLap(car);
    this.updateParticles(dt);
    // Skid marks and dust, from the player only, to keep the arrays small.
    const p = this.player;
    if (p && !p.finished) {
      const speed = Math.hypot(p.vx, p.vy);
      if (Math.abs(p.steer) > 0.6 && speed > 180 && !p.offTrack) {
        const bx = p.x - Math.cos(p.angle) * 12;
        const by = p.y - Math.sin(p.angle) * 12;
        this.skids.push({ x: bx, y: by, angle: p.angle, life: 1 });
        if (this.skids.length > 260) this.skids.splice(0, this.skids.length - 260);
      }
      if (p.offTrack && speed > 50) {
        this.dust.push({ x: p.x + (Math.random() - 0.5) * 20, y: p.y + (Math.random() - 0.5) * 20, r: 4, life: 0.6 });
        if (this.dust.length > 120) this.dust.splice(0, this.dust.length - 120);
      }
    }
  }

  updateLap(car) {
    const track = this.track;
    const zoneLen = track.length / CHECKPOINTS;
    const inLap = mod(car.distance, track.length);
    const zone = Math.floor(inLap / zoneLen);
    if (zone !== car.lastCp) {
      const crossedLine = zone === 0 && car.lastCp === CHECKPOINTS - 1;
      if (crossedLine && car.passed.size === CHECKPOINTS) {
        // A full lap: every checkpoint visited since the last line.
        car.lapsDone++;
        car.lap = car.lapsDone + 1;
        car.passed = new Set();
        if (car.isPlayer) {
          const lapMs = (this.raceTime - this.lapStartTime) * 1000;
          this.lapTimes.push(lapMs);
          this.lapStartTime = this.raceTime;
          if (this.bestLapMs === null || lapMs < this.bestLapMs) {
            this.bestLapMs = lapMs;
            try {
              localStorage.setItem('crimson-apex-best-lap-ms', String(Math.round(lapMs)));
            } catch {
              // Storage may be unavailable; the in-memory best still stands.
            }
          }
          if (this.onLap) this.onLap(car.lapsDone, lapMs);
          if (car.lapsDone === TOTAL_LAPS - 1) this.toast('FINAL LAP');
          else if (car.lapsDone < TOTAL_LAPS) this.toast(`LAP ${car.lapsDone + 1}/${TOTAL_LAPS}`);
        }
        if (car.lapsDone >= TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car.isPlayer) {
            this.phase = 'done';
            if (this.onFinish) this.onFinish();
          }
        }
      } else if (!crossedLine) {
        if (this.onCheckpoint && car.isPlayer && car.passed.size > 0) this.onCheckpoint();
      }
      car.passed.add(zone);
      car.lastCp = zone;
    }
  }

  updateParticles(dt) {
    for (const s of this.skids) s.life -= dt * 0.25;
    this.skids = this.skids.filter((s) => s.life > 0);
    for (const d of this.dust) {
      d.life -= dt;
      d.r += dt * 14;
    }
    this.dust = this.dust.filter((d) => d.life > 0);
  }

  playerKmh() {
    return this.player ? carSpeedKmh(this.player) : 0;
  }
}
