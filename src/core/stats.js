import { SUPPORT_GEMS } from '../data/skills.js';
import { PASSIVE_MAP } from '../data/passives.js';

const SUPPORT_MAP = Object.fromEntries(SUPPORT_GEMS.map((g) => [g.id, g]));

export function xpForNextLevel(level) {
  return Math.floor(45 * Math.pow(Math.max(1, level), 1.48));
}

export function computeFinalStat(base, flat = 0, increasedPct = 0, moreMultipliers = []) {
  const incFactor = 1 + increasedPct / 100;
  const moreFactor = moreMultipliers.reduce((acc, m) => acc * (1 + m / 100), 1);
  return (base + flat) * incFactor * moreFactor;
}

export function computeHeroStats(hero, equipment = {}, allocatedPassives = []) {
  const level = Math.max(1, hero.level || 1);
  let str = hero.attrs?.str ?? 10;
  let dex = hero.attrs?.dex ?? 10;
  let int = hero.attrs?.int ?? 10;

  let flatLife = 0;
  let incLife = 0;
  let flatMana = 0;
  let flatLifeRegen = 0;
  let flatManaRegen = 0;
  let flatDmg = 0;
  let incPhys = 0;
  let incElem = 0;
  let incAtkSpeed = 0;
  let flatCrit = 0;
  let flatArmor = 0;
  let flatEvasion = 0;
  let itemRarity = 0;

  const keystones = {
    resolute: false,
    shadow: false,
    overload: false,
  };

  const applyStat = (stat, value) => {
    if (stat === 'str') str += value;
    else if (stat === 'dex') dex += value;
    else if (stat === 'int') int += value;
    else if (stat === 'maxLife') flatLife += value;
    else if (stat === 'incLife') incLife += value;
    else if (stat === 'maxMana') flatMana += value;
    else if (stat === 'lifeRegen') flatLifeRegen += value;
    else if (stat === 'manaRegen') flatManaRegen += value;
    else if (stat === 'flatDmg') flatDmg += value;
    else if (stat === 'incPhys') incPhys += value;
    else if (stat === 'incElem') incElem += value;
    else if (stat === 'incAtkSpeed') incAtkSpeed += value;
    else if (stat === 'flatCrit') flatCrit += value;
    else if (stat === 'armor') flatArmor += value;
    else if (stat === 'evasion') flatEvasion += value;
    else if (stat === 'itemRarity') itemRarity += value;
  };

  for (const item of Object.values(equipment || {})) {
    if (!item) continue;
    if (item.implicit) applyStat(item.implicit.stat, item.implicit.value);
    if (Array.isArray(item.affixes)) {
      for (const af of item.affixes) applyStat(af.stat, af.value);
    }
  }

  for (const nodeId of allocatedPassives || []) {
    const node = PASSIVE_MAP[nodeId];
    if (!node || !node.mods) continue;
    for (const [k, v] of Object.entries(node.mods)) {
      if (k === 'keystone') keystones[v] = true;
      else applyStat(k, v);
    }
  }

  const morePhys = [];
  const moreElem = [];
  const moreArmor = [];
  const moreEvasion = [];
  let cooldownMult = 1;
  let manaCostMult = 1;
  let dodgeCdMult = 1;

  if (keystones.resolute) {
    morePhys.push(35);
  }
  if (keystones.shadow) {
    moreEvasion.push(30);
    moreArmor.push(-20);
    dodgeCdMult = 0.6;
  }
  if (keystones.overload) {
    moreElem.push(40);
    cooldownMult = 0.85;
    manaCostMult = 1.35;
  }

  const maxLife = Math.round(computeFinalStat(85 + (level - 1) * 14, str * 6 + flatLife, incLife));
  const maxMana = Math.round(computeFinalStat(45 + (level - 1) * 5, int * 4 + flatMana));
  const lifeRegen = +(2.2 + (level - 1) * 0.4 + str * 0.15 + flatLifeRegen).toFixed(2);
  const manaRegen = +(4.8 + int * 0.18 + flatManaRegen).toFixed(2);
  const baseDamage = Math.round(11 + (level - 1) * 3 + flatDmg);
  const increasedPhys = +((str - 10) * 1.8 + incPhys).toFixed(1);
  const increasedElem = +((int - 10) * 2.2 + incElem).toFixed(1);
  const attackSpeed = +Math.max(
    0.4,
    computeFinalStat(1.15, 0, (dex - 10) * 1.8 + incAtkSpeed)
  ).toFixed(2);
  const critChance = keystones.resolute
    ? 0
    : +Math.min(85, Math.max(0, 8 + (dex - 10) * 0.6 + flatCrit)).toFixed(1);
  const critMult = 1.65;
  const armor = Math.max(0, Math.round(computeFinalStat(15 + (level - 1) * 4, str * 4 + flatArmor, 0, moreArmor)));
  const evasion = Math.max(0, Math.round(computeFinalStat(15 + (level - 1) * 4, dex * 8 + flatEvasion, 0, moreEvasion)));
  const moveSpeed = 72;

  return {
    str,
    dex,
    int,
    maxLife,
    maxMana,
    lifeRegen,
    manaRegen,
    baseDamage,
    increasedPhys,
    increasedElem,
    morePhys,
    moreElem,
    attackSpeed,
    critChance,
    critMult,
    armor,
    evasion,
    moveSpeed,
    itemRarity,
    keystones,
    cooldownMult,
    manaCostMult,
    dodgeCdMult,
  };
}

export function getHeroStats(state) {
  return computeHeroStats(state.hero, state.equipment, state.allocatedPassives);
}

export function getEffectiveSkill(skill, supportIds = [], stats = null) {
  let extraProjectiles = 0;
  let extraTargets = 0;
  const moreDmgList = [];
  let extraFirePct = 0;
  let igniteChance = 0;
  let incSpeed = 0;
  let cdMult = 1;
  let leechPct = 0;
  let flatCrit = 0;
  let flatCritMult = 0;
  let areaMult = 1;

  for (const sid of supportIds || []) {
    if (!sid) continue;
    const g = SUPPORT_MAP[sid];
    if (!g) continue;
    if (g.extraProjectiles) extraProjectiles += g.extraProjectiles;
    if (g.extraTargets) extraTargets += g.extraTargets;
    if (g.moreDmg) moreDmgList.push(g.moreDmg);
    if (g.extraFirePct) extraFirePct += g.extraFirePct;
    if (g.igniteChance) igniteChance = Math.max(igniteChance, g.igniteChance);
    if (g.incSpeed) incSpeed += g.incSpeed;
    if (g.cdMult) cdMult *= g.cdMult;
    if (g.leechPct) leechPct += g.leechPct;
    if (g.flatCrit) flatCrit += g.flatCrit;
    if (g.flatCritMult) flatCritMult += g.flatCritMult;
    if (g.areaMult) areaMult *= g.areaMult;
  }

  return {
    ...skill,
    manaCost: Math.round(skill.manaCost * (stats?.manaCostMult ?? 1)),
    cooldown: +(skill.cooldown * cdMult * (stats?.cooldownMult ?? 1)).toFixed(2),
    range: Math.round(skill.range * areaMult),
    radius: skill.radius ? Math.round(skill.radius * areaMult) : 0,
    projectiles: (skill.projectiles || 0) + extraProjectiles,
    maxTargets: (skill.maxTargets || 1) + extraTargets,
    moreDmgList,
    extraFirePct,
    igniteChance,
    incSpeed,
    leechPct,
    flatCrit,
    flatCritMult,
    hasFire: extraFirePct > 0,
    hasAmp: areaMult > 1,
    hasLeech: leechPct > 0,
    hasMulti: extraProjectiles > 0 || extraTargets > 0,
  };
}

export function calcArmorMitigation(armor, rawDamage) {
  const denom = armor + 5 * Math.max(1, rawDamage);
  return Math.min(0.75, Math.max(0, armor / denom));
}

export function calcEvadeChance(evasion, attackerAccuracy) {
  const denom = evasion + Math.max(10, attackerAccuracy) * 2.5;
  return Math.min(0.7, Math.max(0.05, evasion / denom));
}

export function calcSkillDamage(stats, effectiveSkill, rng = Math.random) {
  const isElem = effectiveSkill.dmgType === 'elem';
  const incPct = isElem ? stats.increasedElem : stats.increasedPhys;
  const globalMore = isElem ? stats.moreElem || [] : stats.morePhys || [];
  const moreMultipliers = [...globalMore, ...(effectiveSkill.moreDmgList || [])];

  const raw = computeFinalStat(stats.baseDamage * effectiveSkill.dmgMult, 0, incPct, moreMultipliers);
  const variance = 0.88 + rng() * 0.24;
  let amount = raw * variance;
  let fireAmount =
    effectiveSkill.extraFirePct > 0
      ? amount * (effectiveSkill.extraFirePct / 100) * (1 + stats.increasedElem / 100)
      : 0;

  const effectiveCritChance = stats.keystones?.resolute
    ? 0
    : Math.min(85, stats.critChance + (effectiveSkill.flatCrit || 0));
  const isCrit = rng() * 100 < effectiveCritChance;
  if (isCrit) {
    const mult = stats.critMult + (effectiveSkill.flatCritMult || 0);
    amount *= mult;
    fireAmount *= mult;
  }

  return {
    amount: Math.max(1, Math.round(amount)),
    fireAmount: Math.round(fireAmount),
    isCrit,
    dmgType: effectiveSkill.dmgType,
    igniteChance: effectiveSkill.igniteChance || 0,
    leechPct: effectiveSkill.leechPct || 0,
  };
}