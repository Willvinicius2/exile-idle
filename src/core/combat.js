import { newJourney } from './travel.js';
import { ARENA, ZONES, WAYSTONE_CORRUPTED } from '../data/zones.js';
import { ENEMIES, ELITE_MODS } from '../data/enemies.js';
import { SKILLS, SUPPORT_GEMS, LIFE_FLASK } from '../data/skills.js';
import { ORBS, generateItem, getStarterWeapon, applyOrbToItem } from '../data/items.js';
import { PASSIVE_MAP, canAllocatePassive } from '../data/passives.js';
import {
  xpForNextLevel,
  getHeroStats,
  getEffectiveSkill,
  calcArmorMitigation,
  calcEvadeChance,
  calcSkillDamage,
} from './stats.js';

const SKILL_MAP = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
const SUPPORT_MAP = Object.fromEntries(SUPPORT_GEMS.map((g) => [g.id, g]));

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function pushLog(state, text, tone = 'info') {
  const sec = Math.floor(state.elapsed);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  state.combatLog.unshift({ time: `${mm}:${ss}`, text, tone });
  if (state.combatLog.length > 40) {
    state.combatLog.length = 40;
  }
}

function addFloatingText(state, x, y, text, color, scale = 1) {
  state.floatingTexts.push({
    x,
    y,
    vy: -18 - (scale > 1 ? 5 : 0),
    text,
    color,
    scale,
    life: 0.78,
    maxLife: 0.78,
  });
  if (state.floatingTexts.length > 60) {
    state.floatingTexts.shift();
  }
}

function addParticles(state, x, y, color, count, speed = 42, rng = Math.random) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const sp = speed * (0.4 + rng() * 0.8);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      color,
      size: rng() > 0.6 ? 2 : 1,
      life: 0.25 + rng() * 0.32,
      maxLife: 0.57,
    });
  }
  if (state.particles.length > 160) {
    state.particles.splice(0, state.particles.length - 160);
  }
}

function addDecal(state, kind, x, y, radius = 8) {
  state.decals.push({
    kind,
    x,
    y,
    radius,
    life: 12,
    maxLife: 12,
  });
  if (state.decals.length > 24) {
    state.decals.shift();
  }
}

function spawnEnemy(state, templateId, x, y, waveScale = 1, dmgScale = 1, rarity = 'normal', rng = Math.random) {
  const tpl = ENEMIES[templateId];
  const waystone = state.corruptedWaystone ? WAYSTONE_CORRUPTED : null;

  let hpMult = waveScale * (waystone ? waystone.hpMult : 1);
  let dMult = dmgScale * (waystone ? waystone.dmgMult : 1);
  let speedMult = 1;
  let atkSpeedMult = 1;
  let armorBonus = 0;
  let xpMult = 1;
  let goldMult = 1;
  const mods = [];

  if (!tpl.isBoss && (rarity === 'magic' || rarity === 'rare')) {
    const modCount = rarity === 'rare' ? 2 : 1;
    hpMult *= rarity === 'rare' ? 1.95 : 1.42;
    dMult *= rarity === 'rare' ? 1.25 : 1.12;
    xpMult = rarity === 'rare' ? 3.2 : 2.0;
    goldMult = rarity === 'rare' ? 3.2 : 2.0;
    const pool = [...ELITE_MODS];
    for (let i = 0; i < modCount && pool.length > 0; i++) {
      const idx = Math.floor(rng() * pool.length);
      const m = pool.splice(idx, 1)[0];
      mods.push(m.name);
      if (m.hpMult) hpMult *= m.hpMult;
      if (m.dmgMult) dMult *= m.dmgMult;
      if (m.speedMult) speedMult *= m.speedMult;
      if (m.atkSpeedMult) atkSpeedMult *= m.atkSpeedMult;
      if (m.armorFlat) armorBonus += m.armorFlat;
    }
  }

  const maxHp = Math.round(tpl.hp * hpMult);
  const dmg = Math.max(1, Math.round(tpl.dmg * dMult));
  const prefix = mods.length > 0 ? `${mods.join(' ')} ` : '';

  return {
    id: state.nextEntityId++,
    templateId: tpl.id,
    name: `${prefix}${tpl.name}`,
    isBoss: tpl.isBoss,
    rarity: tpl.isBoss ? 'boss' : rarity,
    mods,
    x,
    y,
    facing: x >= state.hero.x ? -1 : 1,
    hp: maxHp,
    maxHp,
    dmg,
    atkSpeed: +(tpl.atkSpeed * atkSpeedMult).toFixed(2),
    speed: Math.round(tpl.speed * speedMult),
    range: tpl.range,
    projSpeed: tpl.projSpeed || 0,
    elem: Boolean(tpl.elem),
    xp: Math.round(tpl.xp * xpMult),
    gold: Math.round(tpl.gold * goldMult),
    armor: tpl.armor + armorBonus,
    accuracy: tpl.accuracy,
    sprite: tpl.sprite,
    radius: tpl.isBoss ? 12 : 7,
    special: tpl.special ? { ...tpl.special } : null,
    specialCd: tpl.special ? tpl.special.cooldown * 0.65 : 0,
    attackTimer: 0.4,
    spawnTimer: 0.35,
    hitFlash: 0,
    stunTimer: 0,
    igniteTimer: 0,
    igniteTickTimer: 0,
    igniteDps: 0,
    animPhase: rng() * 4,
  };
}

function pickPerimeterPos(hero, rng = Math.random) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) {
      x = ARENA.minX + 10 + rng() * (ARENA.maxX - ARENA.minX - 20);
      y = ARENA.minY + 6 + rng() * 18;
    } else if (edge === 1) {
      x = ARENA.minX + 10 + rng() * (ARENA.maxX - ARENA.minX - 20);
      y = ARENA.maxY - 6 - rng() * 18;
    } else if (edge === 2) {
      x = ARENA.minX + 6 + rng() * 20;
      y = ARENA.minY + 10 + rng() * (ARENA.maxY - ARENA.minY - 20);
    } else {
      x = ARENA.maxX - 6 - rng() * 20;
      y = ARENA.minY + 10 + rng() * (ARENA.maxY - ARENA.minY - 20);
    }
    if (dist(x, y, hero.x, hero.y) >= 68) {
      return { x, y };
    }
  }
  return {
    x: hero.x < ARENA.width / 2 ? ARENA.maxX - 22 : ARENA.minX + 22,
    y: ARENA.height / 2 + 10,
  };
}

export function spawnWave(state, rng = Math.random) {
  const zone = ZONES[state.zoneIndex];
  state.enemies = [];
  state.projectiles = [];
  state.telegraphs = [];

  if (state.isBossWave) {
    const bossPos = {
      x: state.hero.x < ARENA.width / 2 ? ARENA.maxX - 46 : ARENA.minX + 46,
      y: Math.round((ARENA.minY + ARENA.maxY) / 2),
    };
    const boss = spawnEnemy(state, zone.bossId, bossPos.x, bossPos.y, 1, 1, 'boss', rng);
    state.enemies.push(boss);

    const waveScale = 1 + (zone.tier - 1) * 0.45 + zone.wavesBeforeBoss * 0.1;
    const dmgScale = 1 + (zone.tier - 1) * 0.35 + zone.wavesBeforeBoss * 0.08;
    for (let i = 0; i < 2; i++) {
      const tplId = zone.enemyPool[Math.floor(rng() * zone.enemyPool.length)];
      const offsetY = i === 0 ? -32 : 32;
      state.enemies.push(
        spawnEnemy(
          state,
          tplId,
          clamp(bossPos.x + (rng() * 18 - 9), ARENA.minX + 12, ARENA.maxX - 12),
          clamp(bossPos.y + offsetY, ARENA.minY + 10, ARENA.maxY - 10),
          waveScale,
          dmgScale,
          i === 0 ? 'magic' : 'normal',
          rng
        )
      );
    }

    state.banner = {
      title: `CHEFE: ${boss.name}`,
      subtitle: zone.name,
      life: 2.5,
      maxLife: 2.5,
      tone: 'boss',
    };
    pushLog(state, `Chefe invocado: ${boss.name}!`, 'boss');
    return;
  }

  const count = 3 + Math.min(4, Math.floor((state.wave + zone.tier) / 2));
  const waveScale = 1 + (zone.tier - 1) * 0.45 + (state.wave - 1) * 0.14;
  const dmgScale = 1 + (zone.tier - 1) * 0.35 + (state.wave - 1) * 0.09;

  for (let i = 0; i < count; i++) {
    const tplId = zone.enemyPool[Math.floor(rng() * zone.enemyPool.length)];
    const pos = pickPerimeterPos(state.hero, rng);
    const roll = rng();
    const rarity =
      state.wave >= 2 && roll < 0.09
        ? 'rare'
        : roll < 0.3
          ? 'magic'
          : 'normal';
    state.enemies.push(spawnEnemy(state, tplId, pos.x, pos.y, waveScale, dmgScale, rarity, rng));
  }
}

export function createGameState(rng = Math.random) {
  const starterWeapon = getStarterWeapon();
  const hero = {
    x: ARENA.width / 2,
    y: Math.round((ARENA.minY + ARENA.maxY) / 2),
    z: 0,
    vz: 0,
    facing: 1,
    level: 1,
    xp: 0,
    gold: 0,
    kills: 0,
    attrs: { str: 10, dex: 10, int: 10 },
    unspentPoints: 1,
    hp: 0,
    mana: 0,
    hitFlash: 0,
    moving: false,
    animPhase: 0,
    attackSwingTimer: 0,
    attackSwingAngle: 0,
  };

  const equipment = {
    weapon: starterWeapon,
    armor: null,
    ring: null,
    amulet: null,
  };
  const allocatedPassives = ['origin'];

  const state = {
    journey:newJourney(),
    version: 2,
    hero,
    equipment,
    inventory: [],
    orbs: { transmutation: 2, regal: 1, chaos: 1 },
    ownedSupports: ['added_fire', 'multi_proj'],
    skillSockets: {
      cleave: ['added_fire', null],
      spark: ['multi_proj', null],
      rolling_slam: [null, null],
    },
    allocatedPassives,
    selectedItemId: starterWeapon.id,
    corruptedWaystone: false,
    autoDismantle: 'normal',
    zoneIndex: 0,
    unlockedZones: [0],
    wave: 1,
    isBossWave: false,
    autoAdvance: true,
    autoFlask: true,
    speed: 1,
    paused: false,
    skillStates: {
      cleave: { enabled: true, cd: 0 },
      spark: { enabled: true, cd: 0 },
      rolling_slam: { enabled: true, cd: 0 },
    },
    flask: {
      charges: LIFE_FLASK.maxCharges,
      hotRemaining: 0,
      healPerSec: 0,
    },
    attackTimer: 0,
    dodgeCooldown: 0,
    dodgeTimer: 0,
    dodgeDirX: 0,
    dodgeDirY: 0,
    dodgeGhosts: [],
    waveClearTimer: 0,
    zoneTransitionTimer: 0,
    respawnTimer: 0,
    nextEntityId: 1,
    enemies: [],
    projectiles: [],
    telegraphs: [],
    vfx: [],
    particles: [],
    floatingTexts: [],
    lootMotes: [],
    groundDrops: [],
    decals: [],
    ambientParticles: [],
    dpsEvents: [],
    combatLog: [],
    banner: null,
    shake: 0,
    elapsed: 0,
  };

  const stats = getHeroStats(state);
  hero.hp = stats.maxLife;
  hero.mana = stats.maxMana;

  spawnWave(state, rng);
  state.banner = {
    title: ZONES[0].name,
    subtitle: 'Onda 1 · 1 Ponto Passivo Disponível',
    life: 2.4,
    maxLife: 2.4,
    tone: 'zone',
  };
  pushLog(state, 'Você despertou em Ato I · Clareira Sombria (+1 Ponto Passivo).', 'zone');
  return state;
}

export function getCurrentDps(state) {
  const cutoff = state.elapsed - 5;
  let total = 0;
  for (let i = 0; i < state.dpsEvents.length; i++) {
    if (state.dpsEvents[i].t >= cutoff) {
      total += state.dpsEvents[i].dmg;
    }
  }
  const windowSec = Math.max(1, Math.min(5, state.elapsed || 1));
  return Math.round(total / windowSec);
}

export function allocateAttribute(state, attr) {
  if (!['str', 'dex', 'int'].includes(attr)) return false;
  if (state.hero.unspentPoints <= 0) return false;
  const oldStats = getHeroStats(state);
  state.hero.attrs[attr] += 1;
  state.hero.unspentPoints -= 1;
  const newStats = getHeroStats(state);
  if (newStats.maxLife > oldStats.maxLife) {
    state.hero.hp += newStats.maxLife - oldStats.maxLife;
  }
  if (newStats.maxMana > oldStats.maxMana) {
    state.hero.mana += newStats.maxMana - oldStats.maxMana;
  }
  const labels = { str: 'FOR', dex: 'DES', int: 'INT' };
  pushLog(state, `Atributo +1 ${labels[attr]} (${state.hero.attrs[attr]}).`, 'info');
  return true;
}

export function allocatePassiveNode(state, nodeId) {
  if (state.hero.unspentPoints <= 0) return false;
  if (!canAllocatePassive(state.allocatedPassives, nodeId)) return false;
  const oldStats = getHeroStats(state);
  state.allocatedPassives.push(nodeId);
  state.hero.unspentPoints -= 1;
  const newStats = getHeroStats(state);
  state.hero.hp = Math.min(
    newStats.maxLife,
    state.hero.hp + Math.max(0, newStats.maxLife - oldStats.maxLife)
  );
  state.hero.mana = Math.min(
    newStats.maxMana,
    state.hero.mana + Math.max(0, newStats.maxMana - oldStats.maxMana)
  );
  const node = PASSIVE_MAP[nodeId];
  pushLog(state, `Passiva alocada: ${node.name}!`, node.kind === 'keystone' ? 'boss' : 'level');
  return true;
}

export function socketSupportGem(state, skillId, slotIndex, supportId) {
  const sockets = state.skillSockets[skillId];
  if (!sockets || slotIndex < 0 || slotIndex >= sockets.length) return false;
  if (supportId === null) {
    sockets[slotIndex] = null;
    return true;
  }
  if (!state.ownedSupports.includes(supportId) || !SUPPORT_MAP[supportId]) return false;
  // Prevent duplicate identical support on the same active skill
  for (let i = 0; i < sockets.length; i++) {
    if (i !== slotIndex && sockets[i] === supportId) return false;
  }
  sockets[slotIndex] = supportId;
  pushLog(
    state,
    `${SUPPORT_MAP[supportId].name} encaixada em ${SKILL_MAP[skillId].name}.`,
    'info'
  );
  return true;
}

export function findItemById(state, itemId) {
  if (!itemId) return null;
  for (const eq of Object.values(state.equipment)) {
    if (eq && eq.id === itemId) return { item: eq, location: 'equipped' };
  }
  const idx = state.inventory.findIndex((i) => i.id === itemId);
  if (idx >= 0) return { item: state.inventory[idx], location: 'inventory', index: idx };
  return null;
}

export function equipItem(state, itemId) {
  const found = findItemById(state, itemId);
  if (!found || found.location !== 'inventory') return false;
  const oldStats = getHeroStats(state);
  const item = found.item;
  const prev = state.equipment[item.slot];
  state.equipment[item.slot] = item;
  state.inventory.splice(found.index, 1);
  if (prev) {
    state.inventory.unshift(prev);
  }
  state.selectedItemId = item.id;
  const newStats = getHeroStats(state);
  state.hero.hp = Math.min(
    newStats.maxLife,
    state.hero.hp + Math.max(0, newStats.maxLife - oldStats.maxLife)
  );
  state.hero.mana = Math.min(
    newStats.maxMana,
    state.hero.mana + Math.max(0, newStats.maxMana - oldStats.maxMana)
  );
  pushLog(state, `Equipado: ${item.name}.`, 'info');
  return true;
}

export function dismantleItem(state, itemId, rng = Math.random) {
  const found = findItemById(state, itemId);
  if (!found || found.location !== 'inventory') return false;
  const item = found.item;
  state.inventory.splice(found.index, 1);
  const goldValue = item.rarity === 'rare' ? 22 : item.rarity === 'magic' ? 11 : 5;
  state.hero.gold += goldValue;
  let orbBonus = '';
  if (item.rarity === 'rare' || (item.rarity === 'magic' && rng() < 0.35)) {
    state.orbs.transmutation += 1;
    orbBonus = ' +1 Orb Transmut.';
  }
  if (state.selectedItemId === itemId) {
    state.selectedItemId = state.equipment.weapon?.id || null;
  }
  pushLog(state, `${item.name} desmontado (+${goldValue} Ouro${orbBonus}).`, 'info');
  return true;
}

export function craftItemWithOrb(state, itemId, orbId, rng = Math.random) {
  if (!ORBS[orbId] || (state.orbs[orbId] || 0) <= 0) {
    return { ok: false, message: 'Sem Orbs disponíveis.' };
  }
  const found = findItemById(state, itemId);
  if (!found) return { ok: false, message: 'Selecione um item.' };

  const oldStats = getHeroStats(state);
  const res = applyOrbToItem(found.item, orbId, rng);
  if (!res.ok) return res;

  state.orbs[orbId] -= 1;
  if (found.location === 'equipped') {
    const newStats = getHeroStats(state);
    state.hero.hp = Math.min(
      newStats.maxLife,
      state.hero.hp + Math.max(0, newStats.maxLife - oldStats.maxLife)
    );
    state.hero.mana = Math.min(
      newStats.maxMana,
      state.hero.mana + Math.max(0, newStats.maxMana - oldStats.maxMana)
    );
  }
  pushLog(state, res.message, 'level');
  return res;
}

export function toggleWaystone(state, rng = Math.random) {
  state.corruptedWaystone = !state.corruptedWaystone;
  if (!state.isBossWave && state.wave === 1 && state.enemies.every((e) => e.hp === e.maxHp)) {
    spawnWave(state, rng);
  }
  pushLog(
    state,
    state.corruptedWaystone
      ? 'Pedra de Caminho Corrompida ativada (+35% XP, +60% Raridade).'
      : 'Pedra de Caminho restaurada para Normal.',
    'zone'
  );
  return state.corruptedWaystone;
}

export function triggerFlask(state) {
  if (state.respawnTimer > 0) return false;
  const stats = getHeroStats(state);
  if (state.flask.charges < LIFE_FLASK.costPerUse) return false;
  if (state.hero.hp >= stats.maxLife && state.flask.hotRemaining > 0) return false;

  state.flask.charges -= LIFE_FLASK.costPerUse;
  const totalHeal = Math.round(stats.maxLife * LIFE_FLASK.healPct);
  state.flask.hotRemaining = LIFE_FLASK.duration;
  state.flask.healPerSec = totalHeal / LIFE_FLASK.duration;

  state.vfx.push({
    type: 'flask',
    x: state.hero.x,
    y: state.hero.y,
    life: 0.45,
    maxLife: 0.45,
  });
  addFloatingText(state, state.hero.x, state.hero.y - 14, `+${totalHeal}`, '#4ade80', 1.05);
  return true;
}

export function toggleSkill(state, skillId) {
  const s = state.skillStates[skillId];
  if (!s || skillId === 'cleave') return false;
  s.enabled = !s.enabled;
  return true;
}

export function selectZone(state, zoneIndex, rng = Math.random) {
  if (zoneIndex < 0 || zoneIndex >= ZONES.length) return false;
  if (!state.unlockedZones.includes(zoneIndex)) return false;
  if (state.zoneIndex === zoneIndex && state.enemies.length > 0) return false;

  state.pendingSlam=null;
  state.hero.z=state.hero.vz=state.hero.attackSwingTimer=0;
  state.zoneIndex = zoneIndex;
  state.wave = 1;
  state.isBossWave = false;
  state.waveClearTimer = 0;
  state.zoneTransitionTimer = 0;
  state.respawnTimer = 0;
  state.decals = [];
  state.groundDrops = [];
  state.ambientParticles = [];

  const stats = getHeroStats(state);
  state.hero.hp = stats.maxLife;
  state.hero.mana = stats.maxMana;

  spawnWave(state, rng);
  const zone = ZONES[zoneIndex];
  state.banner = {
    title: zone.name,
    subtitle: `Nível Rec. ${zone.recLevel} · Onda 1`,
    life: 2.3,
    maxLife: 2.3,
    tone: 'zone',
  };
  pushLog(state, `Viajou para ${zone.name}.`, 'zone');
  return true;
}

export function summonBossNow(state, rng = Math.random) {
  if (state.respawnTimer > 0) return false;
  if (state.isBossWave && state.enemies.some((e) => e.isBoss)) return false;
  const zone = ZONES[state.zoneIndex];
  state.wave = zone.wavesBeforeBoss + 1;
  state.isBossWave = true;
  state.waveClearTimer = 0;
  state.zoneTransitionTimer = 0;
  spawnWave(state, rng);
  return true;
}

function collectDrop(state, drop, rng = Math.random) {
  if (drop.kind === 'orb') {
    const orbId = drop.payload.orbId;
    state.orbs[orbId] = (state.orbs[orbId] || 0) + 1;
    pushLog(state, `Coletado: ${ORBS[orbId].name}.`, 'level');
  } else if (drop.kind === 'support') {
    const gid = drop.payload.supportId;
    if (!state.ownedSupports.includes(gid)) {
      state.ownedSupports.push(gid);
      pushLog(state, `Nova Gema de Suporte obtida: ${SUPPORT_MAP[gid].name}!`, 'boss');
    } else {
      state.orbs.chaos += 1;
      pushLog(state, `Gema repetida convertida em +1 Orb do Caos.`, 'level');
    }
  } else if (drop.kind === 'item') {
    const item = drop.payload.item;
    const auto =
      state.autoDismantle === 'magic'
        ? item.rarity === 'normal' || item.rarity === 'magic'
        : state.autoDismantle === 'normal'
          ? item.rarity === 'normal'
          : false;

    if (auto || state.inventory.length >= 12) {
      const goldGain = item.rarity === 'rare' ? 20 : item.rarity === 'magic' ? 10 : 5;
      state.hero.gold += goldGain;
      if (item.rarity !== 'normal' && rng() < 0.35) {
        state.orbs.transmutation += 1;
      }
    } else {
      state.inventory.unshift(item);
      pushLog(
        state,
        `Item obtido: ${item.name}.`,
        item.rarity === 'rare' ? 'level' : 'info'
      );
    }
  }

  state.lootMotes.push({
    x: drop.x,
    y: drop.y,
    color: drop.color,
    life: 0.35,
    maxLife: 0.35,
  });
}

export function pickupGroundDrop(state, dropId, rng = Math.random) {
  const idx = state.groundDrops.findIndex((d) => d.id === dropId);
  if (idx < 0) return false;
  const drop = state.groundDrops.splice(idx, 1)[0];
  collectDrop(state, drop, rng);
  return true;
}

export function pickupDropAtCanvasPos(state, cx, cy, rng = Math.random) {
  for (let i = state.groundDrops.length - 1; i >= 0; i--) {
    const d = state.groundDrops[i];
    if (Math.abs(cx - d.x) <= 34 && Math.abs(cy - (d.y - 6)) <= 14) {
      state.groundDrops.splice(i, 1);
      collectDrop(state, d, rng);
      return true;
    }
  }
  return false;
}

function findNearestEnemy(state) {
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp <= 0) continue;
    const d = dist(state.hero.x, state.hero.y, e.x, e.y);
    if (state.focusId === e.id) return { enemy: e, distance: d };
    if (d < bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return { enemy: best, distance: bestDist };
}

function applyRawDamageToEnemy(state, enemy, amount, color, isCrit, rng = Math.random) {
  if (enemy.hp <= 0) return;
  enemy.hp -= amount;
  enemy.hitFlash = 0.12;
  state.dpsEvents.push({ t: state.elapsed, dmg: amount });

  addFloatingText(
    state,
    enemy.x + (rng() * 10 - 5),
    enemy.y - 12,
    isCrit ? `${amount}!` : `${amount}`,
    color,
    isCrit ? 1.25 : 1
  );
  if (enemy.hp <= 0) {
    handleEnemyDeath(state, enemy, rng);
  }
}

function damageEnemy(state, enemy, dmgInfo, stats, rng = Math.random) {
  if (enemy.hp <= 0) return;
  let mainDmg = dmgInfo.amount;
  if (dmgInfo.dmgType === 'phys') {
    const mit = calcArmorMitigation(enemy.armor, mainDmg) * 0.55;
    mainDmg = Math.max(1, Math.round(mainDmg * (1 - mit)));
  }

  const totalDmg = mainDmg + (dmgInfo.fireAmount || 0);
  const color = dmgInfo.isCrit
    ? '#facc15'
    : dmgInfo.fireAmount > 0 && dmgInfo.dmgType === 'phys'
      ? '#fb923c'
      : dmgInfo.dmgType === 'elem'
        ? '#7dd3fc'
        : '#f8fafc';

  addParticles(
    state,
    enemy.x,
    enemy.y - 4,
    dmgInfo.fireAmount > 0 ? '#f97316' : dmgInfo.dmgType === 'elem' ? '#38bdf8' : '#e2e8f0',
    dmgInfo.isCrit ? 6 : 3,
    45,
    rng
  );

  // Life Leech
  if (dmgInfo.leechPct > 0 && state.hero.hp > 0) {
    const heal = Math.max(1, Math.round(totalDmg * dmgInfo.leechPct));
    state.hero.hp = Math.min(stats.maxLife, state.hero.hp + heal);
    state.lootMotes.push({
      x: enemy.x,
      y: enemy.y - 4,
      color: '#ef4444',
      life: 0.35,
      maxLife: 0.35,
    });
  }

  // Ignite chance
  if (dmgInfo.igniteChance > 0 && rng() < dmgInfo.igniteChance) {
    enemy.igniteTimer = 3.0;
    enemy.igniteDps = Math.max(2, Math.round(totalDmg * 0.28));
  }

  applyRawDamageToEnemy(state, enemy, totalDmg, color, dmgInfo.isCrit, rng);
}

function spawnLootDrops(state, enemy, stats, rng = Math.random) {
  const zone = ZONES[state.zoneIndex];
  const waystone = state.corruptedWaystone ? WAYSTONE_CORRUPTED : null;
  const rarityBonus = stats.itemRarity / 100 + (waystone ? waystone.rarityBonus : 0);

  const dropChance = enemy.isBoss
    ? 1.0
    : enemy.rarity === 'rare'
      ? 0.9
      : enemy.rarity === 'magic'
        ? 0.42
        : 0.14;

  const pushDrop = (kind, label, color, beamColor, payload) => {
    const angle = rng() * Math.PI * 2;
    state.groundDrops.push({
      id: state.nextEntityId++,
      kind,
      x: clamp(enemy.x + (rng() * 14 - 7), ARENA.minX + 14, ARENA.maxX - 14),
      y: clamp(enemy.y + (rng() * 10 - 5), ARENA.minY + 12, ARENA.maxY - 12),
      z: 6,
      vz: 48,
      vx: Math.cos(angle) * 14,
      vy: Math.sin(angle) * 10,
      label,
      color,
      beamColor,
      payload,
      age: 0,
      maxAge: 1.65,
    });
    if (state.groundDrops.length > 14) {
      const oldest = state.groundDrops.shift();
      collectDrop(state, oldest, rng);
    }
  };

  if (rng() < dropChance) {
    let forcedRarity = null;
    if (enemy.isBoss || enemy.rarity === 'rare') {
      forcedRarity = rng() < 0.65 + rarityBonus * 0.25 ? 'rare' : 'magic';
    } else if (enemy.rarity === 'magic' && rng() < 0.22 + rarityBonus * 0.2) {
      forcedRarity = 'rare';
    }
    const item = generateItem(zone.tier, forcedRarity, rng);
    const col =
      item.rarity === 'rare' ? '#facc15' : item.rarity === 'magic' ? '#60a5fa' : '#d6d3d1';
    const beam =
      item.rarity === 'rare'
        ? 'rgba(250, 204, 21, 0.45)'
        : item.rarity === 'magic'
          ? 'rgba(96, 165, 250, 0.35)'
          : null;
    pushDrop('item', item.name, col, beam, { item });
  }

  // Crafting Orb drop
  const orbChance = enemy.isBoss ? 1.0 : enemy.rarity === 'rare' ? 0.55 : enemy.rarity === 'magic' ? 0.2 : 0.06;
  if (rng() < orbChance) {
    const r = rng();
    const orbId =
      (enemy.isBoss && r < 0.45) || r < 0.18
        ? 'chaos'
        : r < 0.52
          ? 'regal'
          : 'transmutation';
    pushDrop('orb', ORBS[orbId].shortName, ORBS[orbId].color, 'rgba(249, 115, 22, 0.42)', { orbId });
  }

  // Support Gem drop (Bosses or Rares)
  const unowned = SUPPORT_GEMS.filter((g) => !state.ownedSupports.includes(g.id));
  if (unowned.length > 0 && (enemy.isBoss || (enemy.rarity === 'rare' && rng() < 0.4))) {
    const gem = unowned[Math.floor(rng() * unowned.length)];
    pushDrop('support', `Gema: ${gem.shortName}`, '#4ade80', 'rgba(74, 222, 128, 0.48)', {
      supportId: gem.id,
    });
  }
}

function handleEnemyDeath(state, enemy, rng = Math.random) {
  const zone = ZONES[state.zoneIndex];
  const stats = getHeroStats(state);
  const waystone = state.corruptedWaystone ? WAYSTONE_CORRUPTED : null;
  const xpGain = Math.max(1, Math.round(enemy.xp * zone.xpMult * (waystone ? waystone.xpMult : 1)));
  const goldGain = Math.max(1, Math.round(enemy.gold * zone.goldMult));

  state.hero.kills += 1;
  state.hero.xp += xpGain;
  state.hero.gold += goldGain;

  const flaskGain = enemy.isBoss ? LIFE_FLASK.chargesPerBoss : LIFE_FLASK.chargesPerKill;
  state.flask.charges = Math.min(LIFE_FLASK.maxCharges, state.flask.charges + flaskGain);

  addDecal(
    state,
    enemy.templateId === 'walker' || enemy.isBoss ? 'rot' : 'blood',
    enemy.x,
    enemy.y,
    enemy.isBoss ? 14 : 7
  );
  addParticles(
    state,
    enemy.x,
    enemy.y,
    enemy.isBoss ? '#f59e0b' : '#b91c1c',
    enemy.isBoss ? 22 : 9,
    enemy.isBoss ? 75 : 48,
    rng
  );
  state.lootMotes.push(
    { x: enemy.x - 4, y: enemy.y, color: '#facc15', life: 0.45, maxLife: 0.45 },
    { x: enemy.x + 4, y: enemy.y, color: '#38bdf8', life: 0.45, maxLife: 0.45 }
  );

  spawnLootDrops(state, enemy, stats, rng);

  if (enemy.isBoss) {
    state.shake = 5;
    pushLog(state, `${enemy.name} derrotado! (+${xpGain} XP, +${goldGain} Ouro)`, 'boss');
    const nextZone = state.zoneIndex + 1;
    if (nextZone < ZONES.length && !state.unlockedZones.includes(nextZone)) {
      state.unlockedZones.push(nextZone);
      pushLog(state, `Nova zona desbloqueada: ${ZONES[nextZone].name}!`, 'level');
    }
  }

  let leveledUp = false;
  while (state.hero.xp >= xpForNextLevel(state.hero.level)) {
    state.hero.xp -= xpForNextLevel(state.hero.level);
    state.hero.level += 1;
    state.hero.unspentPoints += 1;
    leveledUp = true;
  }

  if (leveledUp) {
    const newStats = getHeroStats(state);
    state.hero.hp = newStats.maxLife;
    state.hero.mana = newStats.maxMana;
    state.vfx.push({
      type: 'levelup',
      x: state.hero.x,
      y: state.hero.y,
      life: 0.95,
      maxLife: 0.95,
    });
    addFloatingText(state, state.hero.x, state.hero.y - 20, 'NÍVEL UP!', '#fbbf24', 1.3);
    pushLog(state, `Nível ${state.hero.level} alcançado! (+1 Ponto Passivo)`, 'level');
  }
}

function executeSkill(state, skill, target, stats, rng = Math.random) {
  const effective = getEffectiveSkill(skill, state.skillSockets[skill.id], stats);
  const angle = Math.atan2(target.y - state.hero.y, target.x - state.hero.x);
  state.hero.facing = target.x >= state.hero.x ? 1 : -1;

  state.hero.action=skill.id;
  state.hero.duration=skill.id==='rolling_slam' ? .45 : skill.id==='spark' ? .35 : .32;
  state.hero.attackSwingTimer=state.hero.duration;
  if (effective.manaCost > 0) {
    state.hero.mana = Math.max(0, state.hero.mana - effective.manaCost);
  }
  if (effective.cooldown > 0) {
    state.skillStates[skill.id].cd = effective.cooldown;
  }

  if (skill.id === 'cleave') {

    state.hero.attackSwingAngle = angle;
    state.vfx.push({
      type: 'cleave',
      x: state.hero.x,
      y: state.hero.y,
      angle,
      radius: effective.range,
      hasFire: effective.hasFire,
      life: 0.24,
      maxLife: 0.24,
    });
    let hitCount = 0;
    const ordered = [...state.enemies]
      .filter((e) => e.hp > 0)
      .sort(
        (a, b) =>
          dist(state.hero.x, state.hero.y, a.x, a.y) -
          dist(state.hero.x, state.hero.y, b.x, b.y)
      );
    for (let i = 0; i < ordered.length && hitCount < effective.maxTargets; i++) {
      const e = ordered[i];
      if (dist(state.hero.x, state.hero.y, e.x, e.y) <= effective.range + e.radius) {
        const dmg = calcSkillDamage(stats, effective, rng);
        damageEnemy(state, e, dmg, stats, rng);
        hitCount += 1;
      }
    }
    return true;
  }

  if (skill.id === 'spark') {
    state.vfx.push({type:'spark',x:state.hero.x,y:state.hero.y,endX:target.x,endY:target.y,life:.21,maxLife:.21});
    const count = Math.max(1, effective.projectiles);
    const totalSpread = count > 3 ? 1.15 : 0.72;
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -totalSpread / 2 + (totalSpread * i) / (count - 1);
      const a = angle + offset + (rng() * 0.12 - 0.06);
      const sx = state.hero.x + Math.cos(a) * 8;
      const sy = state.hero.y + Math.sin(a) * 8;
      state.projectiles.push({
        fromHero: true,
        type: 'spark',
        x: sx,
        y: sy,
        vx: Math.cos(a) * effective.projSpeed,
        vy: Math.sin(a) * effective.projSpeed,
        bouncesLeft: effective.bounces,
        life: 1.45,
        radius: 5,
        hasFire: effective.hasFire,
        trail: [{ x: sx, y: sy }],
        dmgInfo: calcSkillDamage(stats, effective, rng),
        hitIds: [],
        color: effective.hasFire ? '#fb923c' : '#38bdf8',
      });
    }
    return true;
  }

  if (skill.id === 'rolling_slam') {
    const step = Math.min(18, Math.max(0, dist(state.hero.x, state.hero.y, target.x, target.y) - 14));
    state.hero.x = clamp(state.hero.x + Math.cos(angle) * step, ARENA.minX + 8, ARENA.maxX - 8);
    state.hero.y = clamp(state.hero.y + Math.sin(angle) * step, ARENA.minY + 8, ARENA.maxY - 8);
    state.hero.z = 2;
    state.hero.vz = 103;

    state.pendingSlam=effective;
    return true;
  }

  return false;
}

function landSlam(state,effective,stats,rng){
    state.shake = 3.5;

    addDecal(state, 'slam_crack', state.hero.x, state.hero.y, Math.round(effective.radius * 0.55));
    state.vfx.push({
      type: 'slam',
      x: state.hero.x,
      y: state.hero.y,
      radius: effective.radius,
      hasFire: effective.hasFire,
      life: 0.36,
      maxLife: 0.36,
    });
    addParticles(
      state,
      state.hero.x,
      state.hero.y,
      effective.hasFire ? '#f97316' : '#a8a29e',
      14,
      68,
      rng
    );

    const targets = state.enemies.filter((e) => e.hp > 0);
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      const d = dist(state.hero.x, state.hero.y, e.x, e.y);
      if (d <= effective.radius + e.radius) {
        const dmg = calcSkillDamage(stats, effective, rng);
        e.stunTimer = Math.max(e.stunTimer, effective.stunSec);
        const pushA = Math.atan2(e.y - state.hero.y, e.x - state.hero.x);
        e.x = clamp(e.x + Math.cos(pushA) * 9, ARENA.minX + e.radius, ARENA.maxX - e.radius);
        e.y = clamp(e.y + Math.sin(pushA) * 9, ARENA.minY + e.radius, ARENA.maxY - e.radius);
        damageEnemy(state, e, dmg, stats, rng);
      }
    }
}

export function castSkillManual(state, skillId, rng = Math.random) {
  if(state.paused||state.pendingSlam||state.hero.attackSwingTimer>0)return false;
  if (state.respawnTimer > 0) return false;
  const skill = SKILL_MAP[skillId];
  const sState = state.skillStates[skillId];
  if (!skill || !sState) return false;
  const stats = getHeroStats(state);
  const effective = getEffectiveSkill(skill, state.skillSockets[skillId], stats);
  if (sState.cd > 0 || state.hero.mana < effective.manaCost) return false;
  const { enemy } = findNearestEnemy(state);
  if (!enemy) return false;
  return executeSkill(state, skill, enemy, stats, rng);
}

function applyDamageToHero(state, rawAmount, isElem, accuracy, stats, rng = Math.random) {
  if (state.respawnTimer > 0 || state.dodgeTimer > 0) return;

  const evadeChance = calcEvadeChance(stats.evasion, accuracy);
  if (rng() < evadeChance) {
    addFloatingText(state, state.hero.x, state.hero.y - 16, 'ESQUIVA', '#94a3b8', 0.9);
    return;
  }

  let finalDmg = rawAmount;
  if (!isElem) {
    const mit = calcArmorMitigation(stats.armor, rawAmount);
    finalDmg = Math.max(1, Math.round(rawAmount * (1 - mit)));
  } else {
    finalDmg = Math.max(1, Math.round(rawAmount * 0.85));
  }

  state.hero.hp = Math.max(0, state.hero.hp - finalDmg);
  state.hero.hitFlash = 0.14;
  addFloatingText(state, state.hero.x, state.hero.y - 14, `-${finalDmg}`, '#f87171', 1);

  if (state.hero.hp <= 0) {
    state.respawnTimer = 1.8;
    state.telegraphs = [];
    state.projectiles = [];
    state.shake = 4.5;
    pushLog(state, 'Você tombou! Retornando ao início da zona...', 'danger');
  }
}

function stepWeather(state, dt, rng = Math.random) {
  const zone = ZONES[state.zoneIndex];
  const maxAmbient = zone.weather === 'rain' ? 28 : 20;
  if (state.ambientParticles.length < maxAmbient && rng() < 0.45) {
    if (zone.weather === 'rain') {
      state.ambientParticles.push({
        kind: 'rain',
        x: rng() * ARENA.width,
        y: rng() * 20,
        vx: -28,
        vy: 155 + rng() * 35,
        life: 1.4,
      });
    } else if (zone.weather === 'spores') {
      state.ambientParticles.push({
        kind: 'spores',
        x: ARENA.minX + rng() * (ARENA.maxX - ARENA.minX),
        y: ARENA.minY + rng() * (ARENA.maxY - ARENA.minY),
        vx: rng() * 14 - 7,
        vy: -8 - rng() * 10,
        life: 2.2 + rng() * 1.5,
      });
    } else {
      state.ambientParticles.push({
        kind: 'ash',
        x: ARENA.minX + rng() * (ARENA.maxX - ARENA.minX),
        y: ARENA.maxY - rng() * 20,
        vx: rng() * 16 - 8,
        vy: -24 - rng() * 16,
        life: 2.0 + rng() * 1.4,
      });
    }
  }
  for (let i = state.ambientParticles.length - 1; i >= 0; i--) {
    const p = state.ambientParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0 || p.y > ARENA.height || p.y < 0 || p.x < 0 || p.x > ARENA.width) {
      state.ambientParticles.splice(i, 1);
    }
  }
}

export function stepSimulation(state, dt, rng = Math.random) {
  if (state.paused || dt <= 0) return;

  state.elapsed += dt;
  stepWeather(state, dt, rng);

  const cutoff = state.elapsed - 5;
  while (state.dpsEvents.length > 0 && state.dpsEvents[0].t < cutoff) {
    state.dpsEvents.shift();
  }

  state.shake = Math.max(0, state.shake - dt * 14);
  if (state.banner) {
    state.banner.life -= dt;
    if (state.banner.life <= 0) state.banner = null;
  }

  for (let i = state.decals.length - 1; i >= 0; i--) {
    state.decals[i].life -= dt;
    if (state.decals[i].life <= 0) state.decals.splice(i, 1);
  }
  for (let i = state.vfx.length - 1; i >= 0; i--) {
    state.vfx[i].life -= dt;
    if (state.vfx[i].life <= 0) state.vfx.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const f = state.floatingTexts[i];
    f.y += f.vy * dt;
    f.life -= dt;
    if (f.life <= 0) state.floatingTexts.splice(i, 1);
  }
  for (let i = state.lootMotes.length - 1; i >= 0; i--) {
    const m = state.lootMotes[i];
    m.x += (state.hero.x - m.x) * Math.min(1, dt * 9);
    m.y += (state.hero.y - m.y) * Math.min(1, dt * 9);
    m.life -= dt;
    if (m.life <= 0) state.lootMotes.splice(i, 1);
  }
  for (let i = state.dodgeGhosts.length - 1; i >= 0; i--) {
    state.dodgeGhosts[i].life -= dt;
    if (state.dodgeGhosts[i].life <= 0) state.dodgeGhosts.splice(i, 1);
  }

  // Update physical ground loot drops & auto-pickup after maxAge
  for (let i = state.groundDrops.length - 1; i >= 0; i--) {
    const d = state.groundDrops[i];
    d.age += dt;
    if (d.z > 0 || d.vz !== 0) {
      d.x = clamp(d.x + d.vx * dt, ARENA.minX + 14, ARENA.maxX - 14);
      d.y = clamp(d.y + d.vy * dt, ARENA.minY + 12, ARENA.maxY - 12);
      d.z += d.vz * dt;
      d.vz -= 260 * dt;
      if (d.z <= 0) {
        d.z = 0;
        d.vz = 0;
        d.vx = 0;
        d.vy = 0;
      }
    }
    if (d.age >= d.maxAge) {
      state.groundDrops.splice(i, 1);
      collectDrop(state, d, rng);
    }
  }

  // Hero jump Z physics
  if (state.hero.z > 0 || state.hero.vz !== 0) {
    state.hero.z += state.hero.vz * dt;
    state.hero.vz -= 520 * dt;
    if (state.hero.z <= 0) {
      state.hero.z = 0;
      state.hero.vz = 0;
      if(state.pendingSlam && state.respawnTimer<=0){
        landSlam(state,state.pendingSlam,getHeroStats(state),rng);
      }
      state.pendingSlam=null;
    }
  }

  const stats = getHeroStats(state);

  if (state.respawnTimer > 0) {
    state.respawnTimer -= dt;
    if (state.respawnTimer <= 0) {
      state.respawnTimer = 0;
      state.hero.hp = stats.maxLife;
      state.hero.mana = stats.maxMana;
      state.hero.x = ARENA.width / 2;
      state.hero.y = Math.round((ARENA.minY + ARENA.maxY) / 2);
      state.hero.z = 0;
      state.hero.vz = 0;
      state.flask.charges = LIFE_FLASK.maxCharges;
      state.wave = 1;
      state.isBossWave = false;
      spawnWave(state, rng);
      pushLog(state, 'Revigorado na Onda 1.', 'zone');
    }
    return;
  }

  state.attackTimer = Math.max(0, state.attackTimer - dt);
  state.dodgeCooldown = Math.max(0, state.dodgeCooldown - dt);
  state.hero.hitFlash = Math.max(0, state.hero.hitFlash - dt);
  state.hero.attackSwingTimer = Math.max(0, state.hero.attackSwingTimer - dt);

  for (const id of Object.keys(state.skillStates)) {
    state.skillStates[id].cd = Math.max(0, state.skillStates[id].cd - dt);
  }

  state.hero.hp = Math.min(stats.maxLife, state.hero.hp + stats.lifeRegen * dt);
  state.hero.mana = Math.min(stats.maxMana, state.hero.mana + stats.manaRegen * dt);

  if (state.flask.hotRemaining > 0) {
    const tick = Math.min(dt, state.flask.hotRemaining);
    state.hero.hp = Math.min(stats.maxLife, state.hero.hp + state.flask.healPerSec * tick);
    state.flask.hotRemaining = Math.max(0, state.flask.hotRemaining - dt);
  }

  if (
    state.autoFlask &&
    state.hero.hp / stats.maxLife < 0.45 &&
    state.flask.charges >= LIFE_FLASK.costPerUse &&
    state.flask.hotRemaining <= 0
  ) {
    triggerFlask(state);
  }

  // Auto dodge-roll out of Boss telegraphs
  if (state.dodgeTimer <= 0 && state.dodgeCooldown <= 0) {
    for (let i = 0; i < state.telegraphs.length; i++) {
      const t = state.telegraphs[i];
      const rem = t.duration - t.elapsed;
      if (rem > 0 && rem < 0.48 && dist(state.hero.x, state.hero.y, t.x, t.y) <= t.radius + 6) {
        let dx = state.hero.x - t.x;
        let dy = state.hero.y - t.y;
        if (Math.hypot(dx, dy) < 1) {
          dx = state.hero.x > ARENA.width / 2 ? -1 : 1;
          dy = state.hero.y > ARENA.height / 2 ? -1 : 1;
        }
        const norm = Math.hypot(dx, dy) || 1;
        state.dodgeDirX = dx / norm;
        state.dodgeDirY = dy / norm;
        state.dodgeTimer = 0.28;
        state.dodgeCooldown = 4.5 * stats.dodgeCdMult;
        state.hero.facing = state.dodgeDirX >= 0 ? 1 : -1;
        addFloatingText(state, state.hero.x, state.hero.y - 16, 'ESQUIVA!', '#fbbf24', 1);
        addParticles(state, state.hero.x, state.hero.y + 4, '#d6d3d1', 6, 36, rng);
        break;
      }
    }
  }

  state.hero.moving = false;
  if (state.dodgeTimer > 0) {
    state.dodgeTimer = Math.max(0, state.dodgeTimer - dt);
    const dodgeSpeed = stats.moveSpeed * 2.35;
    state.hero.x = clamp(state.hero.x + state.dodgeDirX * dodgeSpeed * dt, ARENA.minX + 8, ARENA.maxX - 8);
    state.hero.y = clamp(state.hero.y + state.dodgeDirY * dodgeSpeed * dt, ARENA.minY + 8, ARENA.maxY - 8);
    state.hero.moving = true;
    state.dodgeGhosts.push({
      x: state.hero.x,
      y: state.hero.y,
      facing: state.hero.facing,
      life: 0.16,
      maxLife: 0.16,
    });
  } else {
    const { enemy: target, distance: targetDist } = findNearestEnemy(state);
    if (target) {
      state.hero.facing = target.x >= state.hero.x ? 1 : -1;

      const slam = getEffectiveSkill(SKILL_MAP.rolling_slam, state.skillSockets.rolling_slam, stats);
      const spark = getEffectiveSkill(SKILL_MAP.spark, state.skillSockets.spark, stats);
      const cleave = getEffectiveSkill(SKILL_MAP.cleave, state.skillSockets.cleave, stats);

      const canSlam =
        state.skillStates.rolling_slam.enabled &&
        state.skillStates.rolling_slam.cd <= 0 &&
        state.hero.mana >= slam.manaCost &&
        targetDist <= slam.range + target.radius;

      const canSpark =
        state.skillStates.spark.enabled &&
        state.skillStates.spark.cd <= 0 &&
        state.hero.mana >= spark.manaCost &&
        targetDist <= spark.range;

      const canCleave =
        state.attackTimer <= 0 && targetDist <= cleave.range + target.radius - 6;

      if (state.hero.attackSwingTimer>0) {
        // Finish the current gesture before another automatic cast.
      } else if (canSlam) {
        executeSkill(state, SKILL_MAP.rolling_slam, target, stats, rng);
        state.attackTimer = Math.max(state.attackTimer, 0.25);
      } else if (canSpark) {
        executeSkill(state, SKILL_MAP.spark, target, stats, rng);
        state.attackTimer = Math.max(state.attackTimer, 0.2);
      } else if (canCleave) {
        executeSkill(state, SKILL_MAP.cleave, target, stats, rng);
        const speedMult = 1 + (cleave.incSpeed || 0) / 100;
        state.attackTimer = 1 / (stats.attackSpeed * speedMult);
      } else if (targetDist > cleave.range - 10) {
        const ang = Math.atan2(target.y - state.hero.y, target.x - state.hero.x);
        state.hero.x = clamp(
          state.hero.x + Math.cos(ang) * stats.moveSpeed * dt,
          ARENA.minX + 8,
          ARENA.maxX - 8
        );
        state.hero.y = clamp(
          state.hero.y + Math.sin(ang) * stats.moveSpeed * dt,
          ARENA.minY + 8,
          ARENA.maxY - 8
        );
        state.hero.moving = true;
      }
    }
  }

  state.hero.clock=state.elapsed;
  state.hero.roll=state.dodgeTimer;
  if(state.hero.moving)state.hero.stride=(state.hero.stride||0)+dt*stats.moveSpeed*.35;
  state.hero.animPhase += dt * (state.hero.moving ? 9 : 2.8);

  // Update Telegraphs
  for (let i = state.telegraphs.length - 1; i >= 0; i--) {
    const t = state.telegraphs[i];
    t.elapsed += dt;
    if (t.elapsed >= t.duration) {
      addDecal(state, 'slam_crack', t.x, t.y, Math.round(t.radius * 0.55));
      state.vfx.push({
        type: 'boss_aoe',
        x: t.x,
        y: t.y,
        radius: t.radius,
        color: t.color,
        life: 0.35,
        maxLife: 0.35,
      });
      state.shake = Math.max(state.shake, 4);
      addParticles(state, t.x, t.y, t.color, 14, 70, rng);
      if (dist(state.hero.x, state.hero.y, t.x, t.y) <= t.radius + 4) {
        applyDamageToHero(state, t.dmg, t.elem, 65, stats, rng);
      }
      state.telegraphs.splice(i, 1);
    }
  }

  // Update Enemies
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp <= 0) continue;

    e.hitFlash = Math.max(0, e.hitFlash - dt);

    // Ignite DoT tick
    if (e.igniteTimer > 0) {
      e.igniteTimer = Math.max(0, e.igniteTimer - dt);
      e.igniteTickTimer += dt;
      if (e.igniteTickTimer >= 0.5) {
        e.igniteTickTimer -= 0.5;
        const tickDmg = Math.max(1, Math.round(e.igniteDps * 0.5));
        applyRawDamageToEnemy(state, e, tickDmg, '#fb923c', false, rng);
        if (e.hp <= 0) continue;
      }
    }

    if (e.spawnTimer > 0) {
      e.spawnTimer = Math.max(0, e.spawnTimer - dt);
      continue;
    }
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
      continue;
    }

    e.attackTimer = Math.max(0, e.attackTimer - dt);
    e.specialCd = Math.max(0, e.specialCd - dt);

    const d = dist(e.x, e.y, state.hero.x, state.hero.y);
    e.facing = state.hero.x >= e.x ? 1 : -1;

    if (e.special && e.specialCd <= 0 && d <= e.special.radius + 36) {
      state.telegraphs.push({
        x: state.hero.x,
        y: state.hero.y,
        radius: e.special.radius,
        duration: e.special.telegraph,
        elapsed: 0,
        dmg: Math.round(e.dmg * e.special.dmgMult),
        elem: e.elem,
        color: e.special.color,
        label: e.special.name,
      });
      e.specialCd = e.special.cooldown;
      e.attackTimer = Math.max(e.attackTimer, 0.7);
      addFloatingText(state, e.x, e.y - 18, e.special.name, e.special.color, 1.05);
    }

    let moved = false;
    if (d > e.range) {
      const ang = Math.atan2(state.hero.y - e.y, state.hero.x - e.x);
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < state.enemies.length; j++) {
        if (i === j || state.enemies[j].hp <= 0) continue;
        const o = state.enemies[j];
        const sd = dist(e.x, e.y, o.x, o.y);
        const minSep = e.radius + o.radius + 5;
        if (sd > 0 && sd < minSep) {
          sepX += ((e.x - o.x) / sd) * (minSep - sd) * 2.2;
          sepY += ((e.y - o.y) / sd) * (minSep - sd) * 2.2;
        }
      }
      e.x = clamp(
        e.x + (Math.cos(ang) * e.speed + sepX) * dt,
        ARENA.minX + e.radius,
        ARENA.maxX - e.radius
      );
      e.y = clamp(
        e.y + (Math.sin(ang) * e.speed + sepY) * dt,
        ARENA.minY + e.radius,
        ARENA.maxY - e.radius
      );
      moved = true;
    } else if (e.attackTimer <= 0) {
      e.attackTimer = 1 / e.atkSpeed;
      if (e.projSpeed > 0) {
        const ang = Math.atan2(state.hero.y - e.y, state.hero.x - e.x);
        state.projectiles.push({
          fromHero: false,
          type: e.elem ? 'ember' : 'arrow',
          x: e.x + Math.cos(ang) * 8,
          y: e.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * e.projSpeed,
          vy: Math.sin(ang) * e.projSpeed,
          bouncesLeft: 0,
          life: 2.2,
          radius: 4,
          dmg: e.dmg,
          elem: e.elem,
          accuracy: e.accuracy,
          color: e.elem ? '#fb923c' : '#cbd5e1',
        });
      } else {
        state.vfx.push({
          type: 'enemy_bite',
          x: (e.x + state.hero.x) / 2,
          y: (e.y + state.hero.y) / 2,
          life: 0.16,
          maxLife: 0.16,
        });
        applyDamageToHero(state, e.dmg, e.elem, e.accuracy, stats, rng);
      }
    }

    e.animPhase += dt * (moved ? 8 : 2.5);
  }

  state.enemies = state.enemies.filter((e) => e.hp > 0);

  // Update Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;

    if (p.trail) {
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();
    }

    let hitWall = false;
    if (p.x <= ARENA.minX + 4 || p.x >= ARENA.maxX - 4) {
      if (p.bouncesLeft > 0) {
        p.vx *= -1;
        p.x = clamp(p.x, ARENA.minX + 5, ARENA.maxX - 5);
        p.bouncesLeft -= 1;
        p.hitIds = [];
      } else {
        hitWall = true;
      }
    }
    if (p.y <= ARENA.minY + 4 || p.y >= ARENA.maxY - 4) {
      if (p.bouncesLeft > 0) {
        p.vy *= -1;
        p.y = clamp(p.y, ARENA.minY + 5, ARENA.maxY - 5);
        p.bouncesLeft -= 1;
        p.hitIds = [];
      } else {
        hitWall = true;
      }
    }

    if (hitWall || p.life <= 0) {
      state.projectiles.splice(i, 1);
      continue;
    }

    if (p.fromHero) {
      let consumed = false;
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (e.hp <= 0 || p.hitIds.includes(e.id)) continue;
        if (dist(p.x, p.y, e.x, e.y) <= p.radius + e.radius) {
          p.hitIds.push(e.id);
          damageEnemy(state, e, p.dmgInfo, stats, rng);
          consumed = true;
          break;
        }
      }
      if (consumed) {
        state.projectiles.splice(i, 1);
      }
    } else if (dist(p.x, p.y, state.hero.x, state.hero.y) <= p.radius + 7) {
      applyDamageToHero(state, p.dmg, p.elem, p.accuracy, stats, rng);
      state.projectiles.splice(i, 1);
    }
  }

  state.enemies = state.enemies.filter((e) => e.hp > 0);

  // Wave & Zone Progression
  if (state.enemies.length === 0) {
    const zone = ZONES[state.zoneIndex];
    if (state.isBossWave) {
      state.zoneTransitionTimer += dt;
      if (state.zoneTransitionTimer >= 1.5) {
        state.zoneTransitionTimer = 0;
        const nextZone = state.zoneIndex + 1;
        if (state.autoAdvance && nextZone < ZONES.length && state.unlockedZones.includes(nextZone)) {
          selectZone(state, nextZone, rng);
        } else {
          state.wave = 1;
          state.isBossWave = false;
          spawnWave(state, rng);
          state.banner = {
            title: zone.name,
            subtitle: 'Onda 1 · Ciclo Reiniciado',
            life: 2.0,
            maxLife: 2.0,
            tone: 'zone',
          };
        }
      }
    } else {
      state.waveClearTimer += dt;
      if (state.waveClearTimer >= 0.85) {
        state.waveClearTimer = 0;
        state.wave += 1;
        if (state.wave > zone.wavesBeforeBoss) {
          state.isBossWave = true;
        }
        spawnWave(state, rng);
      }
    }
  }
}

export function serializeState(state) {
  return JSON.stringify({
    version: 2,
    journey:{region:state.journey.region,node:state.journey.node,found:state.journey.found},
    hero: {
      level: state.hero.level,
      xp: state.hero.xp,
      gold: state.hero.gold,
      kills: state.hero.kills,
      attrs: state.hero.attrs,
      unspentPoints: state.hero.unspentPoints,
    },
    equipment: state.equipment,
    inventory: state.inventory,
    orbs: state.orbs,
    ownedSupports: state.ownedSupports,
    skillSockets: state.skillSockets,
    allocatedPassives: state.allocatedPassives,
    selectedItemId: state.selectedItemId,
    corruptedWaystone: state.corruptedWaystone,
    autoDismantle: state.autoDismantle,
    zoneIndex: state.zoneIndex,
    unlockedZones: state.unlockedZones,
    wave: state.wave,
    isBossWave: state.isBossWave,
    autoAdvance: state.autoAdvance,
    autoFlask: state.autoFlask,
    speed: state.speed,
    skillEnabled: {
      cleave: state.skillStates.cleave.enabled,
      spark: state.skillStates.spark.enabled,
      rolling_slam: state.skillStates.rolling_slam.enabled,
    },
    flaskCharges: state.flask.charges,
  });
}

export function deserializeState(raw, rng = Math.random) {
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!data || data.version !== 2 || !data.hero || !data.hero.attrs) return null;

    const state = createGameState(rng);
    state.journey=newJourney(data.journey);
    state.hero.level = Math.max(1, Math.floor(data.hero.level || 1));
    state.hero.xp = Math.max(0, Math.floor(data.hero.xp || 0));
    state.hero.gold = Math.max(0, Math.floor(data.hero.gold || 0));
    state.hero.kills = Math.max(0, Math.floor(data.hero.kills || 0));
    state.hero.unspentPoints = Math.max(0, Math.floor(data.hero.unspentPoints || 0));
    state.hero.attrs = {
      str: Math.max(10, Math.floor(data.hero.attrs.str || 10)),
      dex: Math.max(10, Math.floor(data.hero.attrs.dex || 10)),
      int: Math.max(10, Math.floor(data.hero.attrs.int || 10)),
    };

    if (data.equipment && typeof data.equipment === 'object') {
      state.equipment = {
        weapon: data.equipment.weapon || getStarterWeapon(),
        armor: data.equipment.armor || null,
        ring: data.equipment.ring || null,
        amulet: data.equipment.amulet || null,
      };
    }
    if (Array.isArray(data.inventory)) {
      state.inventory = data.inventory.slice(0, 12);
    }
    if (data.orbs && typeof data.orbs === 'object') {
      state.orbs = {
        transmutation: Math.max(0, Math.floor(data.orbs.transmutation ?? 0)),
        regal: Math.max(0, Math.floor(data.orbs.regal ?? 0)),
        chaos: Math.max(0, Math.floor(data.orbs.chaos ?? 0)),
      };
    }
    if (Array.isArray(data.ownedSupports)) {
      state.ownedSupports = data.ownedSupports.filter((id) => Boolean(SUPPORT_MAP[id]));
    }
    if (data.skillSockets && typeof data.skillSockets === 'object') {
      for (const sid of Object.keys(state.skillSockets)) {
        if (Array.isArray(data.skillSockets[sid])) {
          state.skillSockets[sid] = [
            data.skillSockets[sid][0] || null,
            data.skillSockets[sid][1] || null,
          ];
        }
      }
    }
    if (Array.isArray(data.allocatedPassives) && data.allocatedPassives.includes('origin')) {
      state.allocatedPassives = data.allocatedPassives.filter((id) => Boolean(PASSIVE_MAP[id]));
    }

    state.selectedItemId = data.selectedItemId || state.equipment.weapon?.id || null;
    state.corruptedWaystone = Boolean(data.corruptedWaystone);
    state.autoDismantle = ['none', 'normal', 'magic'].includes(data.autoDismantle)
      ? data.autoDismantle
      : 'normal';

    const stats = getHeroStats(state);
    state.hero.hp = stats.maxLife;
    state.hero.mana = stats.maxMana;

    const unlocked = Array.isArray(data.unlockedZones)
      ? data.unlockedZones.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < ZONES.length)
      : [0];
    state.unlockedZones = unlocked.includes(0) ? unlocked : [0, ...unlocked];
    state.zoneIndex = state.unlockedZones.includes(data.zoneIndex) ? data.zoneIndex : 0;

    const zone = ZONES[state.zoneIndex];
    state.wave = clamp(Math.floor(data.wave || 1), 1, zone.wavesBeforeBoss + 1);
    state.isBossWave = Boolean(data.isBossWave && state.wave > zone.wavesBeforeBoss);
    state.autoAdvance = data.autoAdvance !== undefined ? Boolean(data.autoAdvance) : true;
    state.autoFlask = data.autoFlask !== undefined ? Boolean(data.autoFlask) : true;
    state.speed = data.speed === 2 ? 2 : 1;

    if (data.skillEnabled) {
      state.skillStates.spark.enabled = data.skillEnabled.spark !== false;
      state.skillStates.rolling_slam.enabled = data.skillEnabled.rolling_slam !== false;
    }
    if (typeof data.flaskCharges === 'number') {
      state.flask.charges = clamp(Math.floor(data.flaskCharges), 0, LIFE_FLASK.maxCharges);
    }

    state.combatLog = [];
    spawnWave(state, rng);
    pushLog(state, `Progresso carregado (${zone.shortName}, Nível ${state.hero.level}).`, 'zone');
    return state;
  } catch {
    return null;
  }
}
/** A floor tap uses the same roll and cooldown as automatic boss evasion. */
export function commandAt(state, x, y) {
  if (state.paused || state.respawnTimer > 0) return;
  const target = state.enemies.filter(e => e.hp > 0 && e.spawnTimer <= 0)
    .map(e => ({e, d: Math.hypot(e.x-x, e.y-(e.isBoss ? 17 : 10)-y)}))
    .filter(({e,d}) => d <= (e.isBoss ? 22 : 14))
    .sort((a,b) => a.d-b.d)[0]?.e;
  if (target) {
    state.focusId = state.focusId === target.id ? null : target.id;
    return;
  }
  const dx=x-state.hero.x, dy=y-state.hero.y, length=Math.hypot(dx,dy);
  if (state.dodgeCooldown > 0 || state.dodgeTimer > 0 || length < 4) return;
  state.dodgeDirX=dx/length;
  state.dodgeDirY=dy/length;
  state.hero.facing=dx<0 ? -1 : 1;
  state.dodgeTimer=0.28;
  state.dodgeCooldown=4.5*getHeroStats(state).dodgeCdMult;
}
