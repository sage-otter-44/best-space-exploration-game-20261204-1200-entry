// Ship physics and resources for STARFALL CARTOGRAPHER.
// One tiny job: the survey ship itself — thrust, drift, fuel burn, cargo, shields, upgrades.

export const UPGRADES = [
  { id: 'engine', name: 'Ion Engine Mk II', desc: '+45% thrust, -20% fuel burn', cost: 120, max: 2 },
  { id: 'scanner', name: 'Deep Scanner', desc: '+60% scan range, instant anomaly ID', cost: 90, max: 2 },
  { id: 'cargo', name: 'Cargo Racks', desc: '+25 ore capacity', cost: 80, max: 3 },
  { id: 'shields', name: 'Shield Lattice', desc: '+40 max shields', cost: 100, max: 2 },
  { id: 'tanks', name: 'Fuel Tanks', desc: '+40 max fuel', cost: 70, max: 2 },
];

export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    thrusting: false,
    fuel: 100, maxFuel: 100,
    credits: 40,
    ore: 0, maxOre: 25,
    hull: 100, maxHull: 100,
    shields: 50, maxShields: 50,
    upgrades: { engine: 0, scanner: 0, cargo: 0, shields: 0, tanks: 0 },
    trail: [],
  };
}

export function thrustPower(ship) {
  return 260 * (1 + 0.45 * ship.upgrades.engine);
}

export function fuelBurnRate(ship) {
  return 1.1 * (1 - 0.2 * ship.upgrades.engine);
}

export function scanRange(ship) {
  return 170 * (1 + 0.6 * ship.upgrades.scanner);
}

export function stepShip(ship, input, dt) {
  const power = thrustPower(ship);
  let ax = 0;
  let ay = 0;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  const len = Math.hypot(ax, ay);
  ship.thrusting = len > 0 && ship.fuel > 0;
  if (ship.thrusting) {
    ax /= len;
    ay /= len;
    ship.vx += ax * power * dt;
    ship.vy += ay * power * dt;
    ship.angle = Math.atan2(ay, ax);
    ship.fuel = Math.max(0, ship.fuel - fuelBurnRate(ship) * dt);
  }
  // Gentle drag so the ship drifts but never slides forever.
  const drag = Math.exp(-0.55 * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const maxSpeed = 340 * (1 + 0.3 * ship.upgrades.engine);
  if (speed > maxSpeed) {
    ship.vx = (ship.vx / speed) * maxSpeed;
    ship.vy = (ship.vy / speed) * maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(20, Math.min(3580, ship.x));
  ship.y = Math.max(20, Math.min(2580, ship.y));
  // Exhaust trail, newest first, capped so it never grows unbounded.
  if (ship.thrusting) {
    ship.trail.unshift({ x: ship.x - Math.cos(ship.angle) * 14, y: ship.y - Math.sin(ship.angle) * 14, life: 0.45 });
    if (ship.trail.length > 40) ship.trail.pop();
  }
  for (let i = ship.trail.length - 1; i >= 0; i -= 1) {
    ship.trail[i].life -= dt;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }
}

export function jumpCost(fromSystem, toSystem) {
  const dx = toSystem.x - fromSystem.x;
  const dy = toSystem.y - fromSystem.y;
  const dist = Math.hypot(dx, dy);
  return Math.min(40, 8 + Math.floor(dist / 90));
}

export function buyUpgrade(ship, id) {
  const def = UPGRADES.find((u) => u.id === id);
  if (!def) return { ok: false, reason: 'Unknown upgrade.' };
  if (ship.upgrades[id] >= def.max) return { ok: false, reason: `${def.name} is already maxed out.` };
  const cost = def.cost * (ship.upgrades[id] + 1);
  if (ship.credits < cost) return { ok: false, reason: `Need ${cost} credits for ${def.name}.` };
  ship.credits -= cost;
  ship.upgrades[id] += 1;
  if (id === 'cargo') ship.maxOre += 25;
  if (id === 'shields') { ship.maxShields += 40; ship.shields = ship.maxShields; }
  if (id === 'tanks') { ship.maxFuel += 40; ship.fuel = ship.maxFuel; }
  return { ok: true, reason: `${def.name} installed. ${def.desc}.` };
}
