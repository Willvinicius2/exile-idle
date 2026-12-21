import { actor, backdrop } from './illustrations.js';
import { ARENA, ZONES } from '../data/zones.js';
import { createSpriteAtlas, createPropAtlas, createIconAtlas, bakeZoneFloor } from './sprites.js';

export function createRenderer(canvas) {
  canvas.width = ARENA.width * 3;
  canvas.height = ARENA.height * 3;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(3,0,0,3,0,0);

  const atlas = createSpriteAtlas();
  const props = createPropAtlas();
  const icons = createIconAtlas();
  const floorCache = new Map();

  function getFloor(theme) {
    if (!floorCache.has(theme)) {
      floorCache.set(theme, bakeZoneFloor(theme, ARENA.width, ARENA.height));
    }
    return floorCache.get(theme);
  }

  function drawOutlinedText(text, x, y, color, size = 8) {
    ctx.font = `bold ${size}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const rx = Math.round(x);
    const ry = Math.round(y);
    ctx.fillStyle = '#09090b';
    ctx.fillText(text, rx - 1, ry);
    ctx.fillText(text, rx + 1, ry);
    ctx.fillText(text, rx, ry - 1);
    ctx.fillText(text, rx, ry + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, rx, ry);
  }

  function render(state) {
    const zone = ZONES[state.zoneIndex];
    ctx.imageSmoothingEnabled = true;
    ctx.save();

    if (state.shake > 0.2) {
      const sx = Math.round((Math.random() - 0.5) * state.shake * 2);
      const sy = Math.round((Math.random() - 0.5) * state.shake * 2);
      ctx.translate(sx, sy);
    }

    // 1. Baked 2.5D Gothic Floor & Walls
    const painted = backdrop(ctx,state.zoneIndex);
    if (!painted) ctx.drawImage(getFloor(zone.theme), 0, 0);

    // 2. Persistent Ground Decals (Blood, Rot, Slam Cracks)
    for (let i = 0; i < state.decals.length; i++) {
      const dec = state.decals[i];
      const alpha = Math.min(0.65, (dec.life / dec.maxLife) * 0.75);
      ctx.save();
      ctx.globalAlpha = alpha;
      const rx = Math.round(dec.x);
      const ry = Math.round(dec.y);
      if (dec.kind === 'slam_crack') {
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rx, ry, dec.radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(20, 15, 12, 0.55)';
        ctx.fillRect(rx - 5, ry - 2, 10, 4);
      } else {
        ctx.fillStyle = dec.kind === 'rot' ? '#365314' : '#7f1d1d';
        ctx.fillRect(rx - 4, ry - 2, 8, 4);
        ctx.fillRect(rx - 2, ry - 3, 5, 6);
        ctx.fillRect(rx + 4, ry, 2, 2);
      }
      ctx.restore();
    }

    // 3. Boss AoE Telegraphs
    for (let i = 0; i < state.telegraphs.length; i++) {
      const t = state.telegraphs[i];
      const progress = Math.min(1, t.elapsed / t.duration);
      ctx.save();
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(t.x, t.y, Math.max(2, t.radius * progress), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.28)';
      ctx.fill();
      ctx.restore();
    }

    // 4. Dodge Ghosts
    for (let i = 0; i < state.dodgeGhosts.length; i++) {
      const g = state.dodgeGhosts[i];
      const frame = atlas.hero[0];
      const sprite = g.facing < 0 ? frame.flipped : frame.normal;
      ctx.save();
      ctx.globalAlpha = (g.life / g.maxLife) * 0.45;
      if (!actor(ctx,g,"hero",false,true)) ctx.drawImage(sprite, Math.round(g.x - frame.w / 2), Math.round(g.y - frame.h + 4));
      ctx.restore();
    }

    // 5. Y-Sorted World Layer (Braziers + Zone Props + Hero + Enemies)
    const braziers = [
      { kind: 'brazier', x: 38, y: 50 },
      { kind: 'brazier', x: ARENA.width - 38, y: 50 },
      { kind: 'brazier', x: 38, y: ARENA.height - 26 },
      { kind: 'brazier', x: ARENA.width - 38, y: ARENA.height - 26 },
    ];

    const worldItems = [];
    for (let i = 0; !painted && i < braziers.length; i++) {
      worldItems.push({ kind: 'brazier', idx: i, x: braziers[i].x, y: braziers[i].y });
    }
    for (const pr of painted ? [] : zone.props || []) {
      worldItems.push({ kind: 'prop', propKind: pr.kind, x: pr.x, y: pr.y });
    }
    if (state.respawnTimer <= 0) {
      worldItems.push({ kind: 'hero', y: state.hero.y });
    }
    for (const e of state.enemies) {
      worldItems.push({ kind: 'enemy', enemy: e, y: e.y });
    }
    worldItems.sort((a, b) => a.y - b.y);

    const flicker = Math.sin(state.elapsed * 11) * 0.5 + Math.cos(state.elapsed * 17) * 0.5;

    for (let i = 0; i < worldItems.length; i++) {
      const item = worldItems[i];
      if (item.kind === 'brazier') {
        const bx = item.x;
        const by = item.y;
        const sprite = props.brazier;
        ctx.drawImage(sprite, Math.round(bx - sprite.width / 2), Math.round(by - sprite.height + 2));

        // Animated pixel flame + firelight halo
        const fy = Math.round(by - 12 - (Math.sin(state.elapsed * 14 + item.idx) > 0 ? 1 : 0));
        ctx.fillStyle = zone.theme === 'grelwood' ? '#65a30d' : '#ea580c';
        ctx.fillRect(bx - 2, fy - 2, 4, 4);
        ctx.fillStyle = zone.theme === 'grelwood' ? '#bef264' : '#fde047';
        ctx.fillRect(bx - 1, fy - 1, 2, 2);

        const rad = 28 + flicker * 3;
        const g = ctx.createRadialGradient(bx, by - 10, 2, bx, by - 10, rad);
        g.addColorStop(
          0,
          zone.theme === 'grelwood' ? 'rgba(132, 204, 22, 0.22)' : 'rgba(251, 146, 60, 0.25)'
        );
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by - 10, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'prop') {
        const sprite = props[item.propKind];
        if (sprite) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(Math.round(item.x - sprite.width * 0.38), Math.round(item.y - 1), Math.round(sprite.width * 0.76), 3);
          ctx.drawImage(sprite, Math.round(item.x - sprite.width / 2), Math.round(item.y - sprite.height + 2));
        }
      } else if (item.kind === 'hero') {
        const h = state.hero;
        if (actor(ctx,h,"hero")) continue;
        const frames = atlas.hero;
        const fIdx = h.attackSwingTimer > 0 ? 4 : Math.floor(h.animPhase) % 4;
        const f = frames[fIdx];

        // Ground shadow stays pinned to floor while Hero leaps in Z
        ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        ctx.fillRect(Math.round(h.x - 6), Math.round(h.y + 1), 12, 3);

        const img =
          h.hitFlash > 0
            ? h.facing < 0
              ? f.flashFlipped
              : f.flash
            : h.facing < 0
              ? f.flipped
              : f.normal;
        ctx.drawImage(img, Math.round(h.x - f.w / 2), Math.round(h.y - f.h + 4 - h.z));
      } else if (item.kind === 'enemy') {
        const e = item.enemy;
        const frames = atlas[e.sprite] || atlas.walker;
        const f = frames[Math.floor(e.animPhase) % frames.length];
        const rx = Math.round(e.x - f.w / 2);
        const ry = Math.round(e.y - (e.isBoss ? 44 : 25));

        if (e.spawnTimer > 0) {
          ctx.save();
          ctx.strokeStyle = e.rarity === 'rare' ? '#facc15' : e.rarity === 'magic' ? '#60a5fa' : '#d97706';
          ctx.globalAlpha = e.spawnTimer / 0.35;
          ctx.beginPath();
          ctx.arc(e.x, e.y, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        // Elite Magic / Rare aura ring
        if (e.rarity === 'magic' || e.rarity === 'rare') {
          ctx.save();
          ctx.strokeStyle = e.rarity === 'rare' ? 'rgba(250, 204, 21, 0.72)' : 'rgba(96, 165, 250, 0.65)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 1, e.radius + 3, 4.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        if (!actor(ctx,e,e.sprite,state.focusId===e.id)) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(
          Math.round(e.x - (e.isBoss ? 10 : 6)),
          Math.round(e.y + 1),
          e.isBoss ? 20 : 12,
          3
        );

        const img =
          e.hitFlash > 0
            ? e.facing < 0
              ? f.flashFlipped
              : f.flash
            : e.facing < 0
              ? f.flipped
              : f.normal;
        ctx.drawImage(img, rx, e.y - f.h + 4);
        }

        // Ignite burning flame pixels
        if (e.igniteTimer > 0) {
          const fy = ry + 3 + (Math.sin(state.elapsed * 18 + e.id) > 0 ? -1 : 0);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(Math.round(e.x - 2), fy, 4, 3);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(Math.round(e.x - 1), fy, 2, 2);
        }

        if (e.stunTimer > 0) {
          ctx.fillStyle = '#facc15';
          const sx = Math.round(e.x + Math.sin(state.elapsed * 14) * 5);
          ctx.fillRect(sx - 1, ry - 3, 2, 2);
        }

        if (!e.isBoss && (e.hp < e.maxHp || e.rarity !== 'normal')) {
          const bw = e.rarity === 'rare' ? 18 : 14;
          const bx = Math.round(e.x - bw / 2);
          const by = ry - 4;
          ctx.fillStyle = '#09090b';
          ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
          ctx.fillStyle = '#450a0a';
          ctx.fillRect(bx, by, bw, 2);
          ctx.fillStyle = e.rarity === 'rare' ? '#facc15' : e.rarity === 'magic' ? '#60a5fa' : '#ef4444';
          ctx.fillRect(bx, by, Math.max(1, Math.round((e.hp / e.maxHp) * bw)), 2);
        }
      }
    }

    // 6. Visceral Skill & Combat VFX
    for (let i = 0; i < state.vfx.length; i++) {
      const v = state.vfx[i];
      const alpha = Math.max(0, v.life / v.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (v.type === 'cleave') {
        ctx.strokeStyle = v.hasFire ? '#f97316' : '#f8fafc';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 4, v.radius * 0.78, v.angle - 1.05, v.angle + 1.05);
        ctx.stroke();
        ctx.strokeStyle = v.hasFire ? '#fef08a' : '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 4, v.radius * 0.66, v.angle - 0.9, v.angle + 0.9);
        ctx.stroke();
      } else if (v.type === 'slam') {
        const r = v.radius * (1 - alpha * 0.5);
        ctx.strokeStyle = v.hasFire ? '#f97316' : '#ef4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = v.hasFire ? 'rgba(249, 115, 22, 0.2)' : 'rgba(239, 68, 68, 0.16)';
        ctx.fill();
      } else if (v.type === 'boss_aoe') {
        ctx.strokeStyle = v.color || '#dc2626';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.type === 'flask') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 4, 10 + (1 - alpha) * 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.type === 'levelup') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
        ctx.fillRect(Math.round(v.x - 9), 0, 18, Math.round(v.y + 4));
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 2, 12 + (1 - alpha) * 16, 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.type === 'enemy_bite') {
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(v.x - 4, v.y - 4);
        ctx.lineTo(v.x + 4, v.y + 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Projectiles (Jagged Spark Lightning, Oriented Arrows, Fire Embers)
    for (let i = 0; i < state.projectiles.length; i++) {
      const p = state.projectiles[i];
      if (p.type === 'spark' && p.trail && p.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = p.hasFire ? '#f97316' : '#0284c7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let k = 1; k < p.trail.length; k++) {
          const jitter = (k % 2 === 0 ? 1 : -1) * 1.8;
          ctx.lineTo(p.trail[k].x + jitter, p.trail[k].y - jitter);
        }
        ctx.stroke();
        ctx.strokeStyle = p.hasFire ? '#fef08a' : '#e0f2fe';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      } else if (p.type === 'ember') {
        const rx = Math.round(p.x);
        const ry = Math.round(p.y);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(rx - 2, ry - 2, 5, 5);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(rx - 1, ry - 1, 3, 3);
      } else {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = '#a8a29e';
        ctx.fillRect(-4, -1, 7, 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(2, -1, 2, 2);
        ctx.restore();
      }
    }

    // 8. Loot Motes & Particles
    for (const m of state.lootMotes) {
      ctx.fillStyle = m.color;
      ctx.fillRect(Math.round(m.x) - 1, Math.round(m.y) - 1, 2, 2);
    }
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }

    // 9. Physical Ground Loot Drops with PoE Light Beams & Labels
    for (let i = 0; i < state.groundDrops.length; i++) {
      const d = state.groundDrops[i];
      const dx = Math.round(d.x);
      const dy = Math.round(d.y - d.z);

      if (d.beamColor) {
        ctx.fillStyle = d.beamColor;
        ctx.fillRect(dx - 2, dy - 38, 4, 38);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(dx - 1, dy - 38, 2, 38);
      }

      // Tiny item/orb icon on floor
      const iconKey =
        d.kind === 'orb'
          ? d.payload.orbId
          : d.kind === 'support'
            ? 'spark'
            : d.payload.item?.icon || 'sword';
      const iconObj = icons[iconKey];
      if (iconObj?.canvas) {
        ctx.drawImage(iconObj.canvas, dx - 6, dy - 8, 12, 12);
      } else {
        ctx.fillStyle = d.color;
        ctx.fillRect(dx - 2, dy - 2, 4, 4);
      }

      // PoE-style floor label pill (drawn once bounce finishes or close to rest)
      if (d.z <= 2) {
        ctx.font = 'bold 7px monospace';
        const tw = Math.min(92, Math.max(32, ctx.measureText(d.label).width + 8));
        const lx = Math.round(dx - tw / 2);
        const ly = Math.round(dy - 19);
        ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
        ctx.fillRect(lx, ly, tw, 10);
        ctx.strokeStyle = d.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, tw, 10);
        ctx.fillStyle = d.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.label.slice(0, 17), dx, ly + 5);
      }
    }

    // 10. Zone Weather Overlay + Corner Vignette
    for (let i = 0; i < state.ambientParticles.length; i++) {
      const ap = state.ambientParticles[i];
      if (ap.kind === 'rain') {
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ap.x, ap.y);
        ctx.lineTo(ap.x - 2, ap.y + 6);
        ctx.stroke();
      } else if (ap.kind === 'spores') {
        ctx.fillStyle = 'rgba(163, 230, 53, 0.45)';
        ctx.fillRect(Math.round(ap.x), Math.round(ap.y), 2, 2);
      } else {
        ctx.fillStyle = 'rgba(251, 146, 60, 0.5)';
        ctx.fillRect(Math.round(ap.x), Math.round(ap.y), 1, 1);
      }
    }

    // Subtle dark atmospheric corner vignette
    const vig = ctx.createRadialGradient(
      ARENA.width / 2,
      ARENA.height / 2,
      ARENA.width * 0.34,
      ARENA.width / 2,
      ARENA.height / 2,
      ARENA.width * 0.62
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(5, 4, 8, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, ARENA.width, ARENA.height);

    // 11. Floating Damage Numbers
    for (let i = 0; i < state.floatingTexts.length; i++) {
      const f = state.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      drawOutlinedText(f.text, f.x, f.y, f.color, f.scale > 1.1 ? 9 : 7);
      ctx.restore();
    }

    // 12. Top Boss HP Bar
    const boss = state.enemies.find((e) => e.isBoss && e.hp > 0);
    if (boss) {
      const bw = 180;
      const bx = Math.round((ARENA.width - bw) / 2);
      const by = 6;
      ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
      ctx.fillRect(bx - 2, by - 2, bw + 4, 16);
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 2, by - 2, bw + 4, 16);
      drawOutlinedText(boss.name, ARENA.width / 2, by + 3, '#fde68a', 7);
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(bx, by + 8, bw, 4);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(bx, by + 8, Math.max(2, Math.round((boss.hp / boss.maxHp) * bw)), 4);
    }

    // 13. Transient Banner
    if (state.banner) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.banner.life * 1.2);
      ctx.fillStyle = 'rgba(9, 9, 11, 0.82)';
      ctx.fillRect(ARENA.width / 2 - 120, 28, 240, 26);
      ctx.strokeStyle = state.banner.tone === 'boss' ? '#dc2626' : '#ca8a04';
      ctx.strokeRect(ARENA.width / 2 - 120, 28, 240, 26);
      drawOutlinedText(
        state.banner.title,
        ARENA.width / 2,
        37,
        state.banner.tone === 'boss' ? '#fca5a5' : '#fde68a',
        8
      );
      drawOutlinedText(state.banner.subtitle, ARENA.width / 2, 47, '#d6d3d1', 7);
      ctx.restore();
    }

    // 14. Respawn Overlay
    if (state.respawnTimer > 0) {
      ctx.fillStyle = 'rgba(9, 9, 11, 0.65)';
      ctx.fillRect(0, 0, ARENA.width, ARENA.height);
      drawOutlinedText('EXILADO ABATIDO', ARENA.width / 2, ARENA.height / 2 - 7, '#f87171', 10);
      drawOutlinedText(
        `Retornando em ${state.respawnTimer.toFixed(1)}s...`,
        ARENA.width / 2,
        ARENA.height / 2 + 7,
        '#e7e5e4',
        8
      );
    }

    ctx.restore();
  }

  return { render, icons };
}