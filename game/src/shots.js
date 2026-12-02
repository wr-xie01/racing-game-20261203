// Shots: deterministic scenes for the entry's screenshots, driven by the
// ?shot=…&seed=1 query. The main loop calls update() every frame; when the
// scene is staged it sets ready, and the main loop raises window.__shotReady
// after two painted frames.
//   start    — the grid at the finish line, countdown showing "3"
//   play     — autopilot 36 s, then waiting for 190+ km/h on lap 2
//   overtake — autopilot 10 s, then the player is dropped 55 px behind the
//              nearest rival ahead, at that rival's speed, for 1.2 s more
//   finish   — autopilot until the player takes the chequered flag
export function getShotParams() {
  const q = new URLSearchParams(window.location.search);
  return { shot: q.get('shot'), seed: Number(q.get('seed') || 1) || 1 };
}

export function createShotDriver(race, name) {
  const driver = { ready: false, done: false };
  let phase = 0;
  let mark = 0;

  function rivalsAhead() {
    const p = race.player;
    return race.cars
      .filter((c) => c !== p && c.distance > p.distance)
      .sort((a, b) => a.distance - b.distance);
  }

  if (name === 'start') {
    race.reset(1);
    race.startCountdown();
    race.timeScale = 1;
    driver.ready = true;
    return driver;
  }

  // play / overtake / finish: race from the start, autopilot, fast-forward.
  race.reset(1);
  race.startRace();
  window.__autopilot = true;
  race.timeScale = 8;

  driver.update = (dt) => {
    if (driver.ready) return;
    const p = race.player;
    const kmh = race.playerKmh();
    if (name === 'play') {
      if (phase === 0) {
        if (race.raceTime >= 36) phase = 1;
      } else if (kmh >= 190 && p.lapsDone === 1) {
        driver.ready = true;
      } else if (race.raceTime > 55) {
        // Safety: never hold the screenshot hostage to a speed window.
        driver.ready = true;
      }
    } else if (name === 'overtake') {
      if (phase === 0) {
        if (race.raceTime >= 10) {
          const ahead = rivalsAhead();
          const rival = ahead[0] || [...race.cars].sort((a, b) => b.distance - a.distance)[0];
          if (rival && rival !== p) {
            const speed = Math.hypot(rival.vx, rival.vy);
            race.placeOnTrack(p, rival.distance - 55, Math.max(speed, 150));
          }
          mark = race.raceTime;
          phase = 1;
        }
      } else if (race.raceTime - mark >= 1.2) {
        driver.ready = true;
      }
    } else if (name === 'finish') {
      if (race.phase === 'done') driver.ready = true;
    }
  };

  return driver;
}
