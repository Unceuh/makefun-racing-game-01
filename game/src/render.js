// Everything the eye sees: the coastal circuit, the cars, the particles,
// the HUD (lap, position, speed, time, minimap) and the screens. The
// camera follows the player and never rotates, so the track's shape stays
// readable — and the minimap shows the whole loop at a glance.
import { CARS, CAR, KMH_PER_PX, LAPS, WORLD } from './config.js';
import { forwardSpeed } from './car.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './world.js';

const VIEW_W = 1280;
const VIEW_H = 800;

/** Format milliseconds as M:SS.mmm. */
export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

/** A renderer bound to one canvas. */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const state = {
    /** Clickable buttons on the current screen, by name. */
    buttons: {},
    camera: { x: WORLD.width / 2, y: WORLD.height / 2, scale: 0.62 },
  };

  /** Centre the camera on the player, looking a little way ahead. */
  function updateCamera(player) {
    const speed01 = Math.min(1, Math.abs(forwardSpeed(player)) / CAR.topSpeed);
    const scale = 0.64 - speed01 * 0.07;
    const look = 0.22;
    const cx = player.x + player.vx * look;
    const cy = player.y + player.vy * look;
    const vw = VIEW_W / scale;
    const vh = VIEW_H / scale;
    state.camera.x = Math.max(vw / 2, Math.min(WORLD.width - vw / 2, cx));
    state.camera.y = Math.max(vh / 2, Math.min(WORLD.height - vh / 2, cy));
    state.camera.scale = scale;
  }

  function drawTrack(world) {
    const { track } = world;
    const pts = track.samples;
    // Sea along the north edge, then the sand strip beneath it.
    ctx.fillStyle = '#2a7f9e';
    ctx.fillRect(-100, -100, WORLD.width + 200, 440);
    ctx.fillStyle = '#7ec8e3';
    for (let x = 0; x < WORLD.width; x += 90) {
      ctx.beginPath();
      ctx.ellipse(x + 40, 300 + ((x * 7) % 40), 70, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e8d29a';
    ctx.fillRect(-100, 330, WORLD.width + 200, 80);
    // Grass.
    ctx.fillStyle = '#4c9a4c';
    ctx.fillRect(-100, 410, WORLD.width + 200, WORLD.height - 310);
    ctx.fillStyle = '#449144';
    for (let i = 0; i < 260; i += 1) {
      const x = (i * 977) % WORLD.width;
      const y = 410 + ((i * 613) % (WORLD.height - 410));
      ctx.fillRect(x, y, 60, 14);
    }
    // Asphalt ribbon with a white border.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = '#f5f5f0';
    ctx.lineWidth = track.halfWidth * 2 + 12;
    ctx.stroke();
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245,245,240,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 44]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red-and-white kerbs where the track turns hard.
    for (let i = 0; i < track.count; i += 6) {
      if (Math.abs(track.curvature[i]) < 0.009) continue;
      const p = pts[i];
      const t = track.tangents[i];
      const turn = track.curvature[i] > 0 ? 1 : -1;
      const nx = -t.y * turn;
      const ny = t.x * turn;
      const seg = Math.floor(i / 6) % 2 === 0 ? '#e63946' : '#f5f5f0';
      ctx.strokeStyle = seg;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(p.x + nx * (track.halfWidth - 2), p.y + ny * (track.halfWidth - 2));
      ctx.lineTo(p.x + nx * (track.halfWidth + 10), p.y + ny * (track.halfWidth + 10));
      ctx.stroke();
    }
    drawStartLine(world);
    drawGrandstand(world);
  }

  /** The chequered start/finish line and its gantry. */
  function drawStartLine(world) {
    const { track } = world;
    const p = track.samples[0];
    const t = track.tangents[0];
    const nx = -t.y;
    const ny = t.x;
    const cell = 14;
    for (let row = 0; row < 2; row += 1) {
      for (let k = -8; k < 8; k += 1) {
        const along = k * cell;
        const across = row * cell - cell;
        const x = p.x + t.x * along + nx * across;
        const y = p.y + t.y * along + ny * across;
        ctx.fillStyle = (row + k) % 2 === 0 ? '#111111' : '#f5f5f0';
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(t.y, t.x));
        ctx.fillRect(-cell / 2, -cell / 2, cell, cell);
        ctx.restore();
      }
    }
    // Gantry posts and banner over the line.
    ctx.fillStyle = '#222831';
    ctx.fillRect(p.x + nx * 78 - 6, p.y + ny * 78 - 46, 12, 46);
    ctx.fillRect(p.x - nx * 78 - 6, p.y - ny * 78 - 46, 12, 46);
    ctx.save();
    ctx.translate(p.x, p.y - 46);
    ctx.rotate(Math.atan2(t.y, t.x));
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-86, -16, 172, 32);
    ctx.fillStyle = '#222831';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MANDALIKA', 0, 1);
    ctx.restore();
  }

  /** Grandstand and tents south of the main straight. */
  function drawGrandstand(world) {
    const x0 = 950;
    const y0 = 2080;
    ctx.fillStyle = '#8d99ae';
    ctx.fillRect(x0, y0, 700, 90);
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 28; k += 1) {
        ctx.fillStyle = ['#e63946', '#ffd23f', '#4361ee', '#f1faee'][(row + k) % 4];
        ctx.fillRect(x0 + 14 + k * 24, y0 + 12 + row * 18, 16, 12);
      }
    }
    ctx.fillStyle = '#222831';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRIBUN UTAMA', x0 + 350, y0 + 108);
    // Paddock tents.
    for (let k = 0; k < 4; k += 1) {
      ctx.fillStyle = ['#e63946', '#4361ee', '#2a9d8f', '#fb8500'][k];
      ctx.beginPath();
      ctx.moveTo(1900 + k * 130, 2120);
      ctx.lineTo(1955 + k * 130, 2060);
      ctx.lineTo(2010 + k * 130, 2120);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** One palm tree: trunk and fronds. */
  function drawPalm(palm) {
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(palm.x, palm.y);
    ctx.lineTo(palm.x + Math.cos(palm.lean) * 10, palm.y - 26);
    ctx.stroke();
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 5;
    for (let k = 0; k < 6; k += 1) {
      const a = palm.lean + (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(palm.x + Math.cos(palm.lean) * 10, palm.y - 26);
      ctx.lineTo(palm.x + Math.cos(palm.lean) * 10 + Math.cos(a) * palm.r, palm.y - 26 + Math.sin(a) * palm.r * 0.6);
      ctx.stroke();
    }
  }

  /** One car: shadow, body, windshield, number, player marker. */
  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: nose to the right, silhouette by colour.
    ctx.fillStyle = car.def.color;
    ctx.strokeStyle = isPlayer ? '#ffd23f' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(16, -11);
    ctx.lineTo(-16, -12);
    ctx.lineTo(-23, -7);
    ctx.lineTo(-23, 7);
    ctx.lineTo(-16, 12);
    ctx.lineTo(16, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Windshield and rear window.
    ctx.fillStyle = '#1b263b';
    ctx.fillRect(4, -8, 10, 16);
    ctx.fillRect(-14, -8, 6, 16);
    // Number.
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.arc(-2, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.def.number), -2, 0.5);
    ctx.restore();
    if (isPlayer) {
      // Yellow marker above the player's car.
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#222831';
      ctx.lineWidth = 2;
      const bob = Math.sin(Date.now() / 240) * 3;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 34 + bob);
      ctx.lineTo(car.x - 8, car.y - 46 + bob);
      ctx.lineTo(car.x + 8, car.y - 46 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  /** Smoke and sparks. */
  function drawParticles(world) {
    for (const p of world.particles) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(220,220,220,${0.35 * a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10 + (1 - a) * 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(255,200,60,${a})`;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      }
    }
  }

  /** The whole loop, shrunk to a corner box, with every car as a dot. */
  function drawMinimap(world, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const sx = w / WORLD.width;
    const sy = h / WORLD.height;
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    world.track.samples.forEach((p, i) => {
      const px = x + p.x * sx;
      const py = y + p.y * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of world.cars) {
      const isPlayer = car === world.cars[world.playerIndex];
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(x + car.x * sx, y + car.y * sy, isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (isPlayer) {
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Big readable text with a dark outline. */
  function text(str, x, y, size, color, align = 'left', weight = 'bold') {
    ctx.font = `${weight} ${size}px sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = Math.max(3, size / 6);
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  function drawHud(world) {
    const player = world.cars[world.playerIndex];
    const kmh = Math.round(Math.abs(forwardSpeed(player)) * KMH_PER_PX);
    // Top left: lap and position.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(16, 16, 250, 84, 10);
    ctx.fill();
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 52, 30, '#ffffff');
    text(`POS ${player.position}/8`, 32, 88, 26, player.position <= 3 ? '#ffd23f' : '#ffffff');
    // Top right: race time and best lap.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W - 266, 16, 250, 84, 10);
    ctx.fill();
    text(formatTime(world.raceMs), VIEW_W - 32, 52, 28, '#ffffff', 'right');
    text(`TERBAIK ${formatTime(player.bestLapMs || world.bestLapMs)}`, VIEW_W - 32, 88, 20, '#a8dadc', 'right');
    // Bottom right: speed.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W - 216, VIEW_H - 96, 200, 80, 10);
    ctx.fill();
    text(String(kmh), VIEW_W - 66, VIEW_H - 36, 52, '#ffffff', 'right');
    text('km/h', VIEW_W - 28, VIEW_H - 36, 20, '#a8dadc', 'right');
    // Bottom left: minimap.
    drawMinimap(world, 16, VIEW_H - 156, 230, 140);
    // Messages.
    if (world.messageMs > 0 && world.message) {
      const alpha = Math.min(1, world.messageMs / 600);
      ctx.save();
      ctx.globalAlpha = alpha;
      text(world.message, VIEW_W / 2, 190, 54, '#ffd23f', 'center');
      ctx.restore();
    }
    if (player.wrongWay && world.screen === SCREEN_RACE) {
      const blink = Math.floor(Date.now() / 300) % 2 === 0;
      if (blink) text('ARAH SALAH!', VIEW_W / 2, 150, 40, '#e63946', 'center');
    }
    if (player.offTrack && world.screen === SCREEN_RACE) {
      text('OFF TRACK', VIEW_W / 2, VIEW_H - 116, 22, '#ffb703', 'center');
      // A yellow arrow over the car points back to the asphalt.
      const cam = state.camera;
      const sx = (player.x - cam.x) * cam.scale + VIEW_W / 2;
      const sy = (player.y - cam.y) * cam.scale + VIEW_H / 2;
      const p = world.track.samples[player.sample];
      const ang = Math.atan2(p.y - player.y, p.x - player.x);
      ctx.save();
      ctx.translate(sx, sy - 52);
      ctx.rotate(ang);
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#222831';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(30, 0);
      ctx.lineTo(14, -9);
      ctx.lineTo(14, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCountdown(world) {
    const left = Math.ceil(world.countdownMs / 1000);
    const cx = VIEW_W / 2;
    const cy = 220;
    for (let i = 0; i < 3; i += 1) {
      const lit = left <= 3 - i;
      ctx.fillStyle = lit ? '#e63946' : 'rgba(20,24,30,0.8)';
      ctx.strokeStyle = '#f5f5f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (left > 0) text(String(left), cx, cy + 130, 72, '#ffffff', 'center');
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(8,12,18,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('MANDALIKA RUSH', VIEW_W / 2, 210, 84, '#ffd23f', 'center');
    text('BALAPAN SIRKUIT PANTAI • LOMBOK', VIEW_W / 2, 262, 28, '#ffffff', 'center');
    text('3 LAP  •  8 PEMBALAP  •  SALIP MEREKA SEMUA', VIEW_W / 2, 306, 24, '#a8dadc', 'center');
    // Start button.
    const bx = VIEW_W / 2 - 140;
    const by = 360;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.roundRect(bx, by, 280, 72, 12);
    ctx.fill();
    ctx.fillStyle = '#222831';
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MULAI BALAPAN', VIEW_W / 2, by + 38);
    state.buttons.start = { x: bx, y: by, w: 280, h: 72 };
    text('↑ Gas   ↓ Rem/Mundur   ← → Belok   Space Drift   P Jeda   M Suara', VIEW_W / 2, 480, 20, '#ffffff', 'center');
    text('Klik tombol atau tekan Enter', VIEW_W / 2, 516, 20, '#a8dadc', 'center');
    const best = world.bestLapMs;
    if (best) text(`Lap tercepat: ${formatTime(best)}`, VIEW_W / 2, 570, 22, '#ffd23f', 'center');
  }

  function drawFinish(world) {
    const player = world.cars[world.playerIndex];
    ctx.fillStyle = 'rgba(8,12,18,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('FINISH!', VIEW_W / 2, 300, 96, '#ffd23f', 'center');
    text(`POSISI ${player.position} DARI 8  •  ${formatTime(player.totalMs)}`, VIEW_W / 2, 372, 32, '#ffffff', 'center');
    text(`Lap terbaik ${formatTime(player.bestLapMs)}`, VIEW_W / 2, 420, 26, '#a8dadc', 'center');
  }

  function drawResults(world) {
    ctx.fillStyle = 'rgba(8,12,18,0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('HASIL BALAPAN', VIEW_W / 2, 130, 56, '#ffd23f', 'center');
    text('MANDALIKA RUSH  •  3 LAP', VIEW_W / 2, 172, 22, '#a8dadc', 'center');
    const rows = world.results || [];
    const x0 = VIEW_W / 2 - 340;
    const y0 = 220;
    rows.forEach((car, i) => {
      const y = y0 + i * 52;
      const isPlayer = car === world.cars[world.playerIndex];
      if (isPlayer) {
        ctx.fillStyle = 'rgba(255,210,63,0.22)';
        ctx.beginPath();
        ctx.roundRect(x0 - 16, y - 32, 712, 46, 8);
        ctx.fill();
      }
      const placeColors = ['#ffd23f', '#dfe3e6', '#cd7f32'];
      text(`${i + 1}.`, x0, y, 26, placeColors[i] || '#ffffff');
      ctx.fillStyle = car.def.color;
      ctx.beginPath();
      ctx.arc(x0 + 90, y - 9, 12, 0, Math.PI * 2);
      ctx.fill();
      text(`${car.def.name}  #${car.def.number}`, x0 + 116, y, 26, isPlayer ? '#ffd23f' : '#ffffff');
      text(formatTime(car.finishMs), x0 + 700, y, 26, '#ffffff', 'right');
    });
    const bx = VIEW_W / 2 - 140;
    const by = y0 + rows.length * 52 + 30;
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.roundRect(bx, by, 280, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#222831';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BALAPAN LAGI', VIEW_W / 2, by + 33);
    state.buttons.restart = { x: bx, y: by, w: 280, h: 64 };
    text('Tekan Enter untuk balapan lagi', VIEW_W / 2, by + 100, 20, '#a8dadc', 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text('JEDA', VIEW_W / 2, 360, 72, '#ffffff', 'center');
    text('Tekan P untuk lanjut', VIEW_W / 2, 430, 26, '#a8dadc', 'center');
  }

  /** Paint one frame. `screen` is the world screen; `paused` overlays. */
  function draw(world, paused) {
    state.buttons = {};
    const player = world.cars[world.playerIndex];
    updateCamera(player);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#4c9a4c';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const cam = state.camera;
    ctx.setTransform(cam.scale, 0, 0, cam.scale, VIEW_W / 2 - cam.x * cam.scale, VIEW_H / 2 - cam.y * cam.scale);
    drawTrack(world);
    for (const stack of world.scenery.stacks) {
      ctx.fillStyle = '#222831';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, stack.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(stack.x, stack.y, stack.r - 5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const palm of world.scenery.palms) drawPalm(palm);
    // Cars, furthest first so nearer ones paint over.
    const sorted = [...world.cars].sort((a, b) => b.y - a.y);
    for (const car of sorted) drawCar(car, car === player);
    drawParticles(world);
    // Speed streaks at the screen edge when flat out.
    const speed01 = Math.min(1, Math.abs(forwardSpeed(player)) / CAR.topSpeed);
    if (speed01 > 0.75 && world.screen === SCREEN_RACE) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = `rgba(255,255,255,${(speed01 - 0.75) * 0.8})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const y = ((i * 173 + Date.now() / 3) % VIEW_H);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(90 + speed01 * 120, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW_H * 1.6 - 90 - speed01 * 120, y);
        ctx.lineTo(VIEW_H * 1.6, y);
        ctx.stroke();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (world.screen !== SCREEN_RESULTS) drawHud(world);
    if (world.screen === SCREEN_TITLE) drawTitle(world);
    else if (world.screen === SCREEN_COUNTDOWN) drawCountdown(world);
    else if (world.screen === SCREEN_FINISH) drawFinish(world);
    else if (world.screen === SCREEN_RESULTS) drawResults(world);
    if (paused) drawPaused();
  }

  return { draw, buttons: state.buttons, formatTime };
}

export { CARS, VIEW_W, VIEW_H };
