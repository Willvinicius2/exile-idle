import { createExploration } from './ui/exploration.js';
import { ARENA } from './data/zones.js';
import {
  createGameState,
  commandAt,
  stepSimulation,
  triggerFlask,
  pickupDropAtCanvasPos,
  serializeState,
  deserializeState,
} from './core/combat.js';
import { createRenderer } from './render/renderer.js';
import { createHud } from './ui/hud.js';

const entry3d = document.getElementById('open3d');
if (entry3d?.hidden && location.protocol !== 'file:') {
  fetch('./world3d/pkg/exile3d.js',{method:'HEAD'}).then(response=>{
    if(response.ok)entry3d.hidden=false;
  }).catch(()=>{});
}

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
const exploration = createExploration(canvas,()=>state,()=>saveState(state));
if(new URLSearchParams(location.search).has("arena"))document.getElementById("mode").click();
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
  if (exploration.active) { exploration.click(cx,cy); return; }
  if (!pickupDropAtCanvasPos(state, cx, cy)) commandAt(state,cx,cy);
  hud.sync(true);
});

// Keyboard shortcuts: 1 = Frasco de Vida, 2 = Velocidade 1x/2x, Space = Pausar
window.addEventListener('keydown', (ev) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (ev.repeat && !(exploration.active && /^(Key[WASD]|Arrow)/.test(ev.code))) return;
  if (exploration.key(ev)) return;
  const skill = {KeyQ:"cleave", KeyW:"spark", KeyE:"rolling_slam"}[ev.code];
  if (skill && !exploration.active && !state.paused) document.getElementById("btn-skill-"+skill)?.click();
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
  while (accumulator >= FIXED_DT && steps < 12) {
    if (exploration.active) exploration.step(FIXED_DT);
    else stepSimulation(state, FIXED_DT);
    accumulator -= FIXED_DT;
    steps += 1;
  }
  if (steps >= 12) accumulator = 0;

  if (exploration.active) exploration.draw();
  else renderer.render(state);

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