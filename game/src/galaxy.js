// Galaxy generation for STARFALL CARTOGRAPHER.
// One tiny job: build the whole star chart from a seed — 12 star systems, each with a star,
// planets, a station or two, anomalies, derelicts and asteroid belts — and nothing else.
// Every name, colour and orbit is invented here; nothing is copied from another game.

import { makeRng } from './rng.js';

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 2600;
export const SYSTEM_COUNT = 12;

const STAR_NAMES = [
  'Veyla', 'Ostram', 'Keth', 'Solmar', 'Draev', 'Ilyndor',
  'Tessik', 'Ruan', 'Halcyon', 'Zorath', 'Mirelle', 'Caldwen',
];

const PLANET_NAMES = [
  'Aurel', 'Bex', 'Corvin', 'Dasha', 'Ember', 'Ferrox', 'Glim', 'Haldor',
  'Iris', 'Juno', 'Krell', 'Lyra', 'Moss', 'Nyx', 'Ondine', 'Pell', 'Quill',
  'Rhea', 'Sable', 'Tove', 'Ursa', 'Voss', 'Wren', 'Xan', 'Yara', 'Zev',
];

const PLANET_TYPES = [
  { kind: 'Rocky', color: '#b08968', ore: 3 },
  { kind: 'Ice', color: '#a8d8ea', ore: 2 },
  { kind: 'Ocean', color: '#3d8bfd', ore: 1 },
  { kind: 'Gas Giant', color: '#e0a458', ore: 1 },
  { kind: 'Barren', color: '#8d99ae', ore: 2 },
  { kind: 'Volcanic', color: '#e36414', ore: 4 },
  { kind: 'Jungle', color: '#52b788', ore: 2 },
  { kind: 'Crystal', color: '#c77dff', ore: 5 },
];

const STAR_COLORS = ['#ffd166', '#ff9e5e', '#fff3b0', '#8ecae6', '#ff6b6b', '#f4a261'];

const ANOMALY_KINDS = [
  { kind: 'Signal Echo', blurb: 'a repeating signal with no known sender' },
  { kind: 'Quantum Rift', blurb: 'space folds here, briefly, like paper' },
  { kind: 'Ancient Beacon', blurb: 'a beacon older than any chart on file' },
  { kind: 'Dark Nebula Pocket', blurb: 'a cold pocket where sensors go quiet' },
  { kind: 'Lost Probe', blurb: 'a probe from a survey that never came home' },
];

const DERELICT_NAMES = [
  'the freighter CALLOW', 'the arkship MERIDIAN', 'the surveyor TALON',
  'the colony barge HESPER', 'the courier WISP', 'the cruiser VANTAGE',
];

export function buildGalaxy(seed) {
  const rng = makeRng(seed);
  const usedNames = new Set();
  const systems = [];
  let guard = 0;
  while (systems.length < SYSTEM_COUNT && guard < 5000) {
    guard += 1;
    const x = rng.range(260, WORLD_WIDTH - 260);
    const y = rng.range(260, WORLD_HEIGHT - 260);
    let clear = true;
    for (const other of systems) {
      const dx = other.x - x;
      const dy = other.y - y;
      if (dx * dx + dy * dy < 520 * 520) { clear = false; break; }
    }
    if (!clear) continue;
    const starColor = rng.pick(STAR_COLORS);
    const planetCount = rng.int(2, 5);
    const planets = [];
    for (let i = 0; i < planetCount; i += 1) {
      let name = rng.pick(PLANET_NAMES);
      while (usedNames.has(name)) name = rng.pick(PLANET_NAMES) + '-' + rng.int(2, 9);
      usedNames.add(name);
      const type = rng.pick(PLANET_TYPES);
      planets.push({
        id: `p${systems.length}-${i}`,
        name,
        kind: type.kind,
        color: type.color,
        oreRichness: type.ore,
        orbit: 110 + i * rng.range(62, 88),
        angle: rng.range(0, Math.PI * 2),
        orbitSpeed: rng.range(0.02, 0.06) * (rng.chance(0.5) ? 1 : -1),
        radius: rng.range(13, 30),
        scanned: false,
        mined: 0,
        x: 0,
        y: 0,
      });
    }
    const anomalies = [];
    const anomalyCount = rng.int(1, 3);
    for (let i = 0; i < anomalyCount; i += 1) {
      const kind = rng.pick(ANOMALY_KINDS);
      anomalies.push({
        id: `a${systems.length}-${i}`,
        kind: kind.kind,
        blurb: kind.blurb,
        x: x + rng.range(-420, 420),
        y: y + rng.range(-420, 420),
        scanned: false,
        encounter: rng.chance(0.45),
      });
    }
    const derelict = rng.chance(0.55) ? {
      id: `d${systems.length}`,
      name: rng.pick(DERELICT_NAMES),
      x: x + rng.range(-380, 380),
      y: y + rng.range(-380, 380),
      scanned: false,
      looted: false,
    } : null;
    const asteroids = [];
    const beltCount = rng.int(8, 16);
    for (let i = 0; i < beltCount; i += 1) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(300, 460);
      asteroids.push({
        id: `r${systems.length}-${i}`,
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        radius: rng.range(5, 11),
        ore: rng.int(2, 6),
      });
    }
    systems.push({
      id: `s${systems.length}`,
      name: STAR_NAMES[systems.length],
      x,
      y,
      starColor,
      starRadius: rng.range(26, 40),
      planets,
      anomalies,
      derelict,
      asteroids,
      hasStation: systems.length === 0 || rng.chance(0.45),
      visited: false,
      charted: false,
    });
  }
  // Home system always has a station: the player starts there.
  systems[0].hasStation = true;
  const stations = systems.filter((s) => s.hasStation).map((s) => ({
    systemId: s.id,
    name: `${s.name} Exchange`,
    x: s.x + 150,
    y: s.y - 120,
    fuelPrice: 2 + Math.floor(rng.range(0, 3)),
    orePrice: 9 + Math.floor(rng.range(0, 7)),
  }));
  // Background stars for the canvas, fixed per seed.
  const backgroundStars = [];
  for (let i = 0; i < 420; i += 1) {
    backgroundStars.push({
      x: rng.range(0, WORLD_WIDTH),
      y: rng.range(0, WORLD_HEIGHT),
      r: rng.range(0.5, 1.8),
      twinkle: rng.range(0, Math.PI * 2),
    });
  }
  const nebulae = [];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: rng.range(0, WORLD_WIDTH),
      y: rng.range(0, WORLD_HEIGHT),
      r: rng.range(220, 480),
      color: rng.pick(['#5e60ce', '#7b2cbf', '#0f766e', '#9d4edd', '#4361ee']),
    });
  }
  return { seed, systems, stations, backgroundStars, nebulae };
}

export function planetPosition(system, planet) {
  return {
    x: system.x + Math.cos(planet.angle) * planet.orbit,
    y: system.y + Math.sin(planet.angle) * planet.orbit,
  };
}

export function refreshPlanetPositions(galaxy, dt) {
  for (const system of galaxy.systems) {
    for (const planet of system.planets) {
      planet.angle += planet.orbitSpeed * dt;
      const pos = planetPosition(system, planet);
      planet.x = pos.x;
      planet.y = pos.y;
    }
  }
}

export function nearestSystem(galaxy, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const system of galaxy.systems) {
    const dx = system.x - x;
    const dy = system.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = system; }
  }
  return best;
}
