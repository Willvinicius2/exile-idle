import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeFinalStat,
  computeHeroStats,
  getHeroStats,
  getEffectiveSkill,
  calcSkillDamage,
  calcArmorMitigation,
  calcEvadeChance,
  xpForNextLevel,
} from '../src/core/stats.js';
import {
  createGameState,
  stepSimulation,
  allocateAttribute,
  allocatePassiveNode,
  socketSupportGem,
  craftItemWithOrb,
  equipItem,
  dismantleItem,
  toggleWaystone,
  triggerFlask,
  summonBossNow,
  pickupGroundDrop,
  serializeState,
  deserializeState,
} from '../src/core/combat.js';
import { SKILLS } from '../src/data/skills.js';
import { generateItem, applyOrbToItem } from '../src/data/items.js';
import { canAllocatePassive } from '../src/data/passives.js';
import { SPRITE_SPECS } from '../src/render/sprites.js';

function makeSeededRng(seed = 123456) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('computeFinalStat applies PoE pipeline: (Base + Flat) * (1 + Inc) * More', () => {
  const result = computeFinalStat(100, 20, 50, [20, 10]);
  assert.ok(Math.abs(result - 237.6) < 1e-6);
});

test('computeHeroStats integrates equipment, passive nodes, and PoE Keystones', () => {
  const base = computeHeroStats({ level: 1, attrs: { str: 10, dex: 10, int: 10 } }, {}, ['origin']);
  const withResolute = computeHeroStats(
    { level: 1, attrs: { str: 10, dex: 10, int: 10 } },
    {},
    ['origin', 'str_1', 'str_2', 'str_notable', 'key_resolute']
  );

  assert.equal(withResolute.critChance, 0, 'Técnica Resoluta must prevent critical hits');
  assert.ok(withResolute.morePhys.includes(35), 'Técnica Resoluta must add +35% More physical damage');
  assert.ok(withResolute.maxLife > base.maxLife);

  const withOverload = computeHeroStats(
    { level: 1, attrs: { str: 10, dex: 10, int: 10 } },
    {},
    ['origin', 'int_1', 'int_2', 'int_notable', 'key_overload']
  );
  assert.ok(withOverload.moreElem.includes(40));
  assert.equal(withOverload.manaCostMult, 1.35);
  assert.equal(withOverload.cooldownMult, 0.85);
});

test('Support Gems mechanically transform skills (Multi Proj, Added Fire, Life Leech)', () => {
  const stats = computeHeroStats({ level: 3, attrs: { str: 12, dex: 12, int: 12 } });
  const spark = SKILLS.find((s) => s.id === 'spark');
  const baseSpark = getEffectiveSkill(spark, [], stats);
  const multiSpark = getEffectiveSkill(spark, ['multi_proj', 'added_fire'], stats);

  assert.equal(baseSpark.projectiles, 3);
  assert.equal(multiSpark.projectiles, 5, 'Múltiplos Projéteis must add +2 projectiles');
  assert.equal(multiSpark.hasFire, true);

  const rng = makeSeededRng(11);
  const dmg = calcSkillDamage(stats, multiSpark, rng);
  assert.ok(dmg.fireAmount > 0, 'Dano de Fogo Adicional must deal extra fire damage');
  assert.ok(dmg.igniteChance > 0);
});

test('Item generation and Orb crafting follow Normal -> Magic -> Rare -> Reroll rules', () => {
  const rng = makeSeededRng(77);
  const item = generateItem(1, 'normal', rng);
  assert.equal(item.rarity, 'normal');
  assert.equal(item.affixes.length, 0);

  const r1 = applyOrbToItem(item, 'transmutation', rng);
  assert.equal(r1.ok, true);
  assert.equal(item.rarity, 'magic');
  assert.ok(item.affixes.length >= 1 && item.affixes.length <= 2);

  const r2 = applyOrbToItem(item, 'regal', rng);
  assert.equal(r2.ok, true);
  assert.equal(item.rarity, 'rare');
  assert.ok(item.affixes.length >= 2);

  const prevLabels = item.affixes.map((a) => a.label).join('|');
  const r3 = applyOrbToItem(item, 'chaos', rng);
  assert.equal(r3.ok, true);
  assert.equal(item.rarity, 'rare');
  assert.ok(item.affixes.length >= 3);
  assert.notEqual(item.affixes.map((a) => a.label).join('|'), prevLabels);
});

test('Passive Tree enforces adjacency and updates hero stats cleanly', () => {
  const rng = makeSeededRng(5);
  const state = createGameState(rng);
  assert.equal(state.hero.unspentPoints, 1);

  assert.equal(canAllocatePassive(state.allocatedPassives, 'key_resolute'), false);
  assert.equal(canAllocatePassive(state.allocatedPassives, 'str_1'), true);

  assert.equal(allocatePassiveNode(state, 'key_resolute'), false);
  assert.equal(allocatePassiveNode(state, 'str_1'), true);
  assert.equal(state.hero.unspentPoints, 0);
  assert.ok(state.allocatedPassives.includes('str_1'));
});

test('Armor mitigation and evasion remain bounded and SPRITE_SPECS are valid', () => {
  assert.ok(calcArmorMitigation(200, 50) > calcArmorMitigation(20, 50));
  assert.ok(calcArmorMitigation(999999, 1) <= 0.75);
  assert.ok(calcEvadeChance(400, 100) > calcEvadeChance(20, 100));
  assert.ok(calcEvadeChance(999999, 10) <= 0.7);

  for (const [key, spec] of Object.entries(SPRITE_SPECS)) {
    assert.ok(spec.w >= 16 && spec.h >= 16, `${key} dimensions should be detailed (>=16px)`);
    assert.ok(spec.frames >= 4, `${key} should have >=4 frames`);
  }
});

test('Simulation handles combat, Waystone toggle, crafting, equipping, ground loot, boss unlock, and v2 serialization', () => {
  const rng = makeSeededRng(42);
  const state = createGameState(rng);

  // Craft starter weapon using initial Transmutation orb
  const craftRes = craftItemWithOrb(state, state.equipment.weapon.id, 'transmutation', rng);
  assert.equal(craftRes.ok, true);
  assert.equal(state.equipment.weapon.rarity, 'magic');

  // Socket life_leech after unlocking it
  state.ownedSupports.push('life_leech');
  assert.equal(socketSupportGem(state, 'cleave', 1, 'life_leech'), true);

  // Toggle corrupted waystone
  assert.equal(toggleWaystone(state, rng), true);
  assert.equal(state.corruptedWaystone, true);

  // Run 30s of combat
  for (let i = 0; i < 30 * 30; i++) {
    stepSimulation(state, 1 / 30, rng);
    if (state.groundDrops.length > 0) {
      pickupGroundDrop(state, state.groundDrops[0].id, rng);
    }
    if (state.hero.unspentPoints > 0) {
      allocateAttribute(state, 'str');
    }
  }

  assert.ok(state.hero.kills > 0);
  assert.ok(state.hero.gold > 0);
  assert.ok(state.hero.level >= 2);

  // Equip and dismantle item test
  const extraItem = generateItem(1, 'rare', rng);
  state.inventory.push(extraItem);
  assert.equal(equipItem(state, extraItem.id), true);
  const invAfterEquip = state.inventory[0];
  if (invAfterEquip) {
    assert.equal(dismantleItem(state, invAfterEquip.id, rng), true);
  }

  // Boss fight -> unlock Zone 2
  state.hero.level = 5;
  state.hero.attrs.str = 18;
  const stats = getHeroStats(state);
  state.hero.hp = stats.maxLife;
  state.hero.mana = stats.maxMana;
  state.autoAdvance = false;
  assert.equal(summonBossNow(state, rng), true);

  for (let i = 0; i < 45 * 30; i++) {
    stepSimulation(state, 1 / 30, rng);
    if (state.unlockedZones.includes(1)) break;
  }
  assert.ok(state.unlockedZones.includes(1), 'Defeating Zone 1 boss must unlock Zone 2');

  // Serialization v2 round-trip
  const raw = serializeState(state);
  const restored = deserializeState(raw, rng);
  assert.ok(restored);
  assert.equal(restored.version, 2);
  assert.equal(restored.corruptedWaystone, true);
  assert.equal(restored.equipment.weapon.id, state.equipment.weapon.id);
  assert.deepEqual(restored.skillSockets.cleave, ['added_fire', 'life_leech']);
  assert.ok(restored.unlockedZones.includes(1));

  // Flask heal check
  state.hero.hp = 35;
  state.flask.charges = 20;
  state.flask.hotRemaining = 0;
  assert.equal(triggerFlask(state), true);
  assert.equal(state.flask.charges, 10);
});
import { commandAt } from '../src/core/combat.js';
test('Manual focus toggles, roll shares cooldown and respects pause', () => {
  const s=createGameState();
  const e=s.enemies[0];
  e.spawnTimer=0;
  commandAt(s,e.x,e.y-10);
  assert.equal(s.focusId,e.id);
  commandAt(s,e.x,e.y-10);
  assert.equal(s.focusId,null);
  s.enemies=[];
  s.paused=true;
  commandAt(s,30,100);
  assert.equal(s.dodgeTimer,0);
  s.paused=false;
  commandAt(s,30,100);
  assert.ok(s.dodgeTimer>0 && s.dodgeCooldown>0);
  commandAt(s,320,100);
  assert.ok(s.dodgeDirX<0);
});

import { regions } from '../src/data/regions.js';
import { walkTo, advance, interact, route, stepPatrols } from '../src/core/travel.js';
test('All trails connect and every path can be walked',()=>{
  for(const map of Object.values(regions)){
    for(let i=1;i<map.points.length;i++)assert.equal(route(map,0,i).at(-1),i);
  }
});
test('Seal, secret entrance, runes, altar, return trip and one-time rewards survive v2 save',()=>{
  let s=createGameState();
  function visit(node){
    walkTo(s.journey,node);
    for(let i=0;i<2000 && s.journey.route.length;i++)advance(s.journey,1/60);
    assert.equal(s.journey.node,node);
    interact(s);
  }
  visit(40);
  assert.equal(s.journey.region,'wood');
  visit(12);visit(40);
  assert.equal(s.journey.region,'vault');
  visit(10);
  assert.ok(!s.journey.found.includes('altar'));
  visit(5);visit(19);
  const gold=s.hero.gold, chaos=s.orbs.chaos;
  visit(10);
  s=deserializeState(serializeState(s));
  visit(10);
  assert.equal(s.hero.gold,gold+250);
  assert.equal(s.orbs.chaos,chaos+1);
  visit(0);
  assert.equal(s.journey.region,'wood');
  assert.equal(s.journey.node,40);
});
test('Road patrols pay once per defeat and cannot block a trail indefinitely',()=>{
  const s=createGameState(),j=s.journey;
  walkTo(j,12);
  for(let i=0;i<2400&&j.route.length;i++){
    if(stepPatrols(s,1/60,{baseDamage:14,increasedPhys:0,attackSpeed:1.25}))j.time+=1/60;
    else advance(j,1/60);
  }
  assert.equal(j.node,12);
  assert.ok(s.hero.kills>0);
  assert.equal(s.hero.gold,s.hero.kills*8);
});

import { pose } from '../src/render/knight.js';
import { trailCast, patrols } from '../src/core/travel.js';
import { castSkillManual } from '../src/core/combat.js';
test('Opposite strides exchange foot support and sword sweeps independently',()=>{
  const a=pose({moving:true,stride:0}), b=pose({moving:true,stride:Math.PI});
  assert.ok(a.legs[0][2][1]>a.legs[1][2][1]);
  assert.ok(b.legs[0][2][1]<b.legs[1][2][1]);
  const swing=attackSwingTimer=>pose({action:'cleave',duration:.32,attackSwingTimer});
  assert.ok(swing(.12).sword-swing(.32).sword>2);
});
test('Trail lightning chains, honors cooldown, and impact only hits on landing',()=>{
  const s=createGameState(),j=s.journey,stats={baseDamage:14,increasedPhys:0,attackSpeed:1};
  const guards=patrols(j);
  for(const g of guards.slice(0,3))Object.assign(g,{x:j.x+5,y:j.y,flash:2});
  assert.ok(trailCast(s,'spark',stats));
  assert.equal(j.effects.length,3);
  assert.ok(guards[0].hp<50);
  // Hold the patrol in range while both abilities resolve.
  for(const g of guards.slice(0,3))g.flash=2;
  j.cooldown=3;
  for(let i=0;i<30;i++)stepPatrols(s,1/60,stats);
  assert.equal(trailCast(s,'spark',stats),false);
  assert.ok(trailCast(s,'rolling_slam',stats));
  for(let i=0;i<12;i++)stepPatrols(s,1/60,stats);
  assert.equal(s.hero.kills,0);
  for(let i=0;i<6;i++)stepPatrols(s,1/60,stats);
  assert.equal(s.hero.kills,3);
  assert.equal(s.hero.gold,24);
});
test('Arena slam lands once, with no shock wave during takeoff',()=>{
  const s=createGameState();
  assert.ok(castSkillManual(s,'rolling_slam'));
  assert.ok(s.pendingSlam);
  assert.equal(s.vfx.some(v=>v.type==='slam'),false);
  for(let i=0;i<28;i++)stepSimulation(s,1/60);
  assert.equal(s.pendingSlam,null);
  assert.equal(s.vfx.filter(v=>v.type==='slam').length,1);
});

test('Trail sword hits once on contact and alternates into a return cut',()=>{
  const s=createGameState(),j=s.journey,g=patrols(j)[0];
  const stats={baseDamage:10,increasedPhys:0,attackSpeed:1};
  Object.assign(g,{x:j.x+7,y:j.y,flash:1});
  assert.ok(trailCast(s,'cleave',stats));
  assert.equal(j.backhand,false);
  const step=()=>{j.time+=1/60;stepPatrols(s,1/60,stats);};
  for(let i=0;i<13;i++)step();
  assert.equal(g.hp,50);
  step();
  assert.equal(g.hp,28);
  assert.ok(g.flash>0);
  for(let i=0;i<8;i++)step();
  assert.equal(g.hp,28);
  for(let i=0;i<20;i++)step();
  assert.ok(trailCast(s,'cleave',stats));
  assert.equal(j.backhand,true);
});
