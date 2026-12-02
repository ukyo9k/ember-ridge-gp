# Ember Ridge GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ukyo9k/ember-ridge-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ukyo9k/ember-ridge-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down arcade racer built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000): three laps around the Ember Ridge desert circuit against three rivals, in a game that runs entirely from its own static files — no build step, no network.

![Ember Ridge GP](screenshot.png)

## The game

Pick one of three cars — the balanced **Ember Comet**, the flat-out **Dusk Falcon**, or the grippy **Ridge Badger** — and race 3 laps against three AI rivals (Vex, Mira, Juno) who each drive differently. The circuit rewards braking early: a tight right-hand hairpin, a set of top esses, a sweeping carousel, and one long straight where the Falcon stretches its legs. A gentle rubber band keeps the field bunched, so a race stays a race to the line.

- **Feel:** drift with the handbrake (smoke, skid marks, engine note), scrape the verge and you throw sparks and lose speed, leave the asphalt and the sand drags you down.
- **HUD:** lap counter, speed in km/h, position, race and best-lap times, and a live field tower with gaps.
- **Sound:** everything is synthesized with WebAudio — engine hum, wind, skid hiss, countdown beeps, finish fanfare. No audio files.
- **Controls:** ↑/W accelerate, ↓/S brake/reverse, ←/→ steer, Space handbrake, P pause, M mute, R race again. Mouse works on the menus too.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server. The game is plain files under `game/` — `index.html` plus ES modules in `game/src/` — and plays with no network request.

## Layout

- `game/index.html` — page shell and canvas
- `game/src/config.js` — track points, car roster, tuning
- `game/src/track.js` — the circuit: Catmull-Rom loop, arc length, curvature
- `game/src/car.js` — arcade physics: engine, grip, drift, walls, laps
- `game/src/ai.js` — rival drivers: corner speeds, racing line, rubber band
- `game/src/render.js` — all drawing: track, cars, particles, HUD, screens
- `game/src/audio.js` — synthesized WebAudio sound
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic `?shot=` scenes for the screenshots
- `game/src/main.js` — game loop and race state machine
- `main.ts` — the make.fun hand-in program (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`)
- `screenshots/` — three real renders of the game itself
- `shots.json` — how each screenshot was taken

## Screenshots

The three images in `screenshots/` are renders of this game's own code, taken in headless Chromium from a local server:

- `1-start.png` — title screen, car select (`?shot=start`)
- `2-play.png` — mid-race on lap 2, field bunched in the esses (`?shot=play`)
- `3-end.png` — results table after a finished race (`?shot=end`)

## License

MIT — see [LICENSE](LICENSE).
