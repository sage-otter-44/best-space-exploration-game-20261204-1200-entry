// Boot, input and HUD for STARFALL CARTOGRAPHER.
// One job: wire the canvas, the keyboard and mouse, and the DOM panels (HUD, discovery
// log, missions, trade, encounters, help) to the game state, and run the frame loop.
// A ?shot=cover|scan|trade|map query builds a scripted scene instead of a live game.

import { createGame, stepGame, startScan, startMining, dock, undock, sellOre, buyFuel, jumpToSystem, selectAt, resolveEncounter, currentSystem, addLog } from './game.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { buildShotScene } from './shots.js';
import { buyUpgrade, UPGRADES } from './ship.js';

const canvas = document.getElementById('cv');
const renderer = createRenderer(canvas);
const audio = createAudio();

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = shotName ? 20261204 : (Math.floor(Math.random() * 1e9) + 1);

let state;
if (shotName) {
  state = buildShotScene(shotName, audio);
} else {
  state = createGame(seed, audio);
  state.started = true;
}
window.__game = state;
window.__shotReady = !!shotName;

const $ = (id) => document.getElementById(id);
let lastTradeSig = '';
let lastEncounter = null;
const hud = {
  fuel: $('hud-fuel'), credits: $('hud-credits'), ore: $('hud-ore'),
  hull: $('hud-hull'), day: $('hud-day'), system: $('hud-system'),
  speed: $('hud-speed'), log: $('log-list'), missions: $('mission-list'),
  message: $('message'), context: $('context-bar'), help: $('help-overlay'),
  trade: $('trade-panel'), encounter: $('encounter-panel'),
};

function fmt(n) { return Math.floor(n).toString(); }

function renderHud() {
  const ship = state.ship;
  hud.fuel.textContent = `${fmt(ship.fuel)} / ${ship.maxFuel}`;
  hud.credits.textContent = `${fmt(ship.credits)} cr`;
  hud.ore.textContent = `${ship.ore} / ${ship.maxOre}`;
  hud.hull.textContent = `${fmt(ship.hull)}% · shields ${fmt(ship.shields)}`;
  hud.day.textContent = `Day ${state.day}`;
  const sys = currentSystem(state);
  hud.system.textContent = sys ? `${sys.name} system` : 'Deep space';
  hud.speed.textContent = `${fmt(Math.hypot(ship.vx, ship.vy))} u/s`;
  hud.fuel.parentElement.classList.toggle('low', ship.fuel < 20);
  // Discovery log, newest first.
  hud.log.innerHTML = state.log.slice(0, 9).map((e) =>
    `<div class="log-line"><span class="log-day">D${e.day}</span> ${escapeHtml(e.text)}</div>`).join('');
  // Missions.
  hud.missions.innerHTML = state.missions.map((m) =>
    `<div class="mission ${m.done ? 'done' : ''}"><b>${escapeHtml(m.name)}</b> — ${escapeHtml(m.desc)} ` +
    `<span>${m.done ? 'DONE ✓' : `${m.progress}/${m.target}`}</span></div>`).join('');
  // Context hint bar: what the nearest action is.
  hud.context.textContent = contextHint();
  hud.message.textContent = state.messageTimer > 0 ? state.message : '';
  hud.message.style.opacity = state.messageTimer > 0 ? '1' : '0';
  renderTrade();
  renderEncounter();
}

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function contextHint() {
  if (state.dockedStation) return 'Docked — trade below, or press F to undock.';
  if (state.encounter) return 'First contact — choose a response.';
  const sel = state.selection;
  if (state.scan) return 'Scanning… hold position.';
  if (state.mining) return 'Mining… hold position.';
  if (sel) {
    const label = sel.obj.name || sel.obj.kind || sel.kind;
    if (sel.kind === 'planet') return `${label} selected — E to scan, M to mine when close.`;
    if (sel.kind === 'anomaly') return `${label} selected — E to scan it.`;
    if (sel.kind === 'derelict') return `${label} selected — E to board and salvage.`;
    if (sel.kind === 'asteroid') return 'Asteroid selected — M to mine when close.';
    if (sel.kind === 'station') return `${label} selected — F to dock when close.`;
    if (sel.kind === 'system') return `${label} system selected — J to jump (${sel.obj.id === currentSystem(state).id ? 'here' : 'costs fuel'}).`;
  }
  return 'WASD / arrows to fly · click to select · E scan · M mine · F dock · J jump · H help';
}

function renderTrade() {
  const panel = hud.trade;
  const station = state.dockedStation;
  if (!station) { panel.classList.add('hidden'); lastTradeSig = ''; return; }
  panel.classList.remove('hidden');
  const ship = state.ship;
  // The trade panel holds buttons, so rebuild it only when something it shows
  // changed — re-writing innerHTML every frame would detach a button under a
  // player's finger between mousedown and mouseup.
  const sig = [station.systemId, ship.ore, Math.floor(ship.credits), Math.floor(ship.fuel),
    Object.values(ship.upgrades).join(',')].join('|');
  if (sig === lastTradeSig) return;
  lastTradeSig = sig;
  $('trade-title').textContent = station.name;
  $('trade-ore-price').textContent = `${station.orePrice} cr / ore`;
  $('trade-fuel-price').textContent = `${station.fuelPrice} cr / fuel`;
  $('trade-sell').disabled = ship.ore <= 0;
  $('trade-sell').textContent = ship.ore > 0 ? `Sell ${ship.ore} ore (+${ship.ore * station.orePrice} cr)` : 'No ore to sell';
  $('trade-fuel').disabled = ship.fuel >= ship.maxFuel || ship.credits < station.fuelPrice;
  $('trade-fuel').textContent = ship.fuel >= ship.maxFuel ? 'Tanks full' : `Refuel (${Math.ceil(ship.maxFuel - ship.fuel)} fuel)`;
  const list = $('upgrade-list');
  list.innerHTML = UPGRADES.map((u) => {
    const level = ship.upgrades[u.id];
    const cost = u.cost * (level + 1);
    const maxed = level >= u.max;
    return `<div class="upgrade"><div><b>${escapeHtml(u.name)}</b> <span>Lv ${level}/${u.max}</span><br>` +
      `<small>${escapeHtml(u.desc)}</small></div>` +
      `<button data-upgrade="${u.id}" ${maxed || ship.credits < cost ? 'disabled' : ''}>` +
      `${maxed ? 'MAXED' : `Buy ${cost} cr`}</button></div>`;
  }).join('');
}

function renderEncounter() {
  const panel = hud.encounter;
  const enc = state.encounter;
  if (!enc) { panel.classList.add('hidden'); lastEncounter = null; return; }
  panel.classList.remove('hidden');
  // Same as the trade panel: rebuild the choice buttons only when the encounter
  // itself changes, never under a click in progress.
  if (enc === lastEncounter) return;
  lastEncounter = enc;
  $('encounter-title').textContent = enc.title;
  $('encounter-text').textContent = 'A presence answers your scan — not hostile, not quite friendly. It waits for your move.';
  const box = $('encounter-choices');
  box.innerHTML = enc.options.map((o, i) =>
    `<button data-choice="${i}">${escapeHtml(o.label)}</button>`).join('');
}

// ---- Input ----
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  audio.start();
  const dir = KEYMAP[e.code];
  if (dir) { state.input[dir] = true; e.preventDefault(); return; }
  if (e.code === 'KeyE') startScan(state);
  else if (e.code === 'KeyM') startMining(state);
  else if (e.code === 'KeyF') {
    if (state.dockedStation) undock(state);
    else dock(state);
  }
  else if (e.code === 'KeyJ') {
    const sel = state.selection;
    if (sel && sel.kind === 'system') jumpToSystem(state, sel.obj);
    else showJumpHint();
  } else if (e.code === 'KeyH') {
    hud.help.classList.toggle('hidden');
  } else if (e.code === 'KeyN') {
    const muted = audio.toggleMute();
    state.message = muted ? 'Sound muted (N to unmute).' : 'Sound on.';
    state.messageTimer = 2;
  } else if (e.code === 'Escape') {
    hud.help.classList.add('hidden');
    if (state.dockedStation) undock(state);
    else if (state.encounter) { /* encounters must be answered */ }
    else state.paused = !state.paused;
  }
});
window.addEventListener('keyup', (e) => {
  const dir = KEYMAP[e.code];
  if (dir) state.input[dir] = false;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.start();
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const cam = state.camera;
  const wx = (mx - cam.viewW / 2) / cam.zoom + cam.x;
  const wy = (my - cam.viewH / 2) / cam.zoom + cam.y;
  selectAt(state, wx, wy);
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const cam = state.camera;
  cam.zoom = Math.max(0.4, Math.min(1.6, cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
}, { passive: false });

function showJumpHint() {
  state.message = 'Click a star system first, then press J to jump to it.';
  state.messageTimer = 3;
}

// Trade + encounter buttons (event delegation, survives re-renders).
document.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  audio.start();
  if (btn.id === 'trade-sell') {
    const earned = sellOre(state);
    if (earned > 0) showTradeNote(`Sold ore for ${earned} credits.`);
  } else if (btn.id === 'trade-fuel') {
    if (buyFuel(state)) showTradeNote('Tanks refuelled.');
  } else if (btn.id === 'trade-undock') {
    undock(state);
  } else if (btn.dataset.upgrade) {
    const res = buyUpgrade(state.ship, btn.dataset.upgrade);
    showTradeNote(res.reason);
    if (res.ok) audio.trade();
  } else if (btn.dataset.choice !== undefined) {
    resolveEncounter(state, Number(btn.dataset.choice));
  } else if (btn.id === 'help-close' || btn.id === 'start-play') {
    hud.help.classList.add('hidden');
  } else if (btn.id === 'mute-btn') {
    const muted = audio.toggleMute();
    btn.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  }
});

function showTradeNote(text) {
  state.message = text;
  state.messageTimer = 3;
}

// ---- Resize + loop ----
function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.resize(w, h, dpr);
  state.camera.viewW = w;
  state.camera.viewH = h;
}
window.addEventListener('resize', fit);
fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotName) stepGame(state, dt);
  renderer.draw(state);
  renderHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// First-visit help: shown for a live player until they close it; hidden in scripted
// screenshot scenes so the frame shows the game itself, not the help card.
if (shotName) hud.help.classList.add('hidden');
else hud.help.classList.remove('hidden');
