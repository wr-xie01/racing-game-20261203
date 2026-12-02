# Crimson Apex

[![Bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/wr-xie01/racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/wr-xie01/racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original 2D top-down circuit racer for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Three laps around a club circuit — a long main straight, a right-hand sweeper, top S-curves and a tight left hairpin. You start last in the crimson #7 and chase down the blue #12 and the yellow #23.

## Play

`node serve.ts`, then open http://localhost:8080 in desktop Chrome. No network, no build step — plain ES modules and canvas 2D.

- **↑ / W** accelerate · **↓ / S** brake and reverse · **← → / A D** steer
- **P** pause · **R** restart · **Enter** to start
- Grass is slow, the road is fast. Brake early for the S-curves.

## What's inside

- `game/` — the game. `src/config.js` (constants and the 15-point track), `track.js` (Catmull-Rom loop, checkpoints), `car.js` (arcade grip physics), `ai.js` (rival driving and the autopilot), `race.js` (laps, timers, particles, decorations), `render.js` (pre-painted world, cars, minimap), `input.js`, `audio.js` (synthesised engine, skids and beeps), `shots.js` (deterministic screenshot scenes), `main.js` (loop, HUD, screens).
- `screenshots/` — four renders of the game's own code: the grid, a lap-2 S-curve at speed, the overtake, and the finish.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
