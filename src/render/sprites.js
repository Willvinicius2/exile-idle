export const SPRITE_SPECS = {
  hero: { w: 22, h: 24, frames: 5 },
  walker: { w: 18, h: 20, frames: 4 },
  archer: { w: 18, h: 20, frames: 4 },
  cultist: { w: 18, h: 22, frames: 4 },
  brute: { w: 24, h: 24, frames: 4 },
  boss_beira: { w: 32, h: 34, frames: 4 },
  boss_bramble: { w: 32, h: 34, frames: 4 },
  boss_vaelor: { w: 32, h: 34, frames: 4 },
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createDrawToolkit(ctx, w, h) {
  const px = (x, y, col) => {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (rx < 0 || ry < 0 || rx >= w || ry >= h) return;
    ctx.fillStyle = col;
    ctx.fillRect(rx, ry, 1, 1);
  };
  const rect = (x, y, rw, rh, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
  };
  const line = (x0, y0, x1, y1, col) => {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      px(ix0, iy0, col);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  };
  return { px, rect, line };
}

function applyOutlineAndVariants(src, outlineColor = '#09090b') {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d');
  const imgData = sCtx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const normal = makeCanvas(w, h);
  const nCtx = normal.getContext('2d');
  nCtx.drawImage(src, 0, 0);

  if (outlineColor) {
    const outData = nCtx.getImageData(0, 0, w, h);
    const od = outData.data;
    const r = parseInt(outlineColor.slice(1, 3), 16);
    const g = parseInt(outlineColor.slice(3, 5), 16);
    const b = parseInt(outlineColor.slice(5, 7), 16);

    const isSolid = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return false;
      return d[(y * w + x) * 4 + 3] > 20;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (d[idx + 3] > 20) continue;
        if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) {
          od[idx] = r;
          od[idx + 1] = g;
          od[idx + 2] = b;
          od[idx + 3] = 255;
        }
      }
    }
    nCtx.putImageData(outData, 0, 0);
  }

  const flipped = makeCanvas(w, h);
  const fCtx = flipped.getContext('2d');
  fCtx.translate(w, 0);
  fCtx.scale(-1, 1);
  fCtx.drawImage(normal, 0, 0);

  const flash = makeCanvas(w, h);
  const flCtx = flash.getContext('2d');
  flCtx.drawImage(normal, 0, 0);
  flCtx.globalCompositeOperation = 'source-in';
  flCtx.fillStyle = '#ffffff';
  flCtx.fillRect(0, 0, w, h);

  const flashFlipped = makeCanvas(w, h);
  const ffCtx = flashFlipped.getContext('2d');
  ffCtx.drawImage(flipped, 0, 0);
  ffCtx.globalCompositeOperation = 'source-in';
  ffCtx.fillStyle = '#ffffff';
  ffCtx.fillRect(0, 0, w, h);

  return { normal, flipped, flash, flashFlipped, w, h };
}

function buildSpriteFrames(w, h, frameCount, painter) {
  const frames = [];
  for (let f = 0; f < frameCount; f++) {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    const art = createDrawToolkit(ctx, w, h);
    painter(art, f);
    frames.push(applyOutlineAndVariants(c, '#09090b'));
  }
  return frames;
}

function paintHero(art, f) {
  const isSwing = f === 4;
  const bob = !isSwing && f % 2 === 1 ? -1 : 0;
  const legL = isSwing ? 0 : f === 1 ? -1 : f === 3 ? 1 : 0;
  const legR = isSwing ? 1 : f === 1 ? 1 : f === 3 ? -1 : 0;
  const cloakSway = f === 1 ? -1 : f === 3 ? 1 : 0;

  // Flowing tattered crimson cloak behind
  art.rect(6 + cloakSway, 9 + bob, 9, 10, '#7f1d1d');
  art.rect(7 + cloakSway, 10 + bob, 7, 8, '#991b1b');
  art.px(6 + cloakSway, 19 + bob, '#7f1d1d');
  art.px(10 + cloakSway, 19 + bob, '#7f1d1d');

  // Armored Boots
  art.rect(7, 17 + legL, 3, 4, '#27272a');
  art.px(7, 19 + legL, '#52525b');
  art.rect(12, 17 + legR, 3, 4, '#27272a');
  art.px(13, 19 + legR, '#52525b');

  // Breastplate + Brass Belt
  art.rect(7, 10 + bob, 8, 7, '#3f3f46');
  art.rect(8, 11 + bob, 6, 4, '#52525b');
  art.px(9, 11 + bob, '#a1a1aa');
  art.rect(7, 15 + bob, 8, 1, '#92400e');
  art.rect(10, 15 + bob, 2, 1, '#f59e0b');

  // Pauldrons
  art.rect(5, 9 + bob, 4, 4, '#52525b');
  art.rect(5, 9 + bob, 3, 1, '#d4d4d8');
  art.rect(13, 9 + bob, 4, 4, '#52525b');
  art.rect(14, 9 + bob, 3, 1, '#d4d4d8');

  // Steel Hooded/Horned Helm
  art.rect(7, 3 + bob, 8, 6, '#52525b');
  art.rect(8, 2 + bob, 6, 2, '#a1a1aa');
  art.px(9, 2 + bob, '#e4e4e7');
  art.px(6, 4 + bob, '#d4d4d8');
  art.px(15, 4 + bob, '#d4d4d8');
  // Visor & glowing eyes
  art.rect(8, 6 + bob, 6, 2, '#18181b');
  art.px(9, 6 + bob, '#38bdf8');
  art.px(12, 6 + bob, '#38bdf8');

  // Runed Steel Broadsword
  if (isSwing) {
    art.rect(15, 11, 2, 2, '#d97706');
    art.line(16, 10, 20, 4, '#cbd5e1');
    art.line(16, 11, 20, 5, '#f8fafc');
    art.px(17, 11, '#38bdf8');
  } else {
    art.rect(16, 12 + bob, 2, 2, '#d97706');
    art.px(16, 12 + bob, '#fbbf24');
    art.line(17, 11 + bob, 19, 3 + bob, '#94a3b8');
    art.line(18, 11 + bob, 20, 3 + bob, '#f8fafc');
    art.px(17, 14 + bob, '#57534e');
  }
}

function paintWalker(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Legs
  art.rect(6, 14 + step, 2, 4, '#365314');
  art.rect(10, 14 - step, 2, 4, '#365314');
  // Hunched torso + ribcage
  art.rect(5, 8 + bob, 8, 6, '#44403c');
  art.rect(6, 9 + bob, 6, 4, '#7f1d1d');
  art.px(7, 9 + bob, '#d6d3d1');
  art.px(10, 9 + bob, '#d6d3d1');
  art.px(7, 11 + bob, '#d6d3d1');
  art.px(10, 11 + bob, '#d6d3d1');
  // Outstretched clawed arms
  art.rect(3, 9 + bob + (f === 1 ? -1 : 0), 3, 2, '#4d7c0f');
  art.rect(12, 9 + bob + (f === 3 ? -1 : 0), 3, 2, '#84cc16');
  // Head
  art.rect(6, 3 + bob, 6, 5, '#4d7c0f');
  art.rect(7, 3 + bob, 4, 2, '#84cc16');
  art.px(7, 6 + bob, '#bef264');
  art.px(10, 6 + bob, '#bef264');
}

function paintArcher(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Legs
  art.rect(6, 14 + step, 2, 4, '#44403c');
  art.rect(10, 14 - step, 2, 4, '#44403c');
  // Quiver on back
  art.line(11, 5 + bob, 13, 9 + bob, '#78350f');
  art.px(12, 4 + bob, '#e2e8f0');
  // Forest cloak & tunic
  art.rect(6, 8 + bob, 6, 6, '#14532d');
  art.rect(7, 9 + bob, 4, 4, '#3f6212');
  // Hood + skull face
  art.rect(6, 3 + bob, 6, 5, '#14532d');
  art.rect(7, 4 + bob, 4, 4, '#d6d3d1');
  art.px(7, 5 + bob, '#09090b');
  art.px(10, 5 + bob, '#09090b');
  art.px(7, 5 + bob, '#facc15');
  art.px(10, 5 + bob, '#facc15');
  // Recurve bow + arrow
  art.line(3, 6 + bob, 2, 10 + bob, '#92400e');
  art.line(2, 10 + bob, 3, 14 + bob, '#92400e');
  art.line(3, 7 + bob, 3, 13 + bob, '#d6d3d1');
  art.line(2, 10 + bob, 6, 10 + bob, '#a3e635');
}

function paintCultist(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const flameFlip = f % 2 === 0;
  // Robe hem
  art.rect(5, 13 + bob, 8, 6, '#450a0a');
  art.rect(6, 9 + bob, 6, 9, '#7f1d1d');
  art.rect(8, 10 + bob, 2, 8, '#b91c1c');
  art.rect(7, 13 + bob, 4, 1, '#d97706');
  // Pointed Crimson Hood
  art.rect(6, 4 + bob, 6, 5, '#991b1b');
  art.rect(7, 2 + bob, 4, 3, '#dc2626');
  art.px(8, 1 + bob, '#dc2626');
  art.rect(7, 6 + bob, 4, 2, '#18181b');
  art.px(7, 6 + bob, '#fb923c');
  art.px(10, 6 + bob, '#fb923c');
  // Ember Staff
  art.line(14, 7 + bob, 14, 19, '#57534e');
  art.rect(13, 5 + bob, 3, 2, '#d6d3d1');
  art.px(14, 3 + bob + (flameFlip ? 0 : -1), '#f97316');
  art.px(14, 4 + bob, '#fef08a');
}

function paintBrute(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Heavy Legs
  art.rect(7, 17 + step, 4, 5, '#27272a');
  art.rect(13, 17 - step, 4, 5, '#27272a');
  // Wide Armored Torso
  art.rect(6, 9 + bob, 12, 8, '#3f3f46');
  art.rect(7, 10 + bob, 10, 6, '#52525b');
  art.rect(6, 15 + bob, 12, 2, '#78350f');
  // Spiked Bronze Pauldrons
  art.rect(4, 8 + bob, 4, 5, '#92400e');
  art.px(4, 7 + bob, '#d97706');
  art.rect(16, 8 + bob, 4, 5, '#92400e');
  art.px(19, 7 + bob, '#d97706');
  // Horned Iron Helm
  art.rect(8, 4 + bob, 8, 5, '#52525b');
  art.rect(9, 4 + bob, 6, 2, '#a1a1aa');
  art.line(5, 3 + bob, 8, 5 + bob, '#e4e4e7');
  art.line(18, 3 + bob, 15, 5 + bob, '#e4e4e7');
  art.rect(9, 7 + bob, 6, 1, '#ef4444');
  // Giant Cleaver
  art.rect(19, 9 + bob, 3, 7, '#a1a1aa');
  art.rect(21, 9 + bob, 1, 7, '#f4f4f5');
  art.line(19, 16 + bob, 19, 19 + bob, '#78350f');
}

function paintBossBeira(art, f) {
  const hover = Math.round(Math.sin((f / 4) * Math.PI * 2) * 1.5);
  const orbOff = f % 2 === 0 ? -1 : 1;
  // Flowing necrotic mantle
  art.rect(9, 13 + hover, 14, 15, '#1a2e05');
  art.rect(11, 14 + hover, 10, 12, '#365314');
  art.px(8, 26 + hover, '#365314');
  art.px(23, 27 + hover, '#365314');
  // Exposed glowing skeletal ribs
  art.rect(13, 14 + hover, 6, 6, '#3f6212');
  art.rect(14, 15 + hover, 4, 1, '#d9f99d');
  art.rect(14, 17 + hover, 4, 1, '#d9f99d');
  // Shoulder claws
  art.rect(7, 12 + hover, 4, 4, '#4d7c0f');
  art.rect(21, 12 + hover, 4, 4, '#4d7c0f');
  // Jagged Bone Crown & Witch Head
  art.rect(12, 6 + hover, 8, 6, '#4d7c0f');
  art.px(11, 4 + hover, '#ecfccb');
  art.px(15, 3 + hover, '#ecfccb');
  art.px(20, 4 + hover, '#ecfccb');
  art.rect(13, 5 + hover, 6, 2, '#d9f99d');
  art.px(14, 9 + hover, '#bef264');
  art.px(17, 9 + hover, '#bef264');
  // Dual orbiting plague fire orbs
  art.rect(4, 14 + hover + orbOff, 3, 3, '#65a30d');
  art.px(5, 15 + hover + orbOff, '#ecfccb');
  art.rect(25, 14 + hover - orbOff, 3, 3, '#65a30d');
  art.px(26, 15 + hover - orbOff, '#ecfccb');
}

function paintBossBramble(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Thick root legs
  art.rect(9, 24 + step, 5, 6, '#451a03');
  art.rect(18, 24 - step, 5, 6, '#451a03');
  // Massive bark torso
  art.rect(8, 12 + bob, 16, 13, '#451a03');
  art.rect(10, 13 + bob, 12, 10, '#78350f');
  // Mossy plates
  art.rect(7, 11 + bob, 6, 4, '#3f6212');
  art.rect(19, 11 + bob, 6, 4, '#3f6212');
  art.rect(8, 12 + bob, 4, 2, '#84cc16');
  art.rect(20, 12 + bob, 4, 2, '#84cc16');
  // Molten Amber Core
  art.rect(14, 16 + bob, 4, 4, '#d97706');
  art.rect(15, 17 + bob, 2, 2, '#fef08a');
  // Head & Branching Antlers
  art.rect(12, 7 + bob, 8, 5, '#78350f');
  art.px(14, 9 + bob, '#facc15');
  art.px(17, 9 + bob, '#facc15');
  art.line(11, 7 + bob, 6, 2 + bob, '#92400e');
  art.line(8, 5 + bob, 8, 2 + bob, '#92400e');
  art.line(20, 7 + bob, 25, 2 + bob, '#92400e');
  art.line(23, 5 + bob, 23, 2 + bob, '#92400e');
  // Thorny club arm
  art.rect(24, 14 + bob, 4, 10, '#78350f');
  art.px(28, 17 + bob, '#65a30d');
  art.px(28, 21 + bob, '#65a30d');
}

function paintBossVaelor(art, f) {
  const bob = f % 2 === 1 ? -1 : 0;
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;
  // Sweeping crimson royal cape
  art.rect(7, 12 + bob, 18, 16, '#7f1d1d');
  art.rect(9, 13 + bob, 14, 14, '#991b1b');
  // Heavy Sabatons
  art.rect(10, 24 + step, 4, 6, '#3f3f46');
  art.rect(18, 24 - step, 4, 6, '#3f3f46');
  // Ornate Plate Armor + Glowing Blood Rune
  art.rect(10, 12 + bob, 12, 12, '#27272a');
  art.rect(11, 13 + bob, 10, 9, '#3f3f46');
  art.rect(15, 15 + bob, 2, 4, '#ef4444');
  art.rect(14, 16 + bob, 4, 1, '#fca5a5');
  // Gold-rimmed Pauldrons
  art.rect(7, 11 + bob, 4, 5, '#52525b');
  art.rect(7, 11 + bob, 4, 1, '#ca8a04');
  art.rect(21, 11 + bob, 4, 5, '#52525b');
  art.rect(21, 11 + bob, 4, 1, '#ca8a04');
  // Crowned Dread Helm
  art.rect(12, 5 + bob, 8, 7, '#27272a');
  art.rect(13, 4 + bob, 6, 2, '#ca8a04');
  art.px(11, 3 + bob, '#facc15');
  art.px(20, 3 + bob, '#facc15');
  art.px(14, 8 + bob, '#ef4444');
  art.px(17, 8 + bob, '#ef4444');
  // Blazing Greatsword
  art.rect(25, 15 + bob, 3, 2, '#ca8a04');
  art.line(26, 14 + bob, 28, 3 + bob, '#dc2626');
  art.line(27, 14 + bob, 29, 3 + bob, '#fef08a');
}

export function createSpriteAtlas() {
  return {
    hero: buildSpriteFrames(22, 24, 5, paintHero),
    walker: buildSpriteFrames(18, 20, 4, paintWalker),
    archer: buildSpriteFrames(18, 20, 4, paintArcher),
    cultist: buildSpriteFrames(18, 22, 4, paintCultist),
    brute: buildSpriteFrames(24, 24, 4, paintBrute),
    boss_beira: buildSpriteFrames(32, 34, 4, paintBossBeira),
    boss_bramble: buildSpriteFrames(32, 34, 4, paintBossBramble),
    boss_vaelor: buildSpriteFrames(32, 34, 4, paintBossVaelor),
  };
}

export function createPropAtlas() {
  const buildProp = (w, h, fn) => {
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');
    fn(createDrawToolkit(ctx, w, h));
    return applyOutlineAndVariants(c, '#09090b').normal;
  };

  return {
    brazier: buildProp(14, 18, (a) => {
      a.rect(4, 13, 6, 3, '#292524');
      a.rect(5, 10, 4, 3, '#44403c');
      a.rect(3, 6, 8, 4, '#57534e');
      a.rect(4, 6, 6, 1, '#a8a29e');
      a.rect(4, 5, 6, 2, '#78350f');
    }),
    pillar: buildProp(18, 28, (a) => {
      a.rect(4, 21, 10, 5, '#27272a');
      a.rect(5, 7, 8, 15, '#3f3f46');
      a.rect(6, 8, 2, 13, '#52525b');
      a.rect(10, 8, 2, 13, '#27272a');
      a.rect(4, 5, 10, 3, '#52525b');
      a.rect(5, 5, 5, 2, '#71717a');
      a.rect(9, 13, 3, 2, '#365314');
      a.px(8, 16, '#18181b');
    }),
    gravestone: buildProp(14, 18, (a) => {
      a.rect(3, 14, 8, 2, '#292524');
      a.rect(4, 6, 6, 8, '#52525b');
      a.rect(5, 5, 4, 2, '#71717a');
      a.rect(6, 7, 2, 5, '#27272a');
      a.rect(5, 9, 4, 1, '#27272a');
      a.px(4, 12, '#3f6212');
    }),
    runestone: buildProp(16, 22, (a) => {
      a.rect(4, 17, 8, 3, '#1c1917');
      a.rect(4, 6, 8, 11, '#3f3f46');
      a.rect(5, 4, 6, 3, '#52525b');
      a.px(7, 8, '#4ade80');
      a.px(8, 9, '#4ade80');
      a.px(7, 11, '#22c55e');
      a.px(6, 13, '#4ade80');
      a.px(9, 13, '#4ade80');
    }),
    sarcophagus: buildProp(22, 16, (a) => {
      a.rect(2, 4, 18, 10, '#27272a');
      a.rect(3, 5, 16, 8, '#3f3f46');
      a.rect(5, 6, 12, 6, '#52525b');
      a.rect(7, 8, 8, 2, '#92400e');
      a.px(10, 8, '#f59e0b');
    }),
  };
}

export function createIconAtlas() {
  const buildIcon = (fn) => {
    const c = makeCanvas(16, 16);
    const ctx = c.getContext('2d');
    fn(createDrawToolkit(ctx, 16, 16));
    const outlined = applyOutlineAndVariants(c, '#09090b').normal;
    return { canvas: outlined, url: outlined.toDataURL() };
  };

  const icons = {
    sword: buildIcon((a) => {
      a.line(12, 3, 5, 10, '#cbd5e1');
      a.line(13, 3, 6, 10, '#f8fafc');
      a.line(4, 9, 7, 12, '#d97706');
      a.line(3, 12, 5, 10, '#78350f');
      a.px(3, 13, '#f59e0b');
    }),
    axe: buildIcon((a) => {
      a.line(4, 12, 11, 5, '#78350f');
      a.rect(8, 3, 5, 5, '#94a3b8');
      a.rect(11, 3, 2, 5, '#f8fafc');
      a.px(10, 5, '#ef4444');
    }),
    armor: buildIcon((a) => {
      a.rect(4, 4, 8, 9, '#52525b');
      a.rect(3, 4, 3, 3, '#a1a1aa');
      a.rect(10, 4, 3, 3, '#a1a1aa');
      a.rect(6, 5, 4, 6, '#71717a');
      a.rect(5, 10, 6, 1, '#d97706');
    }),
    ring: buildIcon((a) => {
      a.rect(5, 5, 6, 7, '#ca8a04');
      a.rect(6, 7, 4, 4, '#09090b');
      a.rect(6, 4, 4, 2, '#facc15');
      a.px(7, 4, '#ef4444');
    }),
    amulet: buildIcon((a) => {
      a.line(5, 3, 8, 6, '#a1a1aa');
      a.line(11, 3, 8, 6, '#a1a1aa');
      a.rect(6, 7, 4, 5, '#ca8a04');
      a.rect(7, 8, 2, 3, '#38bdf8');
    }),
    transmutation: buildIcon((a) => {
      a.rect(4, 4, 8, 8, '#1d4ed8');
      a.rect(5, 5, 6, 6, '#3b82f6');
      a.rect(6, 5, 2, 2, '#bfdbfe');
      a.px(9, 8, '#93c5fd');
    }),
    regal: buildIcon((a) => {
      a.rect(4, 5, 8, 7, '#ca8a04');
      a.rect(5, 6, 6, 5, '#facc15');
      a.px(5, 3, '#fef08a');
      a.px(8, 2, '#fef08a');
      a.px(10, 3, '#fef08a');
    }),
    chaos: buildIcon((a) => {
      a.rect(4, 4, 8, 8, '#92400e');
      a.rect(5, 5, 6, 6, '#d97706');
      a.px(6, 7, '#09090b');
      a.px(9, 7, '#09090b');
      a.rect(6, 10, 4, 1, '#fef08a');
    }),
    cleave: buildIcon((a) => {
      a.line(3, 12, 12, 3, '#f8fafc');
      a.line(4, 13, 13, 4, '#f59e0b');
      a.line(8, 3, 13, 8, '#fbbf24');
    }),
    spark: buildIcon((a) => {
      a.line(9, 2, 5, 8, '#38bdf8');
      a.line(5, 8, 10, 8, '#e0f2fe');
      a.line(10, 8, 6, 14, '#38bdf8');
    }),
    rolling_slam: buildIcon((a) => {
      a.rect(4, 8, 8, 4, '#ef4444');
      a.rect(5, 5, 6, 3, '#fca5a5');
      a.line(2, 13, 13, 13, '#f59e0b');
    }),
    flask: buildIcon((a) => {
      a.rect(6, 2, 4, 2, '#a8a29e');
      a.rect(5, 5, 6, 8, '#7f1d1d');
      a.rect(5, 8, 6, 5, '#ef4444');
      a.px(6, 6, '#fca5a5');
    }),
  };

  return icons;
}

function seededHash(x, y, seed = 17) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

const THEME_PALETTES = {
  clearfell: {
    wallTop: '#2d2834',
    wallFace: '#1e1b24',
    wallEdge: '#474052',
    mortar: '#110f15',
    stoneBase: '#1b1a20',
    stoneAlt: '#211f27',
    stoneHi: '#2a2832',
    moss: '#2c3621',
    puddle: '#17232c',
  },
  grelwood: {
    wallTop: '#202e25',
    wallFace: '#152019',
    wallEdge: '#354b3d',
    mortar: '#0d1410',
    stoneBase: '#161e19',
    stoneAlt: '#1b261f',
    stoneHi: '#243129',
    moss: '#2d4724',
    puddle: '#182b24',
  },
  redvale: {
    wallTop: '#2e1d23',
    wallFace: '#1f1217',
    wallEdge: '#4e2e39',
    mortar: '#10090c',
    stoneBase: '#1b1317',
    stoneAlt: '#22181d',
    stoneHi: '#2b1e24',
    moss: '#4c1d24',
    puddle: '#3f1116',
  },
};

export function bakeZoneFloor(theme = 'clearfell', width = 360, height = 216) {
  const p = THEME_PALETTES[theme] || THEME_PALETTES.clearfell;
  const c = makeCanvas(width, height);
  const ctx = c.getContext('2d');

  // 1. Base mortar fill
  ctx.fillStyle = p.mortar;
  ctx.fillRect(0, 0, width, height);

  // 2. Organic staggered stone slabs across floor (y = 36 .. 198, x = 24 .. 336)
  const rowH = 12;
  for (let y = 36; y < height - 18; y += rowH) {
    const rowIdx = Math.floor(y / rowH);
    let x = 24 - (rowIdx % 2 === 0 ? 0 : 10);
    while (x < width - 24) {
      const h = seededHash(x, y, theme.length + 3);
      const sw = h > 0.65 ? 24 : h > 0.3 ? 18 : 14;
      const drawX = Math.max(24, x + 1);
      const drawW = Math.min(width - 24, x + sw) - drawX - 1;
      if (drawW > 2) {
        ctx.fillStyle = h > 0.5 ? p.stoneAlt : p.stoneBase;
        ctx.fillRect(drawX, y + 1, drawW, rowH - 2);
        // Subtle top bevel on flagstone
        ctx.fillStyle = p.stoneHi;
        ctx.fillRect(drawX, y + 1, drawW, 1);
        if (h < 0.22) {
          // Cracked stone detail
          ctx.fillStyle = p.mortar;
          ctx.fillRect(drawX + 3, y + 4, 4, 1);
          ctx.fillRect(drawX + 6, y + 5, 2, 3);
        } else if (h > 0.84) {
          // Moss / grime patch
          ctx.fillStyle = p.moss;
          ctx.fillRect(drawX + 2, y + 5, Math.min(6, drawW - 3), 3);
        } else if (h > 0.76 && h <= 0.84) {
          // Small puddle or stain
          ctx.fillStyle = p.puddle;
          ctx.fillRect(drawX + 3, y + 4, Math.min(7, drawW - 4), 4);
        }
      }
      x += sw;
    }
  }

  // Redvale frayed crimson cathedral carpet + ember grates
  if (theme === 'redvale') {
    const cy = 96;
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(42, cy, width - 84, 34);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(44, cy + 3, width - 88, 28);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(44, cy + 3, width - 88, 2);
    ctx.fillRect(44, cy + 29, width - 88, 2);
  }

  // 3. 2.5D Top Gothic Wall (y = 0 .. 36)
  ctx.fillStyle = p.wallTop;
  ctx.fillRect(0, 0, width, 14);
  ctx.fillStyle = p.wallEdge;
  ctx.fillRect(0, 12, width, 2);
  ctx.fillStyle = p.wallFace;
  ctx.fillRect(0, 14, width, 22);

  // Masonry bricks on top wall face
  for (let bx = 0; bx < width; bx += 20) {
    ctx.fillStyle = p.mortar;
    ctx.fillRect(bx, 14, 1, 10);
    ctx.fillRect(bx + 10, 24, 1, 12);
    ctx.fillRect(0, 24, width, 1);
  }

  // Gothic iron portcullis archway at center top (x = 156..204)
  ctx.fillStyle = '#09090b';
  ctx.fillRect(158, 12, 44, 24);
  ctx.fillStyle = p.wallEdge;
  ctx.fillRect(154, 10, 4, 26);
  ctx.fillRect(202, 10, 4, 26);
  ctx.fillRect(154, 8, 52, 4);
  for (let gx = 163; gx <= 198; gx += 7) {
    ctx.fillStyle = '#52525b';
    ctx.fillRect(gx, 12, 2, 24);
  }
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(158, 20, 44, 2);
  ctx.fillRect(158, 28, 44, 2);

  // Drop shadow from top wall onto dungeon floor
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(24, 36, width - 48, 6);

  // 4. Left, Right & Bottom Stone Parapets
  ctx.fillStyle = p.wallTop;
  ctx.fillRect(0, 14, 24, height - 14);
  ctx.fillRect(width - 24, 14, 24, height - 14);
  ctx.fillRect(0, height - 18, width, 18);

  ctx.fillStyle = p.wallEdge;
  ctx.fillRect(22, 14, 2, height - 32);
  ctx.fillRect(width - 24, 14, 2, height - 32);
  ctx.fillRect(22, height - 18, width - 44, 2);

  // Brick grooves on side walls
  for (let y = 20; y < height - 20; y += 16) {
    ctx.fillStyle = p.mortar;
    ctx.fillRect(0, y, 22, 1);
    ctx.fillRect(width - 22, y, 22, 1);
  }

  return c;
}