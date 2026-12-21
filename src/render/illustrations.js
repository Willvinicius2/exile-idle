import { knight } from './knight.js';
// Keep combat coordinates in logical units. Each atlas cell contains a full body.
const units = new Image();
const courtyard = new Image();
units.src = './art/units.webp';
courtyard.src = './art/arena.webp';
const types = ['hero','walker','archer','cultist','brute','boss_beira','boss_bramble','boss_vaelor'];
export function backdrop(ctx,zone) {
  if (!courtyard.naturalWidth) return false;
  ctx.drawImage(courtyard,0,0,360,216);
  ctx.fillStyle=['#00152619','#16562240','#ac261938'][zone];
  ctx.fillRect(0,0,360,216);
  return true;
}
export function actor(ctx,u,type,focus=false,ghost=false) {
  if(type==="hero")return knight(ctx,u,ghost);
  const i=types.indexOf(type);
  if (!units.naturalWidth || i<0) return false;
  const hero=i===0, size=[35,24,26,28,32,44,47,46][i];
  const step=Math.sin((u.animPhase||0)*1.65);
  const strike=hero && u.attackSwingTimer>0 ? Math.sin(Math.PI*u.attackSwingTimer/.28) : 0;
  ctx.save();
  ctx.translate(u.x,u.y+1);
  if (!ghost) {
    ctx.beginPath();
    ctx.ellipse(0,0,size*.37,size*.115,0,0,Math.PI*2);
    ctx.fillStyle='#0009';
    ctx.fill();
    if (hero || focus) {
      ctx.strokeStyle=hero?'#76f9ef':'#ffca6b';
      ctx.lineWidth=.7;
      ctx.shadowColor=ctx.strokeStyle;
      ctx.shadowBlur=9;
      ctx.stroke();
      if (focus) {
        ctx.fillStyle='#ffe49a';
        ctx.beginPath();
        ctx.moveTo(-3,-size-8);
        ctx.lineTo(3,-size-8);
        ctx.lineTo(0,-size-4);
        ctx.fill();
      }
    }
  }
  ctx.scale(u.facing<0?-1:1,1);
  ctx.translate(strike*4,2-(u.z||0)-Math.abs(step)*.85);
  ctx.rotate(strike*.19+step*.025);
  const w=units.naturalWidth/4, h=units.naturalHeight/2;
  const draw=()=>ctx.drawImage(units,(i%4)*w,Math.floor(i/4)*h,w,h,-size/2,-size,size,size);
  draw();
  if (u.hitFlash>0) {
    ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=.6;
    draw();
  }
  ctx.restore();
  return true;
}
