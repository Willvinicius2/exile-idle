export const EQUIP_SLOTS = ['weapon', 'armor', 'ring', 'amulet'];

export const SLOT_LABELS = {
  weapon: 'Arma',
  armor: 'Armadura',
  ring: 'Anel',
  amulet: 'Amuleto',
};

export const ORBS = {
  transmutation: {
    id: 'transmutation',
    name: 'Orb da Transmutação',
    shortName: 'Transmut.',
    color: '#60a5fa',
    description: 'Aprimora um item Normal para Mágico com 1–2 afixos.',
  },
  regal: {
    id: 'regal',
    name: 'Orb Régia',
    shortName: 'Régia',
    color: '#facc15',
    description: 'Aprimora um item Mágico para Raro e adiciona +1 afixo.',
  },
  chaos: {
    id: 'chaos',
    name: 'Orb do Caos',
    shortName: 'Caos',
    color: '#f59e0b',
    description: 'Rerola todos os afixos de um item Raro.',
  },
};

export const ITEM_BASES = {
  weapon: [
    { tier: 1, baseName: 'Espada Enferrujada', icon: 'sword', implicit: { stat: 'flatDmg', value: 3, label: '+3 Dano Base' } },
    { tier: 2, baseName: 'Lâmina Rúnica', icon: 'sword', implicit: { stat: 'flatDmg', value: 7, label: '+7 Dano Base' } },
    { tier: 3, baseName: 'Montante da Cripta', icon: 'axe', implicit: { stat: 'flatDmg', value: 12, label: '+12 Dano Base' } },
  ],
  armor: [
    { tier: 1, baseName: 'Cota de Couro', icon: 'armor', implicit: { stat: 'armor', value: 14, label: '+14 Armadura' } },
    { tier: 2, baseName: 'Brigandina de Ferro', icon: 'armor', implicit: { stat: 'armor', value: 28, label: '+28 Armadura' } },
    { tier: 3, baseName: 'Placa Sombria', icon: 'armor', implicit: { stat: 'armor', value: 46, label: '+46 Armadura' } },
  ],
  ring: [
    { tier: 1, baseName: 'Anel de Ferro', icon: 'ring', implicit: { stat: 'maxLife', value: 14, label: '+14 Vida Máx.' } },
    { tier: 2, baseName: 'Anel de Rubi', icon: 'ring', implicit: { stat: 'maxLife', value: 26, label: '+26 Vida Máx.' } },
    { tier: 3, baseName: 'Anel de Safira', icon: 'ring', implicit: { stat: 'manaRegen', value: 2.0, label: '+2.0 Regen Mana/s' } },
  ],
  amulet: [
    { tier: 1, baseName: 'Amuleto de Osso', icon: 'amulet', implicit: { stat: 'evasion', value: 18, label: '+18 Evasão' } },
    { tier: 2, baseName: 'Talismã de Âmbar', icon: 'amulet', implicit: { stat: 'incPhys', value: 10, label: '+10% Dano Físico' } },
    { tier: 3, baseName: 'Relíquia Arcana', icon: 'amulet', implicit: { stat: 'incElem', value: 14, label: '+14% Dano Elemental' } },
  ],
};

const MAGIC_PREFIXES = ['Brutal', 'Ágil', 'Sanguíneo', 'Arcano', 'Férreo', 'Reluzente'];
const MAGIC_SUFFIXES = ['da Fúria', 'da Caça', 'do Exílio', 'das Brasas', 'da Vigília'];
const RARE_FIRST = ['Presa', 'Coração', 'Juramento', 'Lamento', 'Véu', 'Sentença', 'Estilhaço', 'Garra'];
const RARE_SECOND = ['de Cinzas', 'de Ferro', 'Carmesim', 'Sombrio', 'Eterno', 'de Sangue', 'Rúnico'];

export const AFFIX_POOL = [
  { stat: 'maxLife', min: 10, max: 22, scalePerTier: 0.55, fmt: (v) => `+${v} Vida Máxima` },
  { stat: 'flatDmg', min: 2, max: 5, scalePerTier: 0.65, fmt: (v) => `+${v} Dano Base` },
  { stat: 'incPhys', min: 6, max: 14, scalePerTier: 0.45, fmt: (v) => `+${v}% Dano Físico` },
  { stat: 'incElem', min: 7, max: 16, scalePerTier: 0.45, fmt: (v) => `+${v}% Dano Elemental` },
  { stat: 'incAtkSpeed', min: 4, max: 10, scalePerTier: 0.35, fmt: (v) => `+${v}% Vel. de Ataque` },
  { stat: 'flatCrit', min: 2, max: 6, scalePerTier: 0.35, fmt: (v) => `+${v}% Chance Crítica` },
  { stat: 'armor', min: 10, max: 24, scalePerTier: 0.6, fmt: (v) => `+${v} Armadura` },
  { stat: 'evasion', min: 14, max: 32, scalePerTier: 0.6, fmt: (v) => `+${v} Evasão` },
  { stat: 'manaRegen', min: 0.8, max: 2.0, scalePerTier: 0.4, decimals: 1, fmt: (v) => `+${v} Regen Mana/s` },
  { stat: 'itemRarity', min: 8, max: 18, scalePerTier: 0.4, fmt: (v) => `+${v}% Raridade de Itens` },
];

let nextItemSeq = 1;

function rollAffixes(tier, count, rng = Math.random) {
  const pool = [...AFFIX_POOL];
  const result = [];
  const mult = 1 + (Math.max(1, tier) - 1) * 0.45;
  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    const tpl = pool.splice(idx, 1)[0];
    const raw = (tpl.min + rng() * (tpl.max - tpl.min)) * (1 + (Math.max(1, tier) - 1) * tpl.scalePerTier * (mult > 0 ? 1 : 1));
    const value = tpl.decimals ? +raw.toFixed(tpl.decimals) : Math.max(1, Math.round(raw));
    result.push({ stat: tpl.stat, value, label: tpl.fmt(value) });
  }
  return result;
}

export function buildItemName(baseName, rarity, rng = Math.random) {
  if (rarity === 'normal') return baseName;
  if (rarity === 'magic') {
    const pre = MAGIC_PREFIXES[Math.floor(rng() * MAGIC_PREFIXES.length)];
    const suf = MAGIC_SUFFIXES[Math.floor(rng() * MAGIC_SUFFIXES.length)];
    return rng() > 0.45 ? `${baseName} ${suf}` : `${pre} ${baseName}`;
  }
  const a = RARE_FIRST[Math.floor(rng() * RARE_FIRST.length)];
  const b = RARE_SECOND[Math.floor(rng() * RARE_SECOND.length)];
  return `${a} ${b}`;
}

export function generateItem(zoneTier = 1, forcedRarity = null, rng = Math.random) {
  const slot = EQUIP_SLOTS[Math.floor(rng() * EQUIP_SLOTS.length)];
  const bases = ITEM_BASES[slot];
  const tierIdx = Math.min(bases.length - 1, Math.max(0, zoneTier - 1 - (rng() < 0.25 ? 1 : 0)));
  const base = bases[tierIdx];

  let rarity = forcedRarity;
  if (!rarity) {
    const r = rng();
    rarity = r < 0.18 ? 'rare' : r < 0.58 ? 'magic' : 'normal';
  }

  const affixCount = rarity === 'rare' ? (rng() > 0.45 ? 4 : 3) : rarity === 'magic' ? (rng() > 0.45 ? 2 : 1) : 0;

  return {
    id: `itm_${Date.now().toString(36)}_${nextItemSeq++}`,
    slot,
    baseName: base.baseName,
    name: buildItemName(base.baseName, rarity, rng),
    rarity,
    icon: base.icon,
    tier: base.tier,
    implicit: { ...base.implicit },
    affixes: rollAffixes(base.tier, affixCount, rng),
  };
}

export function getStarterWeapon() {
  const base = ITEM_BASES.weapon[0];
  return {
    id: 'itm_starter_sword',
    slot: 'weapon',
    baseName: base.baseName,
    name: base.baseName,
    rarity: 'normal',
    icon: base.icon,
    tier: 1,
    implicit: { ...base.implicit },
    affixes: [],
  };
}

export function applyOrbToItem(item, orbId, rng = Math.random) {
  if (!item) return { ok: false, message: 'Selecione um item primeiro.' };

  if (orbId === 'transmutation') {
    if (item.rarity !== 'normal') {
      return { ok: false, message: 'Orb da Transmutação exige um item Normal.' };
    }
    const count = rng() > 0.4 ? 2 : 1;
    item.rarity = 'magic';
    item.affixes = rollAffixes(item.tier, count, rng);
    item.name = buildItemName(item.baseName, 'magic', rng);
    return { ok: true, message: `${item.name} transformado em Mágico!`, item };
  }

  if (orbId === 'regal') {
    if (item.rarity !== 'magic') {
      return { ok: false, message: 'Orb Régia exige um item Mágico.' };
    }
    const used = new Set(item.affixes.map((a) => a.stat));
    const candidates = AFFIX_POOL.filter((a) => !used.has(a.stat));
    const pool = candidates.length > 0 ? candidates : AFFIX_POOL;
    const tpl = pool[Math.floor(rng() * pool.length)];
    const raw = (tpl.min + rng() * (tpl.max - tpl.min)) * (1 + (Math.max(1, item.tier) - 1) * tpl.scalePerTier);
    const value = tpl.decimals ? +raw.toFixed(tpl.decimals) : Math.max(1, Math.round(raw));

    item.rarity = 'rare';
    item.affixes.push({ stat: tpl.stat, value, label: tpl.fmt(value) });
    item.name = buildItemName(item.baseName, 'rare', rng);
    return { ok: true, message: `${item.name} elevado para Raro!`, item };
  }

  if (orbId === 'chaos') {
    if (item.rarity !== 'rare') {
      return { ok: false, message: 'Orb do Caos exige um item Raro.' };
    }
    const count = rng() > 0.45 ? 4 : 3;
    item.affixes = rollAffixes(item.tier, count, rng);
    item.name = buildItemName(item.baseName, 'rare', rng);
    return { ok: true, message: `${item.name} teve seus afixos rerolados!`, item };
  }

  return { ok: false, message: 'Orb desconhecido.' };
}