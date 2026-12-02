// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x480 playfield is scaled to fit the window and centred, the
// margin filled with the backdrop colour. The track is one closed loop you
// can read at a glance: green grass, pale dirt runoff, dark asphalt with
// white edges, red-white curbs on the corners, a dashed centre line and a
// chequered start/finish band. Cars are drawn as seen from above, each a
// different silhouette and colour, with a number roundel on the roof.
import { CAR, DRIVERS, FIELD, FONT, PALETTE, TOTAL_LAPS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const PANEL = { width: 640, line: 32 };

function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const secs = seconds - minutes * 60;
  return `${String(minutes).padStart(2, '0')}:${secs.toFixed(3).padStart(6, '0')}`;
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  // Fixed tufts and patches on the grass, drawn from a seeded scatter so
  // every run paints the same hillside.
  const tufts = [];
  for (let i = 0; i < 260; i += 1) {
    tufts.push({ x: random() * FIELD.width, y: random() * FIELD.height, r: 2 + random() * 5, light: random() < 0.5 });
  }
  const trees = [];
  for (let i = 0; i < 14; i += 1) {
    trees.push({ x: 30 + random() * (FIELD.width - 60), y: 26 + random() * (FIELD.height - 52), r: 9 + random() * 7 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '600') {
    if (!fonts.has(size + weight)) fonts.set(size + weight, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(size + weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function traceCentreline(track) {
    context.beginPath();
    const samples = track.samples;
    context.moveTo(samples[0][0], samples[0][1]);
    for (let i = 1; i < samples.length; i += 1) context.lineTo(samples[i][0], samples[i][1]);
    context.closePath();
  }

  function drawGrass() {
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const tuft of tufts) {
      context.fillStyle = tuft.light ? PALETTE.grassLight : PALETTE.grassDark;
      context.beginPath();
      context.arc(tuft.x, tuft.y, tuft.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack(state) {
    const track = state.track;
    // Dirt runoff outside the asphalt.
    context.lineJoin = 'round';
    context.lineCap = 'round';
    traceCentreline(track);
    context.strokeStyle = PALETTE.dirt;
    context.lineWidth = track.halfWidth * 2 + 22;
    context.stroke();
    // Asphalt.
    traceCentreline(track);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = track.halfWidth * 2;
    context.stroke();
    // White edges.
    traceCentreline(track);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = 3;
    context.setLineDash([]);
    context.stroke();
    // Red-white curbs on the tightest corners: short dashes hugging the edge.
    context.save();
    traceCentreline(track);
    context.clip();
    for (let i = 0; i < track.count; i += 12) {
      if (track.curvatureAt(i) < 0.45) continue;
      const p = track.pointAt(i);
      const h = track.headingAt(i);
      const nx = Math.cos(h + Math.PI / 2);
      const ny = Math.sin(h + Math.PI / 2);
      context.fillStyle = (Math.floor(i / 12) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(p[0] + nx * (track.halfWidth - 8) - 5, p[1] + ny * (track.halfWidth - 8) - 5, 10, 10);
    }
    context.restore();
    // Dashed centre line.
    traceCentreline(track);
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 2;
    context.setLineDash([14, 18]);
    context.stroke();
    context.setLineDash([]);
    drawFinishLine(state);
  }

  function drawFinishLine(state) {
    const track = state.track;
    const start = track.start();
    const h = start.angle;
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    const cell = 10.5;
    for (let row = -2; row < 2; row += 1) {
      for (let col = -4; col < 4; col += 1) {
        const even = (row + col) % 2 === 0;
        context.fillStyle = even ? '#111111' : '#f5f5f5';
        const cx = start.x + Math.cos(h) * row * cell + nx * col * cell;
        const cy = start.y + Math.sin(h) * row * cell + ny * col * cell;
        context.save();
        context.translate(cx, cy);
        context.rotate(h);
        context.fillRect(-cell / 2, -cell / 2, cell, cell);
        context.restore();
      }
    }
  }

  function drawTrees(state) {
    const track = state.track;
    for (const tree of trees) {
      if (track.distanceToCentre(tree.x, tree.y) < track.halfWidth + 26) continue;
      context.fillStyle = '#1d4d1a';
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2f7a26';
      context.beginPath();
      context.arc(tree.x - 2, tree.y - 2, tree.r * 0.7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCar(car) {
    const driver = car.driver;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width);
    // Body: a long nose, a narrower tail — each driver a different silhouette.
    context.fillStyle = driver.color;
    context.beginPath();
    const nose = driver.number === 7 ? 4 : 8;
    context.moveTo(CAR.length / 2, 0);
    context.lineTo(CAR.length / 2 - nose, -CAR.width / 2);
    context.lineTo(-CAR.length / 2 + 4, -CAR.width / 2);
    context.lineTo(-CAR.length / 2, 0);
    context.lineTo(-CAR.length / 2 + 4, CAR.width / 2);
    context.lineTo(CAR.length / 2 - nose, CAR.width / 2);
    context.closePath();
    context.fill();
    // Roof and windshield.
    context.fillStyle = driver.dark;
    context.fillRect(-4, -CAR.width / 2 + 3, 12, CAR.width - 6);
    context.fillStyle = '#cfe8ff';
    context.fillRect(8, -CAR.width / 2 + 4, 5, CAR.width - 8);
    // Spoiler.
    context.fillStyle = '#1c1c1c';
    context.fillRect(-CAR.length / 2 - 1, -CAR.width / 2 - 1, 4, CAR.width + 2);
    // Headlights.
    context.fillStyle = '#fff6b0';
    context.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 2, 2, 3);
    context.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 5, 2, 3);
    // Number roundel on the roof.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(2, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#111111';
    context.font = `700 8px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(driver.number), 2, 0.5);
    context.restore();
    // Off-track dust puff behind a car in the grass.
    if (car.offTrack && car.speed > 80) {
      context.fillStyle = 'rgba(190,170,130,0.5)';
      context.beginPath();
      context.arc(car.x - Math.cos(car.angle) * 18, car.y - Math.sin(car.angle) * 18, 6, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSmoke(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / 0.7) * 0.55;
      context.fillStyle = '#dddddd';
      context.beginPath();
      context.arc(p.x, p.y, p.size * (1.6 - p.life), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawHud(state, screen) {
    const player = state.player;
    const speedKmh = Math.round(player.speed * 0.62);
    // Top-left: lap.
    context.fillStyle = 'rgba(16,20,16,0.82)';
    context.fillRect(14, 12, 168, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(14, 12, 168, 64);
    text(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 26, 40, 26, PALETTE.text, 'left', '800');
    text(`TIME ${formatTime(state.raceTime)}`, 26, 66, 15, PALETTE.muted, 'left');
    // Top-centre: speed.
    context.fillStyle = 'rgba(16,20,16,0.82)';
    context.fillRect(FIELD.width / 2 - 95, 12, 190, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(FIELD.width / 2 - 95, 12, 190, 64);
    text(`${speedKmh}`, FIELD.width / 2 - 18, 52, 40, speedKmh > 220 ? PALETTE.accent : PALETTE.text, 'right', '800');
    text('km/h', FIELD.width / 2 + 78, 52, 18, PALETTE.muted, 'right');
    if (player.bestLap !== null) text(`BEST ${formatTime(player.bestLap)}`, FIELD.width / 2, 66, 13, PALETTE.muted, 'center');
    // Top-right: position.
    const pos = state.world.positionOf(player);
    context.fillStyle = 'rgba(16,20,16,0.82)';
    context.fillRect(FIELD.width - 182, 12, 168, 64);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(FIELD.width - 182, 12, 168, 64);
    text(`POS ${pos}/4`, FIELD.width - 170, 40, 26, pos === 1 ? PALETTE.accent : PALETTE.text, 'left', '800');
    const gap = state.world.positions().indexOf(0) === 0 ? 'LEADING' : 'CHASE THE LEADER';
    text(gap, FIELD.width - 170, 66, 13, PALETTE.muted, 'left');
    // Bottom: race progress bar with every car as a dot.
    const barX = FIELD.width / 2 - 220;
    const barY = FIELD.height - 26;
    context.fillStyle = 'rgba(16,20,16,0.82)';
    context.fillRect(barX - 10, barY - 8, 460, 18);
    context.fillStyle = '#2c3a30';
    context.fillRect(barX, barY, 440, 4);
    for (const car of state.cars) {
      const frac = ((car.lap - 1) + car.progress / state.track.count) / TOTAL_LAPS;
      const x = barX + Math.max(0, Math.min(1, frac)) * 440;
      context.fillStyle = car.driver.color;
      context.beginPath();
      context.arc(x, barY + 2, car.index === 0 ? 7 : 5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#111111';
      context.lineWidth = 1.5;
      context.stroke();
    }
    text('RACE', barX - 10, barY + 5, 12, PALETTE.muted, 'right');
    if (player.offTrack && screen === SCREEN_RACE) text('OFF TRACK — SLOW!', FIELD.width / 2, FIELD.height - 44, 18, '#ff9d5c', 'center', '800');
  }

  function drawPanel(title, lines, prompt) {
    const height = 120 + lines.length * PANEL.line + 56;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(16,22,17,0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.accent, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 116 + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.text, 'center', '700');
  }

  function drawCountdownLights(state) {
    const step = state.countdownStep;
    const cx = FIELD.width / 2;
    const cy = 108;
    for (let i = 0; i < 3; i += 1) {
      const lit = step > i;
      context.fillStyle = lit ? '#ff2e1f' : '#3a1512';
      context.beginPath();
      context.arc(cx - 44 + i * 44, cy, 16, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#111111';
      context.lineWidth = 2;
      context.stroke();
    }
    if (step >= 3) text('GO!', cx, cy + 62, 40, '#7ee081', 'center', '800');
  }

  function drawResults(state) {
    const results = state.results || [];
    const height = 110 + results.length * 36 + 70;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(16,22,17,0.94)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    const playerPlace = results.find((r) => r.isPlayer);
    text(playerPlace && playerPlace.place === 1 ? 'YOU WIN THE RIDGE!' : 'RACE OVER', FIELD.width / 2, y + 56, 38, PALETTE.accent, 'center', '800');
    for (let i = 0; i < results.length; i += 1) {
      const r = results[i];
      const rowY = y + 104 + i * 36;
      text(`${r.place}`, FIELD.width / 2 - 240, rowY, 20, r.isPlayer ? PALETTE.accent : PALETTE.text, 'center', '800');
      context.fillStyle = r.color;
      context.fillRect(FIELD.width / 2 - 214, rowY - 16, 18, 18);
      text(r.name, FIELD.width / 2 - 186, rowY, 20, r.isPlayer ? PALETTE.accent : PALETTE.text, 'left', '700');
      text(formatTime(r.time), FIELD.width / 2 + 240, rowY, 20, PALETTE.muted, 'right');
    }
    const player = state.player;
    text(`YOUR TIME ${formatTime(player.finishTime)}   BEST LAP ${formatTime(player.bestLap)}`, FIELD.width / 2, y + height - 28, 18, PALETTE.text, 'center');
  }

  /** Paint one frame: the hillside, the track, the cars, then the HUD or a panel. */
  function draw(state, screen, bestLapMs) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrass();
    drawTrack(state);
    drawTrees(state);
    drawSmoke(state);
    for (const car of state.cars) drawCar(car);
    if (screen === SCREEN_TITLE) {
      const titleLines = [
        'Three laps of the ridge loop. Brake early, drift the hairpin,',
        'stay on the asphalt — the grass eats your speed.',
        'Arrow keys or WASD to drive · Space to drift · P to pause',
        bestLapMs > 0 ? `Best lap ${formatTime(bestLapMs / 1000)}` : 'No best lap yet — set one!',
      ];
      drawPanel('RIDGE RUSH RACING', titleLines, 'Press Space or click START to race');
    } else if (screen === SCREEN_COUNTDOWN) {
      drawCountdownLights(state);
      drawHud(state, screen);
    } else if (screen === SCREEN_RACE || screen === SCREEN_PAUSED) {
      drawHud(state, screen);
      if (state.player.finished) {
        context.fillStyle = 'rgba(16,20,16,0.85)';
        context.fillRect(FIELD.width / 2 - 150, 96, 300, 62);
        context.strokeStyle = PALETTE.accent;
        context.lineWidth = 2;
        context.strokeRect(FIELD.width / 2 - 150, 96, 300, 62);
        text('FINISH!', FIELD.width / 2, 140, 40, PALETTE.accent, 'center', '800');
      }
      if (screen === SCREEN_PAUSED) {
        drawPanel('PAUSED', ['The ridge will wait for you.'], 'Press P or Space to keep racing');
      }
    } else if (screen === SCREEN_FINISHED) {
      drawHud(state, screen);
      drawResults(state);
    }
  }

  return { draw, resize };
}

export { formatTime };
