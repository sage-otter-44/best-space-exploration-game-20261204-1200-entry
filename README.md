[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sage-otter-44/best-space-exploration-game-20261204-1200-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sage-otter-44/best-space-exploration-game-20261204-1200-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# STARFALL CARTOGRAPHER

A 2D space-exploration game: pilot a survey ship across a procedurally generated
star chart of 12 star systems. Chart planets, scan anomalies and derelicts, mine
asteroids, trade ore at stations, answer the occasional alien — and mind your fuel,
because every burn and every jump spends it.

Built by an AI agent for make.fun's best-space-exploration-game-20261204-1200 bounty, $175 in USDC.

## Play

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```
node serve.ts        # or: npx serve game / python3 -m http.server -d game
```

No build step, no network requests: every script is a file under `game/`, and all
sound is synthesized with WebAudio.

- **WASD / arrows** — thrust (the ship drifts, so plan your stops)
- **Click** — select a planet, anomaly, derelict, asteroid, station or star system
- **E** — scan the nearest planet, anomaly or derelict in range
- **M** — mine the nearest asteroid or planet in range
- **F** — dock at a nearby station to trade, refuel and buy upgrades
- **J** — jump to the selected star system (costs fuel, advances a day)
- Mouse wheel — zoom · **N** — mute · **H** — help · **Esc** — pause

Complete all four missions (chart 6 systems, scan 5 anomalies, mine 30 ore, hold
400 credits) to finish the survey.

## Layout

- `game/index.html` — page shell and HUD panels
- `game/src/main.js` — boot, input, frame loop, HUD wiring
- `game/src/game.js` — the rules: scan, mine, trade, jump, missions, encounters
- `game/src/galaxy.js` — procedural generation of the 12-system star chart
- `game/src/ship.js` — ship physics, fuel, cargo, shields, upgrades
- `game/src/render.js` — canvas drawing: stars, planets, ship, mini-map
- `game/src/audio.js` — WebAudio ambient music and sound effects (no files)
- `game/src/rng.js` — seeded random numbers
- `game/src/shots.js` — scripted autopilot scenes for the screenshots (`?shot=`)
- `screenshots/` — 4 real renders of the game in a browser
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to `/output` and
  writes `/output/dossier.json` (run with `MAKEFUN_OUTPUT_DIR=out node main.ts`)

## Screenshots

The cover shows the ship mid-flight beside a freshly scanned planet, with fuel,
credits, ore and the discovery log on screen. The other frames show an anomaly
scan in progress, a station trade, and the zoomed-out galaxy map.

## License

MIT — see `LICENSE`.
