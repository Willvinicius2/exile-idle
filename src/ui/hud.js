import { ZONES, WAYSTONE_CORRUPTED } from '../data/zones.js';
import { SKILLS, SUPPORT_GEMS, LIFE_FLASK } from '../data/skills.js';
import { EQUIP_SLOTS, SLOT_LABELS, ORBS } from '../data/items.js';
import { PASSIVE_NODES, PASSIVE_EDGES, PASSIVE_MAP, canAllocatePassive } from '../data/passives.js';
import { getHeroStats, getEffectiveSkill, xpForNextLevel } from '../core/stats.js';
import {
  getCurrentDps,
  allocateAttribute,
  allocatePassiveNode,
  socketSupportGem,
  equipItem,
  dismantleItem,
  craftItemWithOrb,
  findItemById,
  toggleWaystone,
  triggerFlask,
  castSkillManual,
  toggleSkill,
  selectZone,
  summonBossNow,
} from '../core/combat.js';

const SUPPORT_MAP = Object.fromEntries(SUPPORT_GEMS.map((g) => [g.id, g]));

export function createHud({ getState, icons, onSave, onReset }) {
  const el = {
    zoneBadge: document.getElementById('hud-zone-badge'),
    waveBadge: document.getElementById('hud-wave-badge'),
    dpsValue: document.getElementById('hud-dps'),
    goldValue: document.getElementById('hud-gold'),
    killsValue: document.getElementById('hud-kills'),

    orbLifeFill: document.getElementById('orb-life-fill'),
    orbLifeText: document.getElementById('orb-life-text'),
    orbManaFill: document.getElementById('orb-mana-fill'),
    orbManaText: document.getElementById('orb-mana-text'),

    btnFlask: document.getElementById('btn-flask'),
    flaskFill: document.getElementById('flask-fill'),
    flaskCharges: document.getElementById('flask-charges'),
    flaskIcon: document.getElementById('flask-icon'),
    chkAutoFlask: document.getElementById('chk-auto-flask'),

    skillSlotsContainer: document.getElementById('skill-slots'),
    xpFill: document.getElementById('xp-fill'),
    xpText: document.getElementById('xp-text'),

    btnPause: document.getElementById('btn-pause'),
    btnSpeed: document.getElementById('btn-speed'),
    btnSummonBoss: document.getElementById('btn-summon-boss'),
    btnWaystone: document.getElementById('btn-waystone'),
    chkAutoAdvance: document.getElementById('chk-auto-advance'),

    tabButtons: Array.from(document.querySelectorAll('[data-tab-target]')),
    tabPanels: Array.from(document.querySelectorAll('[data-tab-panel]')),

    zoneList: document.getElementById('zone-list'),
    combatLogList: document.getElementById('combat-log-list'),
    btnSaveNow: document.getElementById('btn-save-now'),
    saveStatus: document.getElementById('save-status'),
    btnResetSave: document.getElementById('btn-reset-save'),
    resetConfirmRow: document.getElementById('reset-confirm-row'),
    btnResetConfirm: document.getElementById('btn-reset-confirm'),
    btnResetCancel: document.getElementById('btn-reset-cancel'),

    gemsSkillList: document.getElementById('gems-skill-list'),
    supportStash: document.getElementById('support-stash'),

    equippedSlots: document.getElementById('equipped-slots'),
    craftingBench: document.getElementById('crafting-bench'),
    inventoryList: document.getElementById('inventory-list'),
    selectAutoDismantle: document.getElementById('select-auto-dismantle'),

    heroLevelBadge: document.getElementById('hero-level-badge'),
    unspentPointsBadge: document.getElementById('unspent-points-badge'),
    passiveTreeSvg: document.getElementById('passive-tree-svg'),
    passiveDetail: document.getElementById('passive-detail'),
    attrStr: document.getElementById('attr-str'),
    attrDex: document.getElementById('attr-dex'),
    attrInt: document.getElementById('attr-int'),
    btnAddStr: document.getElementById('btn-add-str'),
    btnAddDex: document.getElementById('btn-add-dex'),
    btnAddInt: document.getElementById('btn-add-int'),
    statsGrid: document.getElementById('stats-grid'),
  };

  if (el.flaskIcon && icons.flask) {
    el.flaskIcon.src = icons.flask.url;
  }

  let activeSocketTarget = { skillId: 'cleave', slotIndex: 1 };
  let selectedPassiveId = 'str_1';
  let craftFeedback = '';

  // Build Action-Bar Skill Gem slots
  const skillRefs = {};
  el.skillSlotsContainer.innerHTML = '';
  for (const skill of SKILLS) {
    const wrapper = document.createElement('div');
    wrapper.className = 'skill-gem-card';
    wrapper.id = `skill-card-${skill.id}`;
    wrapper.title = `${skill.name} (${skill.tag}) — ${skill.description}`;

    const iconUrl = icons[skill.iconKey]?.url || '';
    const castBtn = document.createElement('button');
    castBtn.type = 'button';
    castBtn.id = `btn-skill-${skill.id}`;
    castBtn.className = 'skill-cast-btn';
    castBtn.innerHTML = `
      <span class="skill-cd-overlay" id="skill-cd-${skill.id}"></span>
      <img src="${iconUrl}" alt="" class="skill-px-icon" />
      <span class="skill-meta">
        <span class="skill-name">${skill.name}</span>
        <span class="skill-tag" id="skill-cost-${skill.id}">${skill.manaCost > 0 ? `${skill.manaCost} Mana` : 'Básico'}</span>
      </span>
    `;
    castBtn.addEventListener('click', () => {
      castSkillManual(getState(), skill.id);
      sync();
    });

    const footer = document.createElement('div');
    footer.className = 'skill-gem-footer';

    const sockets = document.createElement('div');
    sockets.className = 'support-sockets';
    const pipEls = [];
    for (let s = 0; s < skill.supportSlots; s++) {
      const pip = document.createElement('span');
      pip.className = 'support-socket-pip';
      sockets.appendChild(pip);
      pipEls.push(pip);
    }

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.id = `btn-toggle-skill-${skill.id}`;
    autoBtn.className = 'skill-auto-pill';
    if (skill.id === 'cleave') {
      autoBtn.textContent = 'Sempre';
      autoBtn.disabled = true;
    } else {
      autoBtn.textContent = 'Auto';
      autoBtn.addEventListener('click', () => {
        toggleSkill(getState(), skill.id);
        sync();
      });
    }

    footer.appendChild(sockets);
    footer.appendChild(autoBtn);
    wrapper.appendChild(castBtn);
    wrapper.appendChild(footer);
    el.skillSlotsContainer.appendChild(wrapper);

    skillRefs[skill.id] = {
      cdOverlay: castBtn.querySelector(`#skill-cd-${skill.id}`),
      costLabel: castBtn.querySelector(`#skill-cost-${skill.id}`),
      pipEls,
      socketsWrap: sockets,
      autoBtn,
      castBtn,
    };
  }

  // Build Zone cards once
  const zoneButtons = [];
  el.zoneList.innerHTML = '';
  ZONES.forEach((zone, idx) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.id = `btn-zone-${zone.id}`;
    card.className = 'zone-card';
    card.innerHTML = `
      <div class="zone-card-top">
        <span class="zone-title">${zone.name}</span>
        <span class="zone-status" id="zone-status-${zone.id}"></span>
      </div>
      <p class="zone-desc">${zone.description}</p>
      <div class="zone-meta">
        <span>Nível Rec. ${zone.recLevel}</span>
        <span>${zone.wavesBeforeBoss} Ondas + Chefe</span>
        <span>${zone.xpMult.toFixed(1)}× XP</span>
      </div>
    `;
    card.addEventListener('click', () => {
      if (selectZone(getState(), idx)) {
        sync();
      }
    });
    el.zoneList.appendChild(card);
    zoneButtons.push({ idx, zone, card, statusEl: card.querySelector(`#zone-status-${zone.id}`) });
  });

  // Tab switching
  function activateTab(targetId) {
    for (const btn of el.tabButtons) {
      const isActive = btn.dataset.tabTarget === targetId;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    }
    for (const panel of el.tabPanels) {
      panel.hidden = panel.dataset.tabPanel !== targetId;
    }
  }
  for (const btn of el.tabButtons) {
    btn.addEventListener('click', () => activateTab(btn.dataset.tabTarget));
  }
  activateTab('zones');

  // Wire Controls
  el.btnFlask.addEventListener('click', () => {
    triggerFlask(getState());
    sync();
  });
  el.chkAutoFlask.addEventListener('change', (ev) => {
    getState().autoFlask = ev.target.checked;
  });
  el.chkAutoAdvance.addEventListener('change', (ev) => {
    getState().autoAdvance = ev.target.checked;
  });
  el.btnSpeed.addEventListener('click', () => {
    const s = getState();
    s.speed = s.speed === 1 ? 2 : 1;
    sync();
  });
  el.btnPause.addEventListener('click', () => {
    const s = getState();
    s.paused = !s.paused;
    sync();
  });
  el.btnSummonBoss.addEventListener('click', () => {
    summonBossNow(getState());
    sync();
  });
  el.btnWaystone.addEventListener('click', () => {
    toggleWaystone(getState());
    sync();
  });
  el.selectAutoDismantle.addEventListener('change', (ev) => {
    getState().autoDismantle = ev.target.value;
  });

  el.btnAddStr.addEventListener('click', () => {
    allocateAttribute(getState(), 'str');
    sync();
  });
  el.btnAddDex.addEventListener('click', () => {
    allocateAttribute(getState(), 'dex');
    sync();
  });
  el.btnAddInt.addEventListener('click', () => {
    allocateAttribute(getState(), 'int');
    sync();
  });

  el.btnSaveNow.addEventListener('click', () => {
    onSave();
    el.saveStatus.textContent = 'Progresso salvo!';
    setTimeout(() => {
      if (el.saveStatus) el.saveStatus.textContent = 'Save automático ativo';
    }, 2000);
  });
  el.btnResetSave.addEventListener('click', () => {
    el.resetConfirmRow.hidden = false;
  });
  el.btnResetCancel.addEventListener('click', () => {
    el.resetConfirmRow.hidden = true;
  });
  el.btnResetConfirm.addEventListener('click', () => {
    el.resetConfirmRow.hidden = true;
    onReset();
    sync();
  });

  function renderGemsPanel(state, stats) {
    el.gemsSkillList.innerHTML = '';
    for (const skill of SKILLS) {
      const sockets = state.skillSockets[skill.id];
      const eff = getEffectiveSkill(skill, sockets, stats);
      const tags = [];
      if (skill.id === 'spark') tags.push(`${eff.projectiles} projéteis`);
      if (skill.id === 'cleave') tags.push(`até ${eff.maxTargets} alvos`);
      if (skill.id === 'rolling_slam') tags.push(`Raio ${eff.radius}`);
      if (eff.hasFire) tags.push('Fogo + Queimadura');
      if (eff.leechPct > 0) tags.push(`${Math.round(eff.leechPct * 100)}% Roubo Vida`);
      if (eff.cooldown > 0) tags.push(`${eff.cooldown}s recarga`);

      const card = document.createElement('div');
      card.className = 'gem-config-card';

      const head = document.createElement('div');
      head.className = 'gem-config-head';
      head.innerHTML = `
        <img src="${icons[skill.iconKey]?.url || ''}" alt="" class="skill-px-icon" />
        <div class="gem-config-title-wrap">
          <strong>${skill.name}</strong>
          <span>${tags.join(' · ')}</span>
        </div>
      `;
      card.appendChild(head);

      const sockRow = document.createElement('div');
      sockRow.className = 'gem-sockets-row';
      for (let idx = 0; idx < skill.supportSlots; idx++) {
        const sid = sockets[idx];
        const gem = sid ? SUPPORT_MAP[sid] : null;
        const isTarget = activeSocketTarget.skillId === skill.id && activeSocketTarget.slotIndex === idx;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = `gem-socket-${skill.id}-${idx}`;
        btn.className = `gem-socket-btn ${isTarget ? 'is-selected' : ''} ${gem ? 'is-filled' : ''}`;
        if (gem) {
          btn.style.borderColor = gem.color;
          btn.innerHTML = `<span class="gem-dot" style="background:${gem.color}"></span><span>${gem.shortName}</span>`;
        } else {
          btn.innerHTML = `<span class="gem-dot-empty"></span><span>Encaixe ${idx + 1}</span>`;
        }
        btn.addEventListener('click', () => {
          activeSocketTarget = { skillId: skill.id, slotIndex: idx };
          sync();
        });
        sockRow.appendChild(btn);

        if (gem) {
          const clr = document.createElement('button');
          clr.type = 'button';
          clr.className = 'gem-clear-btn';
          clr.title = `Remover ${gem.name}`;
          clr.textContent = '×';
          clr.addEventListener('click', () => {
            socketSupportGem(state, skill.id, idx, null);
            sync();
          });
          sockRow.appendChild(clr);
        }
      }
      card.appendChild(sockRow);
      el.gemsSkillList.appendChild(card);
    }

    el.supportStash.innerHTML = '';
    for (const gem of SUPPORT_GEMS) {
      const owned = state.ownedSupports.includes(gem.id);
      const targetSockets = state.skillSockets[activeSocketTarget.skillId] || [];
      const alreadyInSkill = targetSockets.some(
        (id, idx) => id === gem.id && idx !== activeSocketTarget.slotIndex
      );

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `btn-stash-gem-${gem.id}`;
      btn.className = `support-stash-item ${owned ? '' : 'is-locked'}`;
      btn.disabled = !owned || alreadyInSkill;
      btn.innerHTML = `
        <div class="support-stash-top">
          <span class="gem-dot" style="background:${gem.color}"></span>
          <strong>${gem.name}</strong>
          <span class="support-badge">${owned ? (alreadyInSkill ? 'Já na skill' : 'Encaixar') : 'Drop Raro/Chefe'}</span>
        </div>
        <p>${gem.description}</p>
      `;
      btn.addEventListener('click', () => {
        socketSupportGem(state, activeSocketTarget.skillId, activeSocketTarget.slotIndex, gem.id);
        sync();
      });
      el.supportStash.appendChild(btn);
    }
  }

  function renderItemsPanel(state) {
    // 1. Equipped slots
    el.equippedSlots.innerHTML = '';
    for (const slot of EQUIP_SLOTS) {
      const item = state.equipment[slot];
      const isSelected = item && state.selectedItemId === item.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `equip-slot-${slot}`;
      btn.className = `equip-slot-card rarity-${item ? item.rarity : 'empty'} ${isSelected ? 'is-selected' : ''}`;
      if (item) {
        btn.innerHTML = `
          <img src="${icons[item.icon]?.url || ''}" alt="" class="item-px-icon" />
          <div class="equip-slot-meta">
            <span class="equip-slot-label">${SLOT_LABELS[slot]}</span>
            <strong class="rarity-text-${item.rarity}">${item.name}</strong>
          </div>
        `;
        btn.addEventListener('click', () => {
          state.selectedItemId = item.id;
          craftFeedback = '';
          sync();
        });
      } else {
        btn.innerHTML = `
          <span class="equip-empty-box"></span>
          <div class="equip-slot-meta">
            <span class="equip-slot-label">${SLOT_LABELS[slot]}</span>
            <span class="equip-empty-text">Vazio</span>
          </div>
        `;
      }
      el.equippedSlots.appendChild(btn);
    }

    // 2. Selected item + Orb Crafting Bench
    const found = findItemById(state, state.selectedItemId);
    const sel = found ? found.item : state.equipment.weapon;
    if (sel && state.selectedItemId !== sel.id) {
      state.selectedItemId = sel.id;
    }

    el.craftingBench.innerHTML = '';
    if (sel) {
      const tooltip = document.createElement('div');
      tooltip.className = `item-tooltip rarity-${sel.rarity}`;
      const affixesHtml =
        sel.affixes.length > 0
          ? sel.affixes.map((a) => `<li>${a.label}</li>`).join('')
          : '<li class="muted-affix">Sem afixos mágicos (use Orb da Transmutação)</li>';
      tooltip.innerHTML = `
        <div class="item-tooltip-head">
          <img src="${icons[sel.icon]?.url || ''}" alt="" class="item-px-icon" />
          <div>
            <div class="item-tooltip-name rarity-text-${sel.rarity}">${sel.name}</div>
            <div class="item-tooltip-sub">${SLOT_LABELS[sel.slot]} · Tier ${sel.tier} · ${found?.location === 'equipped' ? 'Equipado' : 'Mochila'}</div>
          </div>
        </div>
        <div class="item-implicit">${sel.implicit.label}</div>
        <ul class="item-affixes">${affixesHtml}</ul>
      `;
      el.craftingBench.appendChild(tooltip);
    }

    const orbRow = document.createElement('div');
    orbRow.className = 'orb-bench-row';
    for (const orbId of ['transmutation', 'regal', 'chaos']) {
      const orb = ORBS[orbId];
      const count = state.orbs[orbId] || 0;
      const validRarity =
        sel &&
        ((orbId === 'transmutation' && sel.rarity === 'normal') ||
          (orbId === 'regal' && sel.rarity === 'magic') ||
          (orbId === 'chaos' && sel.rarity === 'rare'));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `btn-orb-${orbId}`;
      btn.className = 'orb-craft-btn';
      btn.disabled = count <= 0 || !validRarity;
      btn.title = orb.description;
      btn.innerHTML = `
        <img src="${icons[orbId]?.url || ''}" alt="" class="item-px-icon" />
        <span class="orb-craft-name" style="color:${orb.color}">${orb.shortName}</span>
        <span class="orb-craft-count">×${count}</span>
      `;
      btn.addEventListener('click', () => {
        const res = craftItemWithOrb(state, sel.id, orbId);
        craftFeedback = res.message;
        sync();
      });
      orbRow.appendChild(btn);
    }
    el.craftingBench.appendChild(orbRow);

    if (craftFeedback) {
      const fb = document.createElement('div');
      fb.className = 'craft-feedback';
      fb.textContent = craftFeedback;
      el.craftingBench.appendChild(fb);
    }

    // 3. Inventory list
    el.selectAutoDismantle.value = state.autoDismantle;
    el.inventoryList.innerHTML = '';
    if (state.inventory.length === 0) {
      el.inventoryList.innerHTML =
        '<div class="inv-empty">Mochila vazia. Itens dropam de inimigos Mágicos, Raros e Chefes.</div>';
      return;
    }

    for (const item of state.inventory) {
      const row = document.createElement('div');
      row.className = `inv-row rarity-${item.rarity} ${state.selectedItemId === item.id ? 'is-selected' : ''}`;
      row.innerHTML = `
        <div class="inv-row-info">
          <img src="${icons[item.icon]?.url || ''}" alt="" class="item-px-icon" />
          <div>
            <div class="inv-name rarity-text-${item.rarity}">${item.name}</div>
            <div class="inv-sub">${SLOT_LABELS[item.slot]} · ${item.implicit.label}${item.affixes.length ? ` · ${item.affixes.length} afixos` : ''}</div>
          </div>
        </div>
        <div class="inv-actions">
          <button type="button" class="btn-mini" data-act="select">Forjar</button>
          <button type="button" class="btn-mini" data-act="equip">Equipar</button>
          <button type="button" class="btn-mini btn-mini-danger" data-act="dismantle" title="Desmontar">×</button>
        </div>
      `;
      row.querySelector('[data-act="select"]').addEventListener('click', () => {
        state.selectedItemId = item.id;
        craftFeedback = '';
        sync();
      });
      row.querySelector('[data-act="equip"]').addEventListener('click', () => {
        equipItem(state, item.id);
        sync();
      });
      row.querySelector('[data-act="dismantle"]').addEventListener('click', () => {
        dismantleItem(state, item.id);
        sync();
      });
      el.inventoryList.appendChild(row);
    }
  }

  function renderPassivesPanel(state, stats) {
    const svgNS = 'http://www.w3.org/2000/svg';
    el.passiveTreeSvg.innerHTML = '';

    // Edges
    for (const [aId, bId] of PASSIVE_EDGES) {
      const a = PASSIVE_MAP[aId];
      const b = PASSIVE_MAP[bId];
      const bothAlloc = state.allocatedPassives.includes(aId) && state.allocatedPassives.includes(bId);
      const oneAlloc = state.allocatedPassives.includes(aId) || state.allocatedPassives.includes(bId);
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x);
      line.setAttribute('y2', b.y);
      line.setAttribute(
        'stroke',
        bothAlloc ? '#eab308' : oneAlloc && state.hero.unspentPoints > 0 ? '#78613a' : '#352f2c'
      );
      line.setAttribute('stroke-width', bothAlloc ? '2.8' : '1.6');
      el.passiveTreeSvg.appendChild(line);
    }

    // Nodes
    const branchColor = { core: '#eab308', str: '#ef4444', dex: '#22c55e', int: '#38bdf8' };
    for (const node of PASSIVE_NODES) {
      const alloc = state.allocatedPassives.includes(node.id);
      const canAlloc = state.hero.unspentPoints > 0 && canAllocatePassive(state.allocatedPassives, node.id);
      const selected = selectedPassiveId === node.id;

      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('data-node-id', node.id);
      g.style.cursor = 'pointer';

      const r = node.kind === 'keystone' ? 12 : node.kind === 'notable' ? 10 : node.kind === 'origin' ? 11 : 7.5;
      let shape;
      if (node.kind === 'notable') {
        shape = document.createElementNS(svgNS, 'polygon');
        shape.setAttribute(
          'points',
          `${node.x},${node.y - r} ${node.x + r},${node.y} ${node.x},${node.y + r} ${node.x - r},${node.y}`
        );
      } else if (node.kind === 'keystone') {
        shape = document.createElementNS(svgNS, 'polygon');
        const pts = [];
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          pts.push(`${(node.x + Math.cos(ang) * r).toFixed(1)},${(node.y + Math.sin(ang) * r).toFixed(1)}`);
        }
        shape.setAttribute('points', pts.join(' '));
      } else {
        shape = document.createElementNS(svgNS, 'circle');
        shape.setAttribute('cx', node.x);
        shape.setAttribute('cy', node.y);
        shape.setAttribute('r', r);
      }

      shape.setAttribute('fill', alloc ? branchColor[node.branch] : canAlloc ? '#2c251c' : '#17151b');
      shape.setAttribute(
        'stroke',
        selected ? '#ffffff' : alloc ? '#fef08a' : canAlloc ? '#eab308' : '#574c41'
      );
      shape.setAttribute('stroke-width', selected || canAlloc ? '2' : '1.4');
      g.appendChild(shape);

      if (node.kind === 'keystone') {
        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('x', node.x);
        lbl.setAttribute('y', node.y + 1);
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('dominant-baseline', 'middle');
        lbl.setAttribute('font-size', '9');
        lbl.setAttribute('font-weight', 'bold');
        lbl.setAttribute('fill', alloc ? '#09090b' : '#e6dcc8');
        lbl.textContent = '★';
        g.appendChild(lbl);
      }

      g.addEventListener('click', () => {
        selectedPassiveId = node.id;
        sync();
      });
      el.passiveTreeSvg.appendChild(g);
    }

    // Selected node details card
    const node = PASSIVE_MAP[selectedPassiveId] || PASSIVE_NODES[0];
    const isAlloc = state.allocatedPassives.includes(node.id);
    const canAlloc = state.hero.unspentPoints > 0 && canAllocatePassive(state.allocatedPassives, node.id);

    el.passiveDetail.innerHTML = `
      <div class="passive-detail-top">
        <strong>${node.name}</strong>
        <span class="passive-state">${isAlloc ? 'Alocado' : canAlloc ? 'Disponível' : 'Bloqueado'}</span>
      </div>
      <p>${node.summary}</p>
      ${
        canAlloc
          ? '<button type="button" id="btn-allocate-passive" class="btn btn-gold">Alocar Nó (1 Ponto)</button>'
          : ''
      }
    `;
    const allocBtn = el.passiveDetail.querySelector('#btn-allocate-passive');
    if (allocBtn) {
      allocBtn.addEventListener('click', () => {
        allocatePassiveNode(state, node.id);
        sync();
      });
    }

    el.heroLevelBadge.textContent = `Exilado · Nível ${state.hero.level}`;
    el.unspentPointsBadge.textContent =
      state.hero.unspentPoints > 0
        ? `${state.hero.unspentPoints} ponto(s) livre(s)`
        : '0 pontos livres';
    el.unspentPointsBadge.classList.toggle('has-points', state.hero.unspentPoints > 0);

    el.attrStr.textContent = String(stats.str);
    el.attrDex.textContent = String(stats.dex);
    el.attrInt.textContent = String(stats.int);
    const hasPts = state.hero.unspentPoints > 0;
    el.btnAddStr.disabled = !hasPts;
    el.btnAddDex.disabled = !hasPts;
    el.btnAddInt.disabled = !hasPts;

    el.statsGrid.innerHTML = `
      <div class="stat-row"><span>Dano Base</span><strong>${stats.baseDamage}</strong></div>
      <div class="stat-row"><span>% Físico / Elem</span><strong>+${stats.increasedPhys}% / +${stats.increasedElem}%</strong></div>
      <div class="stat-row"><span>Vel. de Ataque</span><strong>${stats.attackSpeed}/s</strong></div>
      <div class="stat-row"><span>Chance Crítica</span><strong>${stats.keystones.resolute ? '0% (Resoluta)' : `${stats.critChance}%`}</strong></div>
      <div class="stat-row"><span>Armadura</span><strong>${stats.armor}</strong></div>
      <div class="stat-row"><span>Evasão</span><strong>${stats.evasion}</strong></div>
      <div class="stat-row"><span>Regen V/M</span><strong>${stats.lifeRegen}/${stats.manaRegen}</strong></div>
      <div class="stat-row"><span>Raridade</span><strong>+${stats.itemRarity + (state.corruptedWaystone ? Math.round(WAYSTONE_CORRUPTED.rarityBonus * 100) : 0)}%</strong></div>
    `;
  }

  let lastSlowSig = '';
  let lastLogSig = '';

  function sync(forceSlow = false) {
    const state = getState();
    const stats = getHeroStats(state);
    const zone = ZONES[state.zoneIndex];
    const nextXp = xpForNextLevel(state.hero.level);

    // Topbar
    el.zoneBadge.textContent = zone.name;
    el.waveBadge.textContent = state.isBossWave
      ? 'CHEFE DA ZONA'
      : `Onda ${state.wave}/${zone.wavesBeforeBoss}`;
    el.waveBadge.classList.toggle('is-boss', state.isBossWave);
    el.dpsValue.textContent = `${getCurrentDps(state)} DPS`;
    el.goldValue.textContent = `${state.hero.gold} Ouro`;
    el.killsValue.textContent = `${state.hero.kills} Abates`;

    const focused = state.enemies.find(e => e.id === state.focusId && e.hp>0);
    document.getElementById('combat-mode').textContent = state.paused ? 'Pausado' : focused ? 'Foco · '+focused.name : 'Combate automático';
    document.getElementById('roll').textContent = state.dodgeCooldown>0 ? 'Esquiva '+state.dodgeCooldown.toFixed(1)+'s' : 'Esquiva pronta';
    document.getElementById('goal').textContent = state.isBossWave ? 'Derrote o chefe da zona' : 'Elimine os inimigos da onda '+state.wave+' de '+zone.wavesBeforeBoss;
    const progress = document.getElementById('progress');
    const marker = zone.id+':'+state.wave+':'+state.isBossWave;
    if (progress.dataset.marker !== marker) {
      progress.dataset.marker = marker;
      progress.innerHTML = Array.from({length:zone.wavesBeforeBoss+1}, (_,i) =>
        '<i class="'+(i < (state.isBossWave ? zone.wavesBeforeBoss : state.wave-1) ? 'done' : i === (state.isBossWave ? zone.wavesBeforeBoss : state.wave-1) ? 'now' : '')+'"></i>').join('');
    }
    // Orbs & XP
    const hpPct = Math.max(0, Math.min(100, (state.hero.hp / stats.maxLife) * 100));
    const manaPct = Math.max(0, Math.min(100, (state.hero.mana / stats.maxMana) * 100));
    el.orbLifeFill.style.height = `${hpPct.toFixed(1)}%`;
    el.orbLifeText.textContent = `${Math.ceil(state.hero.hp)}/${stats.maxLife}`;
    el.orbManaFill.style.height = `${manaPct.toFixed(1)}%`;
    el.orbManaText.textContent = `${Math.floor(state.hero.mana)}/${stats.maxMana}`;

    const xpPct = Math.max(0, Math.min(100, (state.hero.xp / nextXp) * 100));
    el.xpFill.style.width = `${xpPct.toFixed(1)}%`;
    el.xpText.textContent = `Nível ${state.hero.level} · ${state.hero.xp}/${nextXp} XP (${xpPct.toFixed(0)}%)`;

    // Flask
    el.flaskFill.style.height = `${((state.flask.charges / LIFE_FLASK.maxCharges) * 100).toFixed(0)}%`;
    el.flaskCharges.textContent = `${state.flask.charges}/${LIFE_FLASK.maxCharges}`;
    el.btnFlask.disabled = state.flask.charges < LIFE_FLASK.costPerUse || state.respawnTimer > 0;
    el.chkAutoFlask.checked = state.autoFlask;

    // Action Bar Skills & Socket Pips
    for (const skill of SKILLS) {
      const sState = state.skillStates[skill.id];
      const ref = skillRefs[skill.id];
      const sockets = state.skillSockets[skill.id];
      const eff = getEffectiveSkill(skill, sockets, stats);
      const maxCd = eff.cooldown || 1 / (stats.attackSpeed * (1 + (eff.incSpeed || 0) / 100));
      const curCd = skill.id === 'cleave' ? state.attackTimer : sState.cd;

      ref.cdOverlay.style.height = `${maxCd > 0 ? Math.max(0, Math.min(100, (curCd / maxCd) * 100)).toFixed(0) : 0}%`;
      ref.costLabel.textContent = eff.manaCost > 0 ? `${eff.manaCost} Mana` : 'Básico';
      ref.castBtn.classList.toggle('no-mana', state.hero.mana < eff.manaCost);
      if (skill.id !== 'cleave') {
        ref.autoBtn.classList.toggle('is-on', sState.enabled);
        ref.autoBtn.textContent = sState.enabled ? 'Auto: ON' : 'Auto: OFF';
      }

      const socketNames = [];
      for (let i = 0; i < ref.pipEls.length; i++) {
        const sid = sockets[i];
        const gem = sid ? SUPPORT_MAP[sid] : null;
        if (gem) {
          ref.pipEls[i].style.backgroundColor = gem.color;
          ref.pipEls[i].style.borderStyle = 'solid';
          ref.pipEls[i].style.borderColor = '#e7dcc8';
          socketNames.push(gem.name);
        } else {
          ref.pipEls[i].style.backgroundColor = '#0e0d11';
          ref.pipEls[i].style.borderStyle = 'dashed';
          ref.pipEls[i].style.borderColor = '#7e6948';
        }
      }
      ref.socketsWrap.title =
        socketNames.length > 0
          ? `Suportes: ${socketNames.join(' + ')}`
          : 'Encaixes de Gema de Suporte (configure na aba Gemas)';
    }

    // Controls
    el.btnSpeed.textContent = `Velocidade: ${state.speed}×`;
    el.btnSpeed.classList.toggle('is-active', state.speed === 2);
    el.btnPause.textContent = state.paused ? 'Continuar' : 'Pausar';
    el.btnPause.classList.toggle('is-paused', state.paused);
    el.chkAutoAdvance.checked = state.autoAdvance;
    el.btnSummonBoss.disabled = state.isBossWave || state.respawnTimer > 0;
    el.btnWaystone.textContent = state.corruptedWaystone
      ? 'Pedra de Caminho: Corrompida (+35% XP / +60% Raridade)'
      : 'Pedra de Caminho: Normal (Clique para Corromper)';
    el.btnWaystone.classList.toggle('is-corrupted', state.corruptedWaystone);

    for (const item of zoneButtons) {
      const unlocked = state.unlockedZones.includes(item.idx);
      const current = state.zoneIndex === item.idx;
      item.card.disabled = !unlocked;
      item.card.classList.toggle('is-current', current);
      item.card.classList.toggle('is-locked', !unlocked);
      item.statusEl.textContent = current ? 'Ativa' : unlocked ? 'Liberada' : 'Bloqueada';
    }

    // Only rebuild heavy interactive panels when state signature changes (so clicks aren't stomped)
    const slowSig = [
      state.hero.level,
      state.hero.unspentPoints,
      state.hero.attrs.str,
      state.hero.attrs.dex,
      state.hero.attrs.int,
      state.selectedItemId,
      state.corruptedWaystone,
      state.autoDismantle,
      state.inventory.length,
      state.inventory[0]?.id || '',
      state.orbs.transmutation,
      state.orbs.regal,
      state.orbs.chaos,
      state.ownedSupports.length,
      JSON.stringify(state.skillSockets),
      JSON.stringify(state.equipment),
      state.allocatedPassives.join(','),
      `${activeSocketTarget.skillId}:${activeSocketTarget.slotIndex}`,
      selectedPassiveId,
      craftFeedback,
    ].join('|');

    if (forceSlow || slowSig !== lastSlowSig) {
      lastSlowSig = slowSig;
      renderGemsPanel(state, stats);
      renderItemsPanel(state);
      renderPassivesPanel(state, stats);
    }

    const logSig = state.combatLog.length
      ? `${state.combatLog.length}:${state.combatLog[0].time}:${state.combatLog[0].text}`
      : '';
    if (logSig !== lastLogSig) {
      lastLogSig = logSig;
      el.combatLogList.innerHTML = state.combatLog
        .slice(0, 14)
        .map(
          (entry) =>
            `<li class="log-entry tone-${entry.tone}"><span class="log-time">[${entry.time}]</span> ${entry.text}</li>`
        )
        .join('');
    }
  }

  return { sync };
}