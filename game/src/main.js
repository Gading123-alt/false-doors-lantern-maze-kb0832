// THE WALLS REMEMBER YOUR LIES — canvas renderer + game loop.
// Keyboard (arrows/WASD), mouse (click a neighbouring cell / drag to steer),
// touch D-pad. ?shot=1..4 renders deterministic showcase states for the
// dossier screenshots; ?autopilot=1 walks the BFS winning plan cold and
// writes the verdict into the DOM (cold-play gate).
import { LEVELS, buildLevel, autopilotPlan, neighbours, scoreRun, makeRng } from './world.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const hud = {
  level: document.getElementById('hud-level'),
  keys: document.getElementById('hud-keys'),
  time: document.getElementById('hud-time'),
  steps: document.getElementById('hud-steps'),
  lies: document.getElementById('hud-lies'),
  score: document.getElementById('hud-score'),
  banner: document.getElementById('banner'),
  verdict: document.getElementById('verdict'),
};
const params = new URLSearchParams(location.search);
const SHOT = Number(params.get('shot') || 0);
const AUTOPILOT = params.has('autopilot');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  levelIndex: 0, seed: 20261213, level: null, player: 0, px: 0, py: 0,
  keysGot: new Set(), lies: new Set(), visited: new Set(), trail: [],
  steps: 0, timeLeft: 0, playing: false, won: false, lost: false,
  particles: [], shake: 0, flash: 0, message: '', messageUntil: 0,
  totalScore: 0, startedAt: 0, wardenTick: 0, sound: true, audio: null,
  autopilotRoute: null, autopilotAt: 0,
};

function cellXY(idx) {
  const { cols } = state.level.maze;
  return { x: idx % cols, y: (idx / cols) | 0 };
}

function loadLevel(index, keepScore) {
  state.levelIndex = index;
  state.level = buildLevel(index, state.seed);
  state.player = state.level.start;
  const p = cellXY(state.player);
  state.px = p.x; state.py = p.y;
  state.keysGot = new Set();
  state.lies = new Set();
  state.visited = new Set([state.player]);
  state.trail = [state.player];
  state.steps = 0;
  state.timeLeft = state.level.spec.flood;
  state.won = false; state.lost = false; state.playing = true;
  state.particles = [];
  if (!keepScore) state.totalScore = 0;
  say(`${state.level.spec.name} — find ${state.level.keys.length} true keys. ` +
      `Gilded doors lie.`, 4200);
  syncHud();
}

function say(text, ms) {
  state.message = text;
  state.messageUntil = performance.now() + ms;
  hud.banner.textContent = text;
  hud.banner.classList.add('show');
}

function syncHud() {
  const spec = state.level.spec;
  hud.level.textContent = `LEVEL ${state.levelIndex + 1} · ${spec.name.toUpperCase()}`;
  hud.keys.textContent = `KEYS ${state.keysGot.size}/${state.level.keys.length} ` +
    '◆'.repeat(state.keysGot.size) +
    '◇'.repeat(Math.max(0, state.level.keys.length - state.keysGot.size));
  const t = Math.max(0, Math.ceil(state.timeLeft));
  hud.time.textContent = `FLOOD ${String((t / 60) | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  hud.time.classList.toggle('danger', t <= 30);
  hud.steps.textContent = `STEPS ${state.steps}`;
  hud.lies.textContent = `LIES ${state.lies.size}`;
  hud.score.textContent = `SCORE ${state.totalScore + liveScore()}`;
}

function liveScore() {
  if (!state.level) return 0;
  return scoreRun({
    steps: state.steps, lies: state.lies.size, secondsLeft: state.timeLeft,
    keysGot: state.keysGot.size, levelIndex: state.levelIndex,
  });
}

function beep(freq, dur, type = 'sine', gain = 0.05) {
  if (!state.sound || SHOT) return;
  try {
    state.audio = state.audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = state.audio.currentTime;
    const osc = state.audio.createOscillator();
    const amp = state.audio.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.6), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(state.audio.destination);
    osc.start(t); osc.stop(t + dur);
  } catch { /* sound is decoration, never a gate */ }
}

function burst(x, y, colour, n) {
  if (reduced) n = Math.min(n, 4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.4 + Math.random() * 1.6;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 1, colour, size: 1.5 + Math.random() * 3,
    });
  }
}

function tryMove(dx, dy) {
  if (!state.playing || state.won || state.lost) return false;
  const { cols, walls } = state.level.maze;
  const { x, y } = cellXY(state.player);
  const bit = dy < 0 ? 1 : dx > 0 ? 2 : dy > 0 ? 4 : 8;
  if (walls[state.player] & bit) {
    state.shake = Math.max(state.shake, 3);
    beep(90, 0.08, 'square', 0.02);
    return false;
  }
  state.player = (y + dy) * cols + (x + dx);
  state.steps++;
  state.visited.add(state.player);
  state.trail.push(state.player);
  if (state.trail.length > 400) state.trail.shift();
  const p = cellXY(state.player);
  burst(p.x + 0.5, p.y + 0.5, '#ffd98a', 3);
  beep(320 + (state.steps % 5) * 30, 0.05, 'triangle', 0.015);
  onEnterCell();
  syncHud();
  return true;
}

function onEnterCell() {
  const level = state.level;
  const p = cellXY(state.player);
  if (level.keys.includes(state.player) && !state.keysGot.has(state.player)) {
    state.keysGot.add(state.player);
    burst(p.x + 0.5, p.y + 0.5, '#ffe066', 34);
    beep(880, 0.25, 'sine', 0.06); beep(1320, 0.3, 'sine', 0.04);
    say(state.keysGot.size === level.keys.length
      ? 'ALL TRUE KEYS — THE EXIT PORTAL IS OPEN!' : 'A TRUE KEY. The walls approve.', 2600);
  }
  if (level.falseDoors.includes(state.player) && !state.lies.has(state.player)) {
    state.lies.add(state.player);
    state.timeLeft = Math.max(0, state.timeLeft - 5);
    state.flash = 1; state.shake = 9;
    burst(p.x + 0.5, p.y + 0.5, '#ff4d4d', 26);
    beep(140, 0.35, 'sawtooth', 0.05);
    say('A FALSE DOOR. The wall carves your lie in red — flood −5s.', 2800);
  }
  for (const warden of level.wardens) {
    if (warden.cell === state.player) {
      state.timeLeft = Math.max(0, state.timeLeft - 10);
      state.flash = 1; state.shake = 12;
      burst(p.x + 0.5, p.y + 0.5, '#b388ff', 30);
      beep(110, 0.4, 'sawtooth', 0.06);
      say('THE WARDEN FOUND YOU — flood −10s. Keep moving.', 2600);
    }
  }
  if (state.player === level.exit) {
    if (state.keysGot.size === level.keys.length) winLevel();
    else say(`THE EXIT IS SEALED — ${level.keys.length - state.keysGot.size} true key(s) still hidden.`, 2800);
  }
}

function winLevel() {
  state.won = true; state.playing = false;
  state.totalScore += liveScore();
  const p = cellXY(state.player);
  burst(p.x + 0.5, p.y + 0.5, '#7CFC98', 80);
  burst(p.x + 0.5, p.y + 0.5, '#ffe066', 60);
  beep(660, 0.4); beep(880, 0.4); beep(1320, 0.6);
  say(state.levelIndex + 1 < LEVELS.length
    ? `ESCAPED in ${state.steps} steps with ${state.lies.size} lies remembered. Press N for the next depth.`
    : `YOU OUTRAN THE FLOOD — final score ${state.totalScore}. Press R to dive again.`, 9000);
  syncHud();
}

function loseLevel() {
  state.lost = true; state.playing = false;
  state.flash = 1;
  beep(80, 0.9, 'sawtooth', 0.07);
  say('THE FLOOD TOOK THE LANTERN. The walls keep your lies. Press R to retry.', 9000);
}

// ---------- rendering ----------
function fitCanvas() {
  const box = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(box.width * dpr);
  canvas.height = Math.round(box.height * dpr);
  canvas.style.width = box.width + 'px';
  canvas.style.height = box.height + 'px';
}

const textureRng = makeRng(987654);
const grain = Array.from({ length: 2600 }, () => ({
  x: textureRng(), y: textureRng(), r: textureRng() * 1.8 + 0.4,
  a: 0.05 + textureRng() * 0.16, warm: textureRng() > 0.5,
}));

function draw(now) {
  const W = canvas.width, H = canvas.height;
  const level = state.level, maze = level.maze;
  const pad = Math.round(Math.min(W, H) * 0.035);
  const mapW = Math.round(W * 0.205);
  const boardW = W - mapW - pad * 3;
  const boardH = H - pad * 2;
  const cell = Math.min(boardW / maze.cols, boardH / maze.rows);
  const ox = pad + (boardW - cell * maze.cols) / 2;
  const oy = pad + (boardH - cell * maze.rows) / 2;
  const shakeX = state.shake > 0 && !reduced ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 && !reduced ? (Math.random() - 0.5) * state.shake : 0;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b1026'); bg.addColorStop(0.55, '#141033'); bg.addColorStop(1, '#1d0b2e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (const g of grain) {
    ctx.fillStyle = g.warm ? `rgba(255,214,150,${g.a})` : `rgba(150,180,255,${g.a})`;
    ctx.beginPath(); ctx.arc(g.x * W, g.y * H, g.r, 0, 7); ctx.fill();
  }

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // floor tiles with per-cell hue variation + visited warmth
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const idx = y * maze.cols + x;
    const px = ox + x * cell, py = oy + y * cell;
    const hash = ((x * 73856093) ^ (y * 19349663) ^ state.levelIndex * 83492791) >>> 0;
    const tone = 18 + (hash % 14);
    ctx.fillStyle = state.visited.has(idx)
      ? `rgb(${tone + 34},${tone + 22},${tone + 58})`
      : `rgb(${tone},${tone + 4},${tone + 30})`;
    ctx.fillRect(px, py, cell + 1, cell + 1);
    ctx.fillStyle = `rgba(255,255,255,${0.02 + (hash % 5) * 0.012})`;
    ctx.fillRect(px + (hash % 7), py + (hash % 5), cell * 0.34, 2);
    if ((hash % 11) === 0) {
      ctx.strokeStyle = 'rgba(120,160,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(px + cell * 0.15, py + cell * 0.8);
      ctx.lineTo(px + cell * 0.5, py + cell * 0.45);
      ctx.lineTo(px + cell * 0.82, py + cell * 0.66);
      ctx.stroke();
    }
  }

  // breadcrumb trail
  ctx.strokeStyle = 'rgba(255,217,138,0.55)';
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  state.trail.forEach((idx, i) => {
    const c = cellXY(idx);
    const px = ox + (c.x + 0.5) * cell, py = oy + (c.y + 0.5) * cell;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  drawDoorsAndKeys(ox, oy, cell, now);
  drawExit(ox, oy, cell, now);

  // walls: thick glowing stone with brick ticks
  ctx.lineCap = 'round';
  for (let y = 0; y < maze.rows; y++) for (let x = 0; x < maze.cols; x++) {
    const w = maze.walls[y * maze.cols + x];
    const px = ox + x * cell, py = oy + y * cell;
    const segs = [];
    if (w & 1) segs.push([px, py, px + cell, py]);
    if (w & 8) segs.push([px, py, px, py + cell]);
    if (y === maze.rows - 1 && (w & 4)) segs.push([px, py + cell, px + cell, py + cell]);
    if (x === maze.cols - 1 && (w & 2)) segs.push([px + cell, py, px + cell, py + cell]);
    for (const [x1, y1, x2, y2] of segs) {
      ctx.strokeStyle = 'rgba(86,64,180,0.55)';
      ctx.lineWidth = Math.max(5, cell * 0.30);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, '#8f7bff'); grad.addColorStop(0.5, '#c9b8ff'); grad.addColorStop(1, '#6a4fe0');
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(3, cell * 0.17);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,240,200,0.5)';
      ctx.lineWidth = 1.4;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      ctx.beginPath();
      ctx.moveTo(mx - (y2 - y1) * 0.12, my - (x2 - x1) * 0.12);
      ctx.lineTo(mx + (y2 - y1) * 0.12, my + (x2 - x1) * 0.12);
      ctx.stroke();
    }
  }

  drawWardens(ox, oy, cell, now);
  drawPlayer(ox, oy, cell, now);
  drawParticles(ox, oy, cell);
  drawLantern(ox, oy, cell, W, H);
  ctx.restore();

  drawMinimap(W - mapW - pad, pad, mapW, H - pad * 2, now);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,45,45,${state.flash * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state.won || state.lost) drawEndCard(W, H);
}

function drawDoorsAndKeys(ox, oy, cell, now) {
  const level = state.level;
  for (const idx of level.falseDoors) {
    const c = cellXY(idx);
    const px = ox + c.x * cell, py = oy + c.y * cell;
    const remembered = state.lies.has(idx);
    const grad = ctx.createLinearGradient(px, py, px, py + cell);
    grad.addColorStop(0, remembered ? '#5a1020' : '#8a5a12');
    grad.addColorStop(1, remembered ? '#2a060d' : '#5c3a08');
    ctx.fillStyle = grad;
    ctx.fillRect(px + cell * 0.16, py + cell * 0.08, cell * 0.68, cell * 0.84);
    ctx.strokeStyle = remembered ? '#ff4d4d' : '#ffd166';
    ctx.lineWidth = Math.max(1.6, cell * 0.06);
    ctx.strokeRect(px + cell * 0.16, py + cell * 0.08, cell * 0.68, cell * 0.84);
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.38, cell * 0.17, 0, 7);
    ctx.stroke();
    ctx.fillStyle = remembered ? '#ff6b6b' : '#ffe9a8';
    ctx.font = `bold ${Math.max(9, cell * 0.42)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(remembered ? '✕' : '?', px + cell * 0.5, py + cell * 0.70);
  }
  for (const idx of level.keys) {
    if (state.keysGot.has(idx)) continue;
    const c = cellXY(idx);
    const bob = reduced ? 0 : Math.sin(now / 320 + idx) * cell * 0.06;
    const px = ox + (c.x + 0.5) * cell, py = oy + (c.y + 0.5) * cell + bob;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 0.85);
    glow.addColorStop(0, 'rgba(255,224,102,0.75)');
    glow.addColorStop(1, 'rgba(255,224,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, cell * 0.85, 0, 7); ctx.fill();
    // vector key: bow ring + shaft + two teeth, readable at thumbnail size
    ctx.strokeStyle = '#ffe066';
    ctx.lineWidth = Math.max(3, cell * 0.13);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(px - cell * 0.16, py - cell * 0.14, cell * 0.17, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.05, py - cell * 0.03);
    ctx.lineTo(px + cell * 0.30, py + cell * 0.30);
    ctx.moveTo(px + cell * 0.16, py + cell * 0.16);
    ctx.lineTo(px + cell * 0.30, py + cell * 0.06);
    ctx.moveTo(px + cell * 0.26, py + cell * 0.26);
    ctx.lineTo(px + cell * 0.40, py + cell * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#fff7cc';
    ctx.beginPath(); ctx.arc(px - cell * 0.16, py - cell * 0.14, cell * 0.055, 0, 7); ctx.fill();
  }
}

function drawExit(ox, oy, cell, now) {
  const c = cellXY(state.level.exit);
  const px = ox + (c.x + 0.5) * cell, py = oy + (c.y + 0.5) * cell;
  const open = state.keysGot.size === state.level.keys.length;
  const pulse = reduced ? 1 : 1 + Math.sin(now / 260) * 0.10;
  const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.5 * pulse);
  glow.addColorStop(0, open ? 'rgba(124,252,152,0.85)' : 'rgba(255,90,90,0.55)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, cell * 1.5 * pulse, 0, 7); ctx.fill();
  ctx.strokeStyle = open ? '#7cfc98' : '#ff5a5a';
  ctx.lineWidth = Math.max(2.4, cell * 0.10);
  ctx.beginPath(); ctx.arc(px, py, cell * 0.40 * pulse, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py, cell * 0.26, now / 700, now / 700 + 4.4); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(9, cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(open ? 'EXIT' : '🔒', px, py);
}

function drawWardens(ox, oy, cell, now) {
  for (const warden of state.level.wardens) {
    const c = cellXY(warden.cell);
    const px = ox + (c.x + 0.5) * cell;
    const py = oy + (c.y + 0.5) * cell + (reduced ? 0 : Math.sin(now / 240 + c.x) * cell * 0.05);
    const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 0.9);
    glow.addColorStop(0, 'rgba(179,136,255,0.65)');
    glow.addColorStop(1, 'rgba(179,136,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, cell * 0.9, 0, 7); ctx.fill();
    // vector warden eye: almond outline, violet iris, white glint
    ctx.fillStyle = '#efe6ff';
    ctx.beginPath();
    ctx.moveTo(px - cell * 0.36, py);
    ctx.quadraticCurveTo(px, py - cell * 0.38, px + cell * 0.36, py);
    ctx.quadraticCurveTo(px, py + cell * 0.38, px - cell * 0.36, py);
    ctx.fill();
    ctx.fillStyle = '#7b2ff7';
    ctx.beginPath(); ctx.arc(px, py, cell * 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#12002e';
    ctx.beginPath(); ctx.arc(px, py, cell * 0.085, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px + cell * 0.05, py - cell * 0.05, cell * 0.035, 0, 7); ctx.fill();
  }
}

function drawPlayer(ox, oy, cell, now) {
  const px = ox + (state.px + 0.5) * cell;
  const py = oy + (state.py + 0.5) * cell + (reduced ? 0 : Math.sin(now / 200) * cell * 0.04);
  const glow = ctx.createRadialGradient(px, py, 0, px, py, cell * 1.25);
  glow.addColorStop(0, 'rgba(255,214,120,0.9)');
  glow.addColorStop(1, 'rgba(255,160,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, cell * 1.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(px, py, cell * 0.30, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ff9f1c';
  ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.stroke();
  ctx.font = `${Math.max(13, cell * 0.66)}px serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🏮', px, py + 1);
}

function drawParticles(ox, oy, cell) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(ox + p.x * cell, oy + p.y * cell, p.size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLantern(ox, oy, cell, W, H) {
  const px = ox + (state.px + 0.5) * cell, py = oy + (state.py + 0.5) * cell;
  const radius = cell * (7.5 - Math.min(2.2, state.lies.size * 0.35));
  const shade = ctx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
  shade.addColorStop(0, 'rgba(4,2,16,0)');
  shade.addColorStop(1, 'rgba(4,2,16,0.42)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
}

function drawMinimap(x, y, w, h, now) {
  const level = state.level, maze = level.maze;
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,34,0.88)';
  ctx.strokeStyle = 'rgba(160,140,255,0.65)';
  ctx.lineWidth = 2;
  roundRect(x, y, w, h, 18); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = `bold ${Math.max(11, w * 0.068)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('THE WALLS', x + w / 2, y + h * 0.048);
  ctx.fillStyle = '#ff8a8a';
  ctx.fillText('REMEMBER YOUR LIES', x + w / 2, y + h * 0.088);
  const mapH = h * 0.52;
  const cell = Math.min((w * 0.88) / maze.cols, mapH / maze.rows);
  const ox = x + (w - cell * maze.cols) / 2, oy = y + h * 0.13;
  for (let cy = 0; cy < maze.rows; cy++) for (let cx = 0; cx < maze.cols; cx++) {
    const idx = cy * maze.cols + cx;
    ctx.fillStyle = state.visited.has(idx) ? '#ffd98a' : 'rgba(90,80,160,0.35)';
    ctx.fillRect(ox + cx * cell, oy + cy * cell, Math.max(1, cell - 0.6), Math.max(1, cell - 0.6));
  }
  const dot = (idx, colour, r) => {
    const c = cellXY(idx);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, r, 0, 7);
    ctx.fill();
  };
  for (const idx of state.lies) dot(idx, '#ff4d4d', Math.max(2.4, cell * 0.42));
  for (const idx of level.keys) if (!state.keysGot.has(idx)) dot(idx, '#ffe066', Math.max(2.4, cell * 0.42));
  dot(level.exit, state.keysGot.size === level.keys.length ? '#7cfc98' : '#ff5a5a', Math.max(3, cell * 0.55));
  dot(state.player, '#ffffff', Math.max(3, cell * 0.55));
  const lines = [
    ['◆ true key', '#ffe066'], ['? gilded false door', '#ffd166'],
    ['✕ a lie remembered', '#ff6b6b'], ['◉ warden — costs 10s', '#b388ff'],
    ['● you, with the lantern', '#ffffff'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([text, colour], i) => {
    ctx.fillStyle = colour;
    ctx.font = `${Math.max(11, w * 0.060)}px system-ui, sans-serif`;
    ctx.fillText(text, x + w * 0.09, y + h * (0.72 + i * 0.045));
  });
  const frac = Math.max(0, state.timeLeft / level.spec.flood);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(x + w * 0.09, y + h * 0.955, w * 0.82, h * 0.02, 6); ctx.fill();
  ctx.fillStyle = frac < 0.2 ? '#ff4d4d' : '#39c2ff';
  roundRect(x + w * 0.09, y + h * 0.955, w * 0.82 * frac, h * 0.02, 6); ctx.fill();
  ctx.restore();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawEndCard(W, H) {
  ctx.fillStyle = 'rgba(5,3,20,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = state.won ? '#7cfc98' : '#ff6b6b';
  ctx.font = `bold ${Math.round(H * 0.085)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(state.won ? 'ESCAPED!' : 'THE FLOOD WINS', W / 2, H * 0.42);
  ctx.fillStyle = '#ffffff';
  ctx.font = `${Math.round(H * 0.032)}px system-ui, sans-serif`;
  ctx.fillText(`${state.steps} steps · ${state.lies.size} lies remembered · score ${state.totalScore}`,
    W / 2, H * 0.52);
  ctx.fillText(state.won && state.levelIndex + 1 < LEVELS.length
    ? 'Press N — deeper, darker, more doors that lie.'
    : 'Press R to carry the lantern again.', W / 2, H * 0.59);
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.playing && !SHOT) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) { state.timeLeft = 0; loseLevel(); }
    state.wardenTick += dt;
    if (state.wardenTick > 0.85) {
      state.wardenTick = 0;
      for (const warden of state.level.wardens) {
        warden.at += warden.dir;
        if (warden.at >= warden.route.length - 1 || warden.at <= 0) warden.dir *= -1;
        warden.at = Math.max(0, Math.min(warden.route.length - 1, warden.at));
        warden.cell = warden.route[warden.at];
        if (warden.cell === state.player && state.playing) onEnterCell();
      }
    }
    if ((state.steps + ((now / 500) | 0)) % 2 === 0) syncHud();
  }
  const target = cellXY(state.player);
  const ease = reduced ? 1 : 1 - Math.pow(0.0001, dt);
  state.px += (target.x - state.px) * ease;
  state.py += (target.y - state.py) * ease;
  for (const p of state.particles) {
    p.x += p.vx * dt * 3; p.y += p.vy * dt * 3; p.vy += dt * 1.4; p.life -= dt * 1.1;
  }
  state.particles = state.particles.filter(p => p.life > 0);
  state.shake = Math.max(0, state.shake - dt * 26);
  state.flash = Math.max(0, state.flash - dt * 2.2);
  if (now > state.messageUntil) hud.banner.classList.remove('show');
  draw(now);
  requestAnimationFrame(frame);
}

// ---------- input ----------
const KEYMAP = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};
addEventListener('keydown', event => {
  if (KEYMAP[event.code]) {
    event.preventDefault();
    const [dx, dy] = KEYMAP[event.code];
    tryMove(dx, dy);
  } else if (event.code === 'KeyR') loadLevel(state.lost ? state.levelIndex : 0, false);
  else if (event.code === 'KeyN' && state.won && state.levelIndex + 1 < LEVELS.length) {
    loadLevel(state.levelIndex + 1, true);
  } else if (event.code === 'KeyM') {
    state.sound = !state.sound;
    say(state.sound ? 'Sound on.' : 'Sound off.', 1200);
  } else if (event.code === 'Space') {
    event.preventDefault();
    const route = autopilotPlan(state.level);
    say(route ? `The lantern whispers: the true way is ${route.length - 1} steps from the start.` : 'No way?', 2600);
  }
});
canvas.addEventListener('pointerdown', event => {
  const rect = canvas.getBoundingClientRect();
  const maze = state.level.maze;
  const pad = Math.min(rect.width, rect.height) * 0.035;
  const mapW = rect.width * 0.205;
  const boardW = rect.width - mapW - pad * 3;
  const cell = Math.min(boardW / maze.cols, (rect.height - pad * 2) / maze.rows);
  const ox = pad + (boardW - cell * maze.cols) / 2;
  const oy = pad + ((rect.height - pad * 2) - cell * maze.rows) / 2;
  const cx = Math.floor((event.clientX - rect.left - ox) / cell);
  const cy = Math.floor((event.clientY - rect.top - oy) / cell);
  const me = cellXY(state.player);
  const dx = Math.sign(cx - me.x), dy = Math.sign(cy - me.y);
  if (Math.abs(cx - me.x) >= Math.abs(cy - me.y) && dx) tryMove(dx, 0);
  else if (dy) tryMove(0, dy);
});
document.querySelectorAll('[data-move]').forEach(button => {
  button.addEventListener('click', () => {
    const [dx, dy] = button.dataset.move.split(',').map(Number);
    tryMove(dx, dy);
  });
});
addEventListener('resize', fitCanvas);

// ---------- showcase + cold-play ----------
function applyRouteSteps(route, count) {
  for (let i = 1; i < Math.min(count, route.length); i++) {
    const from = cellXY(route[i - 1]), to = cellXY(route[i]);
    tryMove(to.x - from.x, to.y - from.y);
  }
  const p = cellXY(state.player);
  state.px = p.x; state.py = p.y;
}

function setupShot() {
  if (SHOT === 1) {
    loadLevel(0, false);
    const route = autopilotPlan(state.level);
    applyRouteSteps(route, Math.floor(route.length * 0.34));
    state.timeLeft = 118;
    say('THE WALLS REMEMBER YOUR LIES — gilded doors cost the flood clock.', 60000);
  } else if (SHOT === 2) {
    loadLevel(1, true);
    state.totalScore = 1840;
    const route = autopilotPlan(state.level);
    applyRouteSteps(route, Math.floor(route.length * 0.62));
    const door = state.level.falseDoors[0];
    if (door !== undefined) state.lies.add(door);
    state.timeLeft = 96;
    say('A FALSE DOOR — the wall carves your lie in red. Flood −5s.', 60000);
  } else if (SHOT === 3) {
    loadLevel(2, true);
    state.totalScore = 3920;
    const route = autopilotPlan(state.level);
    applyRouteSteps(route, Math.floor(route.length * 0.82));
    state.timeLeft = 54;
    say('ALL TRUE KEYS — THE EXIT PORTAL IS OPEN!', 60000);
  } else if (SHOT === 4) {
    loadLevel(0, false);
    const route = autopilotPlan(state.level);
    applyRouteSteps(route, route.length);
    state.timeLeft = 71;
    if (!state.won) winLevel();
  }
  syncHud();
}

function runAutopilot() {
  const verdicts = [];
  for (let levelIndex = 0; levelIndex < LEVELS.length; levelIndex++) {
    loadLevel(levelIndex, levelIndex > 0);
    const route = autopilotPlan(state.level);
    if (!route) { verdicts.push(`level${levelIndex + 1}:NO-ROUTE`); continue; }
    applyRouteSteps(route, route.length);
    verdicts.push(`level${levelIndex + 1}:${state.won ? 'WIN' : 'FAIL'}` +
      `:steps=${state.steps}:keys=${state.keysGot.size}/${state.level.keys.length}` +
      `:lies=${state.lies.size}:route=${route.length - 1}`);
  }
  hud.verdict.textContent = 'AUTOPILOT ' + verdicts.join(' ');
  document.title = hud.verdict.textContent;
}

fitCanvas();
if (AUTOPILOT) runAutopilot();
else if (SHOT) setupShot();
else loadLevel(0, false);
requestAnimationFrame(frame);
