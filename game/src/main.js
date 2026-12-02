// Boot and the one loop: input every frame, the race advances in fixed
// 1/60 s steps, the renderer paints what is there. Screens: title,
// countdown, racing, paused, finished.
// ?seed=N fixes the track decorations. ?shot=start|play|overtake|finish
// (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.
import { STEP, LAPS, BEST_KEY } from './config.js';
import { createRace, EVENT_CHECKPOINT, EVENT_LAP, EVENT_FINISH } from './race.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, buildWorldLayer } from './render.js';
import { speedKmh, forwardSpeed } from './car.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const COUNTDOWN_TOTAL = 3.6;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
window.__race = race; // Test hook: the play-test reads lap/speed state off it.
const renderer = createRenderer(canvas);
renderer.setWorld(buildWorldLayer(race));

const el = (id) => document.getElementById(id);
const hud = { lap: el('lap'), speed: el('speed'), time: el('time'), best: el('best'), pos: el('pos') };
const toastEl = el('toast');
const countEl = el('countdown');
const screens = { title: el('screen-title'), pause: el('screen-pause'), done: el('screen-done') };
const donePos = el('done-pos');
const doneTime = el('done-time');
const doneBest = el('done-best');
const titleBest = el('title-best');

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

function fmtTime(ms) {
  if (ms == null) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(3, '0')}`;
}

function fmtPos(pos) {
  return pos === 1 ? '1st' : pos === 2 ? '2nd' : '3rd';
}

let toastTimer = 0;
function toast(message, ms) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  toastTimer = ms / 1000;
}

function sizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', sizeCanvas);
sizeCanvas();

function runShot(name) {
  const scene = stageShot(name, race);
  const player = race.cars[0];
  renderer.snapTo(player.x, player.y);
  if (scene.screen === 'countdown') {
    countEl.textContent = String(scene.count);
    countEl.classList.add('show');
  } else if (scene.screen === 'done') {
    showDone();
  }
  updateHud();
  let painted = 0;
  function paint() {
    renderer.draw(race, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function updateHud() {
  const player = race.cars[0];
  hud.lap.textContent = `LAP ${player.lap}/${LAPS}`;
  hud.speed.textContent = `${speedKmh(player)} km/h`;
  hud.time.textContent = fmtTime(Math.round(race.raceTime * 1000));
  const bestMs = race.lapTimes.length > 0 ? Math.min(...race.lapTimes) : readBest();
  hud.best.textContent = bestMs ? `BEST ${fmtTime(bestMs)}` : 'BEST --:--.---';
  hud.pos.textContent = fmtPos(race.positionOf(player));
}

function showDone() {
  const player = race.cars[0];
  const pos = race.positionOf(player);
  donePos.textContent = pos === 1 ? '1st — YOU WIN' : `${fmtPos(pos)} PLACE`;
  doneTime.textContent = `Total ${fmtTime(Math.round(player.finishTime * 1000))}`;
  const bestMs = race.lapTimes.length > 0 ? Math.min(...race.lapTimes) : 0;
  doneBest.textContent = `Best lap ${fmtTime(bestMs)}`;
  screens.done.classList.add('show');
}

function runGame() {
  const input = createInput();
  const audio = createAudio();
  let screen = 'title';
  let countdown = 0;
  let lastCount = 4;
  let accumulator = 0;
  let last = performance.now();
  let best = readBest();
  titleBest.textContent = best ? `Best lap ${fmtTime(best)}` : 'No lap recorded yet — set the pace.';

  function showOnly(name) {
    for (const key of Object.keys(screens)) {
      screens[key].classList.toggle('show', key === name);
    }
    if (name !== 'title') screens.title.classList.remove('show');
  }

  function startCountdown() {
    race.reset();
    renderer.setWorld(buildWorldLayer(race));
    const player = race.cars[0];
    renderer.snapTo(player.x, player.y);
    race.phase = 'grid';
    countdown = COUNTDOWN_TOTAL;
    lastCount = 4;
    screen = 'countdown';
    showOnly(null);
    countEl.classList.add('show');
  }

  function startRace() {
    race.phase = 'race';
    race.lapStart = 0;
    screen = 'race';
    countEl.classList.remove('show');
    audio.unlock();
    status.textContent = 'Racing. 3 laps.';
  }

  function finishRace() {
    screen = 'done';
    audio.finish();
    audio.stop();
    const bestMs = race.lapTimes.length > 0 ? Math.min(...race.lapTimes) : 0;
    if (bestMs && (best === 0 || bestMs < best)) {
      best = bestMs;
      saveBest(best);
    }
    showDone();
    status.textContent = `Finished ${fmtPos(race.positionOf(race.cars[0]))}.`;
  }

  function handleEvents(events) {
    if (events & EVENT_CHECKPOINT) audio.checkpoint();
    if (events & EVENT_LAP) {
      const player = race.cars[0];
      audio.checkpoint();
      if (player.lap === LAPS) toast('FINAL LAP', 1800);
      else toast(`LAP ${player.lap}/${LAPS}`, 1500);
    }
    if (events & EVENT_FINISH) finishRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === 'race' || screen === 'done' || screen === 'pause')) {
      audio.stop();
      startCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === 'title') {
      audio.unlock();
      startCountdown();
    } else if (actions & ACTION_CONFIRM && screen === 'done') {
      startCountdown();
    } else if (actions & ACTION_PAUSE && screen === 'race') {
      screen = 'pause';
      showOnly('pause');
      audio.stop();
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'pause') {
      screen = 'race';
      showOnly(null);
    }
  }

  function step() {
    if (screen === 'countdown') {
      countdown -= STEP;
      const n = Math.ceil(countdown - 0.6);
      if (n !== lastCount && n >= 1 && n <= 3) {
        lastCount = n;
        countEl.textContent = String(n);
        audio.count(false);
      }
      if (countdown <= 0.6 && lastCount !== 0) {
        lastCount = 0;
        countEl.textContent = 'GO';
        audio.count(true);
      }
      if (countdown <= 0) startRace();
      return;
    }
    if (screen !== 'race') return;
    // window.__autopilot is a test hook: the play-test drives with it.
    const drive = window.__autopilot ? race.autopilot(1.0) : input.drive();
    const events = race.step(STEP, drive);
    handleEvents(events);
    const player = race.cars[0];
    audio.engine(Math.min(1, Math.abs(forwardSpeed(player)) / 430), player.slipping || player.offTrack);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'title') {
      // Idle camera: hold on the grid while the title shows.
      const player = race.cars[0];
      renderer.snapTo(player.x, player.y);
    } else if (screen === 'countdown' || screen === 'race') {
      while (accumulator >= STEP && (screen === 'countdown' || screen === 'race')) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (toastTimer > 0) {
      toastTimer -= 1 / 60;
      if (toastTimer <= 0) toastEl.classList.remove('show');
    }
    renderer.draw(race, Math.min((now - last) / 1000 || STEP, MAX_FRAME));
    updateHud();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'race') {
      screen = 'pause';
      showOnly('pause');
      audio.stop();
    }
  });

  status.textContent = 'Crimson Apex. Press Enter to race.';
  showOnly('title');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
