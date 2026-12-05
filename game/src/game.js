// Game state for STARFALL CARTOGRAPHER.
// One job: the rules — what the ship can do, what it costs, what it finds. Flying,
// scanning, mining, trading, jumping, missions, alien encounters and the discovery log
// all live here; rendering and sound live in their own files.

import { buildGalaxy, nearestSystem, refreshPlanetPositions, planetPosition } from './galaxy.js';
import { createShip, stepShip, scanRange, jumpCost, buyUpgrade, UPGRADES } from './ship.js';

export const MISSIONS = [
  { id: 'chart', name: 'Chart the sector', desc: 'Visit 6 different star systems', target: 6, reward: 150 },
  { id: 'scan', name: 'Anomaly survey', desc: 'Scan 5 anomalies or derelicts', target: 5, reward: 120 },
  { id: 'mine', name: 'Ore contract', desc: 'Mine 30 ore from asteroids and planets', target: 30, reward: 140 },
  { id: 'earn', name: 'First fortune', desc: 'Hold 400 credits at once', target: 400, reward: 100 },
];

export function createGame(seed, audio) {
  const galaxy = buildGalaxy(seed);
  const home = galaxy.systems[0];
  const ship = createShip(home.x + 90, home.y + 60);
  const state = {
    seed,
    galaxy,
    ship,
    audio,
    time: 0,
    day: 1,
    dayTimer: 0,
    paused: false,
    started: false,
    over: false,
    camera: { x: ship.x, y: ship.y, zoom: 1, viewW: 1280, viewH: 800 },
    input: { up: false, down: false, left: false, right: false },
    selection: null,
    scan: null,
    mining: null,
    dockedStation: null,
    encounter: null,
    log: [],
    missions: MISSIONS.map((m) => ({ ...m, progress: 0, done: false })),
    stats: { systemsVisited: 0, anomaliesScanned: 0, oreMined: 0, jumps: 0, discoveries: 0 },
    visitedSystems: new Set([home.id]),
    message: '',
    messageTimer: 0,
    lowFuelWarned: false,
  };
  home.visited = true;
  home.charted = true;
  state.stats.systemsVisited = 1;
  addLog(state, `Day 1 — Launched from ${home.name} Exchange. Chart 12 systems, Captain.`);
  return state;
}

export function addLog(state, text) {
  state.log.unshift({ day: state.day, text });
  if (state.log.length > 40) state.log.pop();
  state.stats.discoveries += 1;
}

export function showMessage(state, text, seconds) {
  state.message = text;
  state.messageTimer = seconds || 3;
}

export function currentSystem(state) {
  return nearestSystem(state.galaxy, state.ship.x, state.ship.y);
}

function missionProgress(state, id, amount) {
  const m = state.missions.find((x) => x.id === id);
  if (!m || m.done) return;
  m.progress = Math.min(m.target, m.progress + amount);
  if (m.progress >= m.target) {
    m.done = true;
    state.ship.credits += m.reward;
    addLog(state, `Mission complete: ${m.name} — earned ${m.reward} credits.`);
    showMessage(state, `Mission complete: ${m.name} (+${m.reward} cr)`, 4);
    state.audio.discovery();
  }
}

export function selectAt(state, worldX, worldY) {
  const ship = state.ship;
  let best = null;
  let bestD = 70 * 70;
  const consider = (kind, obj, x, y, radius) => {
    const dx = x - worldX;
    const dy = y - worldY;
    const d = dx * dx + dy * dy;
    const r = Math.max(radius, 26);
    if (d < r * r && d < bestD) { bestD = d; best = { kind, obj }; }
  };
  for (const system of state.galaxy.systems) {
    consider('system', system, system.x, system.y, 46);
    for (const planet of system.planets) consider('planet', planet, planet.x, planet.y, planet.radius + 10);
    for (const an of system.anomalies) if (!an.scanned) consider('anomaly', an, an.x, an.y, 22);
    if (system.derelict && !system.derelict.looted) consider('derelict', system.derelict, system.derelict.x, system.derelict.y, 24);
    for (const rock of system.asteroids) if (rock.ore > 0) consider('asteroid', rock, rock.x, rock.y, rock.radius + 8);
  }
  for (const station of state.galaxy.stations) consider('station', station, station.x, station.y, 30);
  if (best) {
    state.selection = best;
    const label = best.obj.name || best.obj.kind || best.kind;
    showMessage(state, `Target: ${label}`, 2);
    state.audio.click();
  } else {
    state.selection = null;
  }
  return state.selection;
}

function nearestScannable(state) {
  const ship = state.ship;
  const range = scanRange(ship);
  let best = null;
  let bestD = range * range;
  const consider = (kind, obj, x, y) => {
    const dx = x - ship.x;
    const dy = y - ship.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = { kind, obj, x, y }; }
  };
  // Search every system, not just the nearest one: an anomaly near a border
  // belongs to its own system even when another star is marginally closer.
  for (const sys of state.galaxy.systems) {
    for (const planet of sys.planets) if (!planet.scanned) consider('planet', planet, planet.x, planet.y);
    for (const an of sys.anomalies) if (!an.scanned) consider('anomaly', an, an.x, an.y);
    if (sys.derelict && !sys.derelict.looted) consider('derelict', sys.derelict, sys.derelict.x, sys.derelict.y);
  }
  return best;
}

export function startScan(state) {
  if (state.scan || state.mining || state.encounter || state.dockedStation) return;
  const target = nearestScannable(state);
  if (!target) {
    showMessage(state, 'Nothing scannable in range. Fly closer to a planet, anomaly or derelict.', 3);
    return;
  }
  state.scan = { ...target, progress: 0, duration: 1.6 };
  state.audio.scanPing();
  showMessage(state, `Scanning ${target.obj.name || target.obj.kind}…`, 2);
}

function finishScan(state) {
  const scan = state.scan;
  state.scan = null;
  state.audio.scanDone();
  const obj = scan.obj;
  if (scan.kind === 'planet') {
    obj.scanned = true;
    const oreNote = obj.oreRichness >= 4 ? ' Rich ore veins detected.' : obj.oreRichness >= 2 ? ' Moderate ore deposits.' : ' Trace ore only.';
    addLog(state, `Scanned ${obj.name} (${obj.kind}) —${oreNote}`);
    showMessage(state, `${obj.name} charted. ${obj.kind}.${oreNote}`, 3.5);
  } else if (scan.kind === 'anomaly') {
    obj.scanned = true;
    state.stats.anomaliesScanned += 1;
    missionProgress(state, 'scan', 1);
    addLog(state, `Anomaly logged: ${obj.kind} — ${obj.blurb}.`);
    showMessage(state, `Anomaly: ${obj.kind}. ${obj.blurb}`, 4);
    if (obj.encounter) {
      openEncounter(state, obj);
      return;
    }
  } else if (scan.kind === 'derelict') {
    obj.looted = true;
    state.stats.anomaliesScanned += 1;
    missionProgress(state, 'scan', 1);
    const salvage = 4 + Math.floor(Math.random() * 5);
    state.ship.ore = Math.min(state.ship.maxOre, state.ship.ore + salvage);
    addLog(state, `Boarded ${obj.name} — salvaged ${salvage} ore and an old star chart.`);
    showMessage(state, `Salvaged ${salvage} ore from ${obj.name}.`, 4);
  }
  state.audio.discovery();
}

function openEncounter(state, anomaly) {
  const roll = Math.random();
  let options;
  if (roll < 0.4) {
    options = [
      { label: 'Answer with a greeting', outcome: 'They answer in kind — a gift of 60 credits and a blessing for the road.' },
      { label: 'Offer 5 ore as tribute', outcome: 'They accept the ore and return a chart shard: +80 credits worth of data.' },
      { label: 'Cut the signal and leave', outcome: 'The signal fades. Whatever it was, it lets you go.' },
    ];
  } else if (roll < 0.75) {
    options = [
      { label: 'Trade star charts', outcome: 'They trade charts: +2 systems marked on your map, +40 credits.' },
      { label: 'Ask about the rift', outcome: 'They warn you about the rift — your shields hum louder. +20 max shields this voyage.' },
      { label: 'Drift away silently', outcome: 'You drift away. The rift keeps its secret.' },
    ];
  } else {
    options = [
      { label: 'Raise shields and hail', outcome: 'A burst of static — then silence. Your shields hold. +30 credits of scrap drifts by.' },
      { label: 'Burn away at full thrust', outcome: 'You burn 10 fuel escaping, but the encounter leaves a strange calm behind.' },
      { label: 'Hold position', outcome: 'You hold. The presence studies you, then withdraws. Nothing lost, nothing gained.' },
    ];
  }
  state.encounter = { title: `First contact — ${anomaly.kind}`, options };
  state.audio.alien();
}

export function resolveEncounter(state, index) {
  const enc = state.encounter;
  if (!enc) return;
  const choice = enc.options[index];
  if (!choice) return;
  state.encounter = null;
  const ship = state.ship;
  if (choice.label.includes('tribute')) {
    ship.ore = Math.max(0, ship.ore - 5);
    ship.credits += 80;
  } else if (choice.label.includes('greeting')) {
    ship.credits += 60;
  } else if (choice.label.includes('Trade star charts')) {
    ship.credits += 40;
    let marked = 0;
    for (const s of state.galaxy.systems) {
      if (!s.charted && marked < 2) { s.charted = true; marked += 1; }
    }
  } else if (choice.label.includes('rift')) {
    ship.maxShields += 20;
    ship.shields = ship.maxShields;
  } else if (choice.label.includes('Burn away')) {
    ship.fuel = Math.max(0, ship.fuel - 10);
  } else if (choice.label.includes('Raise shields')) {
    ship.credits += 30;
  }
  addLog(state, `First contact: chose "${choice.label}". ${choice.outcome}`);
  showMessage(state, choice.outcome, 4);
  state.audio.discovery();
}

function nearestMineable(state) {
  const ship = state.ship;
  let best = null;
  let bestD = 150 * 150;
  const consider = (kind, obj, x, y) => {
    const dx = x - ship.x;
    const dy = y - ship.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = { kind, obj, x, y }; }
  };
  // Same border rule as scanning: search every system.
  for (const sys of state.galaxy.systems) {
    for (const rock of sys.asteroids) if (rock.ore > 0) consider('asteroid', rock, rock.x, rock.y);
    for (const planet of sys.planets) if (planet.oreRichness > 0 && planet.mined < planet.oreRichness * 6) consider('planet', planet, planet.x, planet.y);
  }
  return best;
}

export function startMining(state) {
  if (state.mining || state.scan || state.encounter || state.dockedStation) return;
  if (state.ship.ore >= state.ship.maxOre) {
    showMessage(state, 'Cargo full. Sell ore at a station.', 3);
    return;
  }
  const target = nearestMineable(state);
  if (!target) {
    showMessage(state, 'Nothing mineable in range. Fly to an asteroid or a planet.', 3);
    return;
  }
  state.mining = { ...target, rate: target.kind === 'planet' ? 1.2 : 2.2 };
  showMessage(state, `Mining ${target.obj.name || 'asteroid'}… hold still.`, 2);
}

function stepMining(state, dt) {
  const m = state.mining;
  if (!m) return;
  const dx = m.x - state.ship.x;
  const dy = m.y - state.ship.y;
  if (Math.hypot(dx, dy) > 170 || state.ship.ore >= state.ship.maxOre) {
    state.mining = null;
    return;
  }
  state.mining.acc = (state.mining.acc || 0) + m.rate * dt;
  if (state.mining.acc >= 1) {
    state.mining.acc -= 1;
    if (m.kind === 'asteroid') m.obj.ore -= 1;
    else m.obj.mined += 1;
    state.ship.ore += 1;
    state.stats.oreMined += 1;
    missionProgress(state, 'mine', 1);
    state.audio.mineClink();
    if (m.kind === 'asteroid' && m.obj.ore <= 0) {
      addLog(state, 'Asteroid depleted. Its ore is in your hold now.');
      state.mining = null;
    }
  }
}

export function nearestStation(state) {
  const ship = state.ship;
  let best = null;
  let bestD = 130 * 130;
  for (const station of state.galaxy.stations) {
    const dx = station.x - ship.x;
    const dy = station.y - ship.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = station; }
  }
  return best;
}

export function dock(state) {
  if (state.encounter) return;
  const station = nearestStation(state);
  if (!station) {
    showMessage(state, 'No station in range. Stations orbit the blue squares on the map.', 3);
    return;
  }
  state.dockedStation = station;
  state.audio.trade();
  showMessage(state, `Docked at ${station.name}. Trade, refuel and upgrade here.`, 3);
}

export function undock(state) {
  state.dockedStation = null;
  state.audio.click();
}

export function sellOre(state) {
  const station = state.dockedStation;
  if (!station || state.ship.ore <= 0) return 0;
  const earned = state.ship.ore * station.orePrice;
  state.ship.credits += earned;
  addLog(state, `Sold ${state.ship.ore} ore at ${station.name} for ${earned} credits.`);
  state.ship.ore = 0;
  missionProgress(state, 'earn', 0);
  checkEarnMission(state);
  state.audio.trade();
  return earned;
}

export function buyFuel(state) {
  const station = state.dockedStation;
  if (!station) return false;
  const ship = state.ship;
  const need = Math.ceil(ship.maxFuel - ship.fuel);
  if (need <= 0) return false;
  const affordable = Math.min(need, Math.floor(ship.credits / station.fuelPrice));
  if (affordable <= 0) {
    showMessage(state, 'Not enough credits for fuel.', 3);
    return false;
  }
  ship.credits -= affordable * station.fuelPrice;
  ship.fuel += affordable;
  state.audio.trade();
  return true;
}

function checkEarnMission(state) {
  const m = state.missions.find((x) => x.id === 'earn');
  if (!m || m.done) return;
  if (state.ship.credits >= m.target) {
    m.progress = m.target;
    m.done = true;
    state.ship.credits += m.reward;
    addLog(state, `Mission complete: ${m.name} — earned ${m.reward} credits.`);
    showMessage(state, `Mission complete: ${m.name} (+${m.reward} cr)`, 4);
    state.audio.discovery();
  } else {
    m.progress = Math.max(m.progress, state.ship.credits);
  }
}

export function jumpToSystem(state, system) {
  const from = currentSystem(state);
  if (system.id === from.id) return false;
  const cost = jumpCost(from, system);
  if (state.ship.fuel < cost) {
    showMessage(state, `Jump needs ${cost} fuel — you have ${Math.floor(state.ship.fuel)}. Refuel at a station.`, 4);
    state.audio.warning();
    return false;
  }
  state.ship.fuel -= cost;
  state.ship.x = system.x + 120;
  state.ship.y = system.y + 80;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.stats.jumps += 1;
  state.day += 1;
  state.audio.jump();
  if (!state.visitedSystems.has(system.id)) {
    state.visitedSystems.add(system.id);
    system.visited = true;
    system.charted = true;
    state.stats.systemsVisited += 1;
    missionProgress(state, 'chart', 1);
    addLog(state, `Jumped to the ${system.name} system — new system charted.`);
  } else {
    addLog(state, `Jumped back to the ${system.name} system.`);
  }
  showMessage(state, `Jump complete — ${system.name} system. Day ${state.day}.`, 3);
  return true;
}

export function stepGame(state, dt) {
  if (state.paused || state.encounter || state.dockedStation) return;
  state.time += dt;
  state.dayTimer += dt;
  if (state.dayTimer >= 90) {
    state.dayTimer = 0;
    state.day += 1;
    addLog(state, `Day ${state.day} — the chart grows, and so does the silence between stars.`);
  }
  refreshPlanetPositions(state.galaxy, dt);
  stepShip(state.ship, state.input, dt);
  if (state.scan) {
    state.scan.progress += dt / state.scan.duration;
    if (state.scan.progress >= 1) finishScan(state);
  }
  stepMining(state, dt);
  if (state.messageTimer > 0) state.messageTimer -= dt;
  // Low-fuel warning, once per dip below 15.
  if (state.ship.fuel < 15 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    showMessage(state, 'LOW FUEL — find a station or you will drift.', 4);
    state.audio.warning();
  } else if (state.ship.fuel >= 25) {
    state.lowFuelWarned = false;
  }
  // Camera follows the ship smoothly.
  const cam = state.camera;
  cam.x += (state.ship.x - cam.x) * Math.min(1, dt * 4);
  cam.y += (state.ship.y - cam.y) * Math.min(1, dt * 4);
  // Out of fuel and adrift: slow rescue drift home costs nothing, keeps the game playable.
  if (state.ship.fuel <= 0 && Math.hypot(state.ship.vx, state.ship.vy) < 5) {
    const home = state.galaxy.systems[0];
    const dx = home.x - state.ship.x;
    const dy = home.y - state.ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 200) {
      state.ship.vx += (dx / d) * 12 * dt;
      state.ship.vy += (dy / d) * 12 * dt;
      if (!state.rescueNote) {
        state.rescueNote = true;
        showMessage(state, 'Out of fuel — emergency tug is nudging you home.', 5);
      }
    } else if (state.ship.fuel < 20) {
      state.ship.fuel = 20;
      state.rescueNote = false;
      addLog(state, 'Emergency tug delivered 20 fuel at home station. Do not let it happen again.');
    }
  }
  checkEarnMission(state);
  state.over = state.missions.every((m) => m.done);
}

export { UPGRADES };
