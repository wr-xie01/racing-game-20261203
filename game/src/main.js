// Crimson Apex — entry point: game loop, HUD, screens and shot mode.
// Fixed 1/60 s steps, at most 0.25 s of catch-up per frame.
import { Race, formatTime } from './race.js';
import { Renderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { driveInput, autopilotInput } from './ai.js';
import { createShotDriver, getShotParams } from './shots.js';
import { TOTAL_LAPS, PLAYER_SPEC } from './config.js';

const FIXED = 1 / 60;
const ORDINAL = ['1st', '2nd', '3rd'];

const canvas = document.getElementById('game');
const lapEl = document.getElementById('lap');
const speedEl = document.getElementById('speed');
const timeEl = document.getElementById('time');
const bestEl = document.getElementById('best');
const posEl = document.getElementById('pos');
const toastEl = document.getElementById('toast');
const countdownEl = document.getElementById('countdown');
const titleEl = document.getElementById('screen-title');
const pauseEl = document.getElementById('screen-pause');
const doneEl = document.getElementById('screen-done');
const donePosEl = document.getElementById('done-pos');
const doneTimeEl = document.getElementById('done-time');
const doneBestEl = document.getElementById('done-best');

const race = new Race();
const renderer = new Renderer(canvas);
const input = createInput();
const audio = createAudio();

window.__race = race;
window.__autopilot = false;
window.__shotReady = false;

race.onCheckpoint = () => audio.checkpointBeep();
race.onFinish = () => audio.finishFanfare();
race.onCountdown = (text) => audio.countdownBeep(text === 'GO');
race.onLap = () => {};

let stallDistance = 0;
let stallSince = 0;

function resetStallTracking() {
  stallDistance = race.player ? race.player.distance : 0;
  stallSince = race.raceTime;
}

function restart() {
  race.reset(1);
  race.startCountdown();
  resetStallTracking();
}

input.onAction = (code) => {
  audio.unlock();
  if (code === 'Enter') {
    if (race.phase === 'title') {
      race.startCountdown();
    } else if (race.phase === 'done') {
      restart();
    }
  } else if (code === 'KeyP' || code === 'Escape') {
    if (race.phase === 'racing' || race.phase === 'countdown') race.pause();
    else if (race.phase === 'paused') race.resume();
  } else if (code === 'KeyR') {
    if (race.phase !== 'title') restart();
  }
};
input.attach();

document.addEventListener('visibilitychange', () => {
  if (document.hidden && (race.phase === 'racing' || race.phase === 'countdown')) {
    race.pause();
  }
});

// If the autopilot stalls (no forward progress for 3 s of race time),
// put the player back on the line 60 px ahead, rolling at 200 px/s.
function checkStall() {
  const p = race.player;
  if (!window.__autopilot || !p || p.finished) return;
  if (p.distance > stallDistance + 1) {
    stallDistance = p.distance;
    stallSince = race.raceTime;
    return;
  }
  if (race.raceTime - stallSince > 3) {
    race.placeOnTrack(p, p.distance + 60, 200);
    stallDistance = p.distance;
    stallSince = race.raceTime;
  }
}

function tick(dt) {
  if (race.phase === 'countdown') {
    race.stepCountdown(dt);
    return;
  }
  if (race.phase !== 'racing') return;
  const inputs = race.cars.map((car) => {
    if (car.isPlayer) {
      return window.__autopilot
        ? autopilotInput(car, { track: race.track, cars: race.cars })
        : input.read();
    }
    return driveInput(car, { track: race.track, player: race.player, cars: race.cars });
  });
  race.step(dt, inputs);
  checkStall();
}

function updateHUD() {
  const p = race.player;
  lapEl.textContent = `LAP ${Math.min(p.lapsDone + 1, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  speedEl.textContent = `${Math.round(race.playerKmh())} km/h`;
  timeEl.textContent = formatTime(race.raceTime * 1000);
  bestEl.textContent = `BEST ${formatTime(race.bestLap())}`;
  const pos = race.positionOf(p);
  posEl.textContent = ORDINAL[pos - 1] || `${pos}th`;
  if (race.toastText && race.raceTime < race.toastUntil) {
    toastEl.textContent = race.toastText;
    toastEl.classList.add('show');
  } else {
    toastEl.classList.remove('show');
  }
  if (race.phase === 'countdown') {
    countdownEl.textContent = race.countdownShown;
    countdownEl.classList.add('show');
  } else {
    countdownEl.classList.remove('show');
  }
  titleEl.classList.toggle('show', race.phase === 'title');
  pauseEl.classList.toggle('show', race.phase === 'paused');
  doneEl.classList.toggle('show', race.phase === 'done');
  if (race.phase === 'done') {
    const tag = pos === 1 ? 'YOU WIN' : pos === 2 ? 'SO CLOSE' : 'KEEP PUSHING';
    donePosEl.textContent = `${ORDINAL[pos - 1]} — ${tag}`;
    doneTimeEl.textContent = `Total ${formatTime(race.raceTime * 1000)}`;
    doneBestEl.textContent = `Best lap ${formatTime(race.bestLap())}`;
  }
}

function updateAudio() {
  const p = race.player;
  const speed01 = Math.min(1, Math.hypot(p.vx, p.vy) / PLAYER_SPEC.maxSpeed);
  audio.setEngine(speed01, race.phase === 'racing');
  const skidding = race.phase === 'racing' && Math.abs(p.steer) > 0.6 && Math.hypot(p.vx, p.vy) > 180 && !p.offTrack;
  audio.setSkid(skidding ? 0.8 : 0);
}

// Shot mode (?shot=…&seed=1): the driver stages a scene, and two painted
// frames later the page reports window.__shotReady.
const { shot } = getShotParams();
let shotDriver = null;
if (shot) {
  shotDriver = createShotDriver(race, shot);
} else {
  race.reset(1);
  resetStallTracking();
}
// The camera starts on the player (the grid), never in the middle of the
// infield — the title screen and the cover shot both open on the cars.
renderer.resize(window.innerWidth, window.innerHeight);
renderer.snapTo(race.player.x, race.player.y);

let readyFrames = 0;
let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  renderer.resize(window.innerWidth, window.innerHeight);
  if (shotDriver && shotDriver.update) shotDriver.update(dt);
  // The camera chases simulation time, not wall-clock time: in shot mode
  // the race fast-forwards, and a wall-clock lerp would fall behind it.
  let simDt = 0;
  if (race.phase === 'countdown' || race.phase === 'racing') {
    acc += dt * race.timeScale;
    let n = 0;
    while (acc >= FIXED && n < 60) {
      tick(FIXED);
      acc -= FIXED;
      n++;
    }
    if (n >= 60) acc = 0;
    simDt = n * FIXED;
  }
  renderer.render(race, simDt);
  updateHUD();
  updateAudio();
  if (shotDriver && shotDriver.ready) {
    readyFrames++;
    if (readyFrames >= 2) window.__shotReady = true;
  }
}

requestAnimationFrame(frame);
