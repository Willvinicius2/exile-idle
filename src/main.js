import { ARENA } from './data/zones.js';
import {
  createGameState,
  stepSimulation,
  triggerFlask,
  pickupDropAtCanvasPos,
  serializeState,
  deserializeState,
} from './core/combat.js';
import { createRenderer } from './render/renderer.js';
import { createHud } from './ui/hud.js';

const STORAGE_KEY = 'exile_idle_v2';

function loadSavedState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return deserializeState(raw);
  } catch {
    return null;
  }
}

function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeState(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

let state = loadSavedState() || createGameState();

const canvas = document.getElementById('arena-canvas');
const renderer = createRenderer(canvas);
const hud = createHud({
  getState: () => state,
  icons: renderer.icons,
  onSave: () => saveState(state),
  onReset: () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    state = createGameState();
  },
});

hud.sync(true);

// Click-to-loot on ground drops inside the arena canvas
canvas.addEventListener('click', (ev) => {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const cx = ((ev.clientX - rect.left) / rect.width) * ARENA.width;
  const cy = ((ev.clientY - rect.top) / rect.height) * ARENA.height;
  if (pickupDropAtCanvasPos(state, cx, cy)) {
    hud.sync(true);
  }
});

// Keyboard shortcuts: 1 = Frasco de Vida, 2 = Velocidade 1x/2x, Space = Pausar
window.addEventListener('keydown', (ev) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (ev.key === '1') {
    triggerFlask(state);
    hud.sync();
  } else if (ev.key === '2') {
    state.speed = state.speed === 1 ? 2 : 1;
    hud.sync();
  } else if (ev.code === 'Space') {
    ev.preventDefault();
    state.paused = !state.paused;
    hud.sync();
  }
});

window.addEventListener('beforeunload', () => saveState(state));

const FIXED_DT = 1 / 60;
let lastTs = performance.now();
let accumulator = 0;
let hudTimer = 0;
let saveTimer = 0;

function frame(now) {
  const rawDt = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;

  const mult = state.paused ? 0 : state.speed;
  accumulator += rawDt * mult;

  let steps = 0;
  while (accumulator >= FIXED_DT && steps < 8) {
    stepSimulation(state, FIXED_DT);
    accumulator -= FIXED_DT;
    steps += 1;
  }
  if (steps >= 8) accumulator = 0;

  renderer.render(state);

  hudTimer += rawDt;
  if (hudTimer >= 0.08) {
    hudTimer = 0;
    hud.sync();
  }

  saveTimer += rawDt;
  if (saveTimer >= 5) {
    saveTimer = 0;
    saveState(state);
  }

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);