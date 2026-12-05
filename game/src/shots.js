// Screenshot scenes for STARFALL CARTOGRAPHER.
// One job: replay the real rules from a fixed seed with a scripted autopilot, so each
// screenshot is a genuine render of the game in progress — the ship flying, scanning,
// mining or docked — and the same seed always gives the same frame.
// Scenes are chosen with ?shot=cover|scan|trade|map (seed is fixed to 20261204).

import { createGame, startScan, startMining, dock, jumpToSystem, stepGame } from './game.js';

export const SHOT_SEED = 20261204;
const DT = 1 / 60;

function steerToward(state, tx, ty) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  state.input.up = dy < -24;
  state.input.down = dy > 24;
  state.input.left = dx < -24;
  state.input.right = dx > 24;
  return d;
}

function runSteps(state, seconds, steer) {
  const n = Math.floor(seconds / DT);
  for (let i = 0; i < n; i += 1) {
    if (steer) steer(state);
    stepGame(state, DT);
  }
}

export function buildShotScene(name, audio) {
  const state = createGame(SHOT_SEED, audio);
  state.started = true;
  const home = state.galaxy.systems[0];
  const planet = home.planets[0];
  const anomaly = home.anomalies[0];
  const station = state.galaxy.stations[0];

  if (name === 'cover') {
    // Fly to the first planet, scan it, then mine the nearest asteroid — a frame with
    // the ship mid-flight, a scanned planet, HUD figures and a discovery log entry.
    runSteps(state, 9, (s) => steerToward(s, planet.x, planet.y));
    startScan(state);
    runSteps(state, 2.2);
    const rock = home.asteroids[0];
    runSteps(state, 6, (s) => steerToward(s, rock.x, rock.y));
    startMining(state);
    runSteps(state, 4);
  } else if (name === 'scan') {
    // Park beside an anomaly mid-scan, pulse ring visible, log already has entries.
    runSteps(state, 8, (s) => steerToward(s, anomaly.x + 60, anomaly.y + 40));
    startScan(state);
    runSteps(state, 0.9);
  } else if (name === 'trade') {
    // Dock at the home station with ore in the hold: the trade panel is open.
    state.ship.ore = 18;
    state.ship.credits = 236;
    runSteps(state, 7, (s) => steerToward(s, station.x, station.y));
    dock(state);
    runSteps(state, 0.2);
  } else if (name === 'map') {
    // Zoomed-out galaxy view: jump to a far system and catch the ship mid-flight
    // between systems with several charted stars behind it.
    const far = state.galaxy.systems[7];
    state.ship.fuel = 100;
    jumpToSystem(state, far);
    runSteps(state, 5, (s) => steerToward(s, far.planets[1].x, far.planets[1].y));
    state.camera.zoom = 0.42;
  }
  state.camera.x = state.ship.x;
  state.camera.y = state.ship.y;
  if (name === 'map') state.camera.zoom = 0.42;
  return state;
}

export function listShotNames() {
  return ['cover', 'scan', 'trade', 'map'];
}
