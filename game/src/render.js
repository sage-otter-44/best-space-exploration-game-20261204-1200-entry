// Canvas rendering for STARFALL CARTOGRAPHER.
// One tiny job: draw the whole star chart — nebulae, stars, planets, the ship and its
// exhaust, selection rings and scan pulses — plus the corner mini-map. No images are
// loaded; every planet, star and ship is drawn with canvas paths and gradients.

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function resize(cssWidth, cssHeight, dpr) {
    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawBackground(galaxy, cam, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    // Nebulae, dim and slow.
    for (const neb of galaxy.nebulae) {
      const sx = (neb.x - cam.x) * cam.zoom + cam.viewW / 2;
      const sy = (neb.y - cam.y) * cam.zoom + cam.viewH / 2;
      const r = neb.r * cam.zoom;
      if (sx < -r || sx > cam.viewW + r || sy < -r || sy > cam.viewH + r) continue;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, neb.color + '2e');
      g.addColorStop(1, neb.color + '00');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Background stars with a slow twinkle.
    for (const star of galaxy.backgroundStars) {
      const sx = (star.x - cam.x) * cam.zoom + cam.viewW / 2;
      const sy = (star.y - cam.y) * cam.zoom + cam.viewH / 2;
      if (sx < 0 || sx > cam.viewW || sy < 0 || sy > cam.viewH) continue;
      const a = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 0.7 + star.twinkle));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#dfe8ff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.r * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function toScreen(cam, x, y) {
    return {
      x: (x - cam.x) * cam.zoom + cam.viewW / 2,
      y: (y - cam.y) * cam.zoom + cam.viewH / 2,
    };
  }

  function drawSystem(galaxy, system, cam, state) {
    const s = toScreen(cam, system.x, system.y);
    const r = system.starRadius * cam.zoom;
    if (s.x < -400 || s.x > cam.viewW + 400 || s.y < -400 || s.y > cam.viewH + 400) return;
    // Star glow.
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 3.2);
    glow.addColorStop(0, system.starColor);
    glow.addColorStop(0.35, system.starColor + '55');
    glow.addColorStop(1, system.starColor + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
    ctx.fill();
    // System label.
    ctx.fillStyle = 'rgba(223,232,255,0.85)';
    ctx.font = `600 ${Math.max(11, 13 * cam.zoom)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(system.name.toUpperCase(), s.x, s.y + r + 20);
    if (system.charted) {
      ctx.fillStyle = '#7ee787';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('CHARTED', s.x, s.y + r + 35);
    }
    // Orbit rings + planets.
    for (const planet of system.planets) {
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, planet.orbit * cam.zoom, 0, Math.PI * 2);
      ctx.stroke();
      const p = toScreen(cam, planet.x, planet.y);
      const pr = Math.max(3, planet.radius * cam.zoom);
      ctx.fillStyle = planet.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(p.x - pr * 0.3, p.y - pr * 0.3, pr * 0.55, 0, Math.PI * 2);
      ctx.fill();
      if (planet.kind === 'Gas Giant') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, pr * 1.7, pr * 0.5, -0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (planet.scanned) {
        ctx.strokeStyle = '#7ee787';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, pr + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (cam.zoom > 0.55) {
        ctx.fillStyle = 'rgba(223,232,255,0.75)';
        ctx.font = '11px system-ui, sans-serif';
        ctx.fillText(planet.name, p.x, p.y - pr - 7);
      }
    }
    // Asteroid belt.
    ctx.fillStyle = '#94a3b8';
    for (const rock of system.asteroids) {
      if (rock.ore <= 0) continue;
      const p = toScreen(cam, rock.x, rock.y);
      if (p.x < -10 || p.x > cam.viewW + 10 || p.y < -10 || p.y > cam.viewH + 10) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(2, rock.radius * cam.zoom * 0.7), 0, Math.PI * 2);
      ctx.fill();
    }
    // Anomalies: pulsing diamonds.
    for (const an of system.anomalies) {
      if (an.scanned) continue;
      const p = toScreen(cam, an.x, an.y);
      const pulse = 6 + 3 * Math.sin(state.time * 3 + an.x);
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - pulse);
      ctx.lineTo(p.x + pulse, p.y);
      ctx.lineTo(p.x, p.y + pulse);
      ctx.lineTo(p.x - pulse, p.y);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(240,171,252,0.9)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('?', p.x, p.y + 4);
    }
    // Derelict: a grey cross-hull.
    if (system.derelict && !system.derelict.looted) {
      const p = toScreen(cam, system.derelict.x, system.derelict.y);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y);
      ctx.lineTo(p.x + 10, p.y);
      ctx.moveTo(p.x, p.y - 6);
      ctx.lineTo(p.x, p.y + 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(203,213,225,0.8)';
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText('DERELICT', p.x, p.y + 20);
    }
  }

  function drawStation(galaxy, station, cam) {
    const p = toScreen(cam, station.x, station.y);
    if (p.x < -60 || p.x > cam.viewW + 60 || p.y < -60 || p.y > cam.viewH + 60) return;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 13, p.y - 13, 26, 26);
    ctx.beginPath();
    ctx.moveTo(p.x - 13, p.y);
    ctx.lineTo(p.x - 22, p.y);
    ctx.moveTo(p.x + 13, p.y);
    ctx.lineTo(p.x + 22, p.y);
    ctx.stroke();
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(125,211,252,0.9)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STATION', p.x, p.y + 30);
  }

  function drawShip(ship, cam, time) {
    const p = toScreen(cam, ship.x, ship.y);
    // Exhaust trail.
    for (const dot of ship.trail) {
      const tp = toScreen(cam, dot.x, dot.y);
      ctx.globalAlpha = Math.max(0, dot.life * 1.6);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, 3.5 * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Thrust flame.
    if (ship.thrusting) {
      const flame = 12 + 5 * Math.sin(time * 40);
      const bx = p.x - Math.cos(ship.angle) * 12;
      const by = p.y - Math.sin(ship.angle) * 12;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - Math.cos(ship.angle) * flame, by - Math.sin(ship.angle) * flame);
      ctx.lineTo(bx + Math.cos(ship.angle + 1.9) * 5, by + Math.sin(ship.angle + 1.9) * 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a survey-ship silhouette — dart nose, swept wings, cockpit dot.
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle + Math.PI / 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(9, 8);
    ctx.lineTo(4, 5);
    ctx.lineTo(0, 9);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-9, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Shield ring when shields are up.
    if (ship.shields > 0) {
      ctx.strokeStyle = `rgba(56,189,248,${0.25 + 0.2 * (ship.shields / ship.maxShields)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawSelection(state, cam) {
    const sel = state.selection;
    if (!sel) return;
    const target = sel.kind === 'planet' ? { x: sel.obj.x, y: sel.obj.y }
      : sel.kind === 'station' ? { x: sel.obj.x, y: sel.obj.y }
      : sel.kind === 'anomaly' ? { x: sel.obj.x, y: sel.obj.y }
      : sel.kind === 'derelict' ? { x: sel.obj.x, y: sel.obj.y }
      : sel.kind === 'system' ? { x: sel.obj.x, y: sel.obj.y }
      : { x: sel.obj.x, y: sel.obj.y };
    const p = toScreen(cam, target.x, target.y);
    const r = (sel.kind === 'system' ? 60 : 26) * cam.zoom + 8;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Line from the ship to the selection.
    const shipP = toScreen(cam, state.ship.x, state.ship.y);
    ctx.strokeStyle = 'rgba(250,204,21,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(shipP.x, shipP.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function drawScanPulse(state, cam) {
    if (!state.scan || state.scan.progress <= 0) return;
    const p = toScreen(cam, state.scan.x, state.scan.y);
    const r = 12 + state.scan.progress * 90;
    ctx.strokeStyle = `rgba(56,189,248,${1 - state.scan.progress})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawMinimap(galaxy, state, cam) {
    const w = 190;
    const h = 136;
    const x0 = cam.viewW - w - 14;
    const y0 = cam.viewH - h - 14;
    const sx = w / 3600;
    const sy = h / 2600;
    ctx.fillStyle = 'rgba(2,6,23,0.72)';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(148,163,184,0.5)';
    ctx.strokeRect(x0, y0, w, h);
    for (const system of galaxy.systems) {
      ctx.fillStyle = system.charted ? '#7ee787' : system.starColor;
      ctx.beginPath();
      ctx.arc(x0 + system.x * sx, y0 + system.y * sy, system.charted ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x0 + state.ship.x * sx, y0 + state.ship.y * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Viewport rectangle, clamped inside the mini-map so a zoomed-out view never
    // draws past the panel edge.
    const vx = Math.max(x0, Math.min(x0 + w, x0 + (cam.x - cam.viewW / 2 / cam.zoom) * sx));
    const vy = Math.max(y0, Math.min(y0 + h, y0 + (cam.y - cam.viewH / 2 / cam.zoom) * sy));
    const vw = Math.min(w - (vx - x0), (cam.viewW / cam.zoom) * sx);
    const vh = Math.min(h - (vy - y0), (cam.viewH / cam.zoom) * sy);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeRect(vx, vy, vw, vh);
  }

  function draw(state) {
    const galaxy = state.galaxy;
    const cam = state.camera;
    drawBackground(galaxy, cam, state.time);
    for (const system of galaxy.systems) drawSystem(galaxy, system, cam, state);
    for (const station of galaxy.stations) drawStation(galaxy, station, cam);
    drawSelection(state, cam);
    drawScanPulse(state, cam);
    drawShip(state.ship, cam, state.time);
    drawMinimap(galaxy, state, cam);
  }

  return { resize, draw, toScreen };
}
