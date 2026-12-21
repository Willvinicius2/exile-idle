// Timed light, blades, branching bolts and debris, shared by trails and arena.
export function effect(c,v){
  const p=Math.min(1,Math.max(0,1-v.life/v.maxLife));
  const bolt=v.type==='spark',slam=v.type==='slam';
  const color=v.hasFire||slam?'#ff882e':bolt?'#509bff':'#49ebff';
  c.save();c.translate(v.x,v.y);c.globalCompositeOperation='lighter';
  c.globalAlpha=Math.min(1,(1-p)*2);c.lineCap='round';c.shadowColor=color;c.shadowBlur=8;
  function stroke(w,col){c.lineWidth=w;c.strokeStyle=col;c.stroke();}
  const radius=v.radius||35;
  if(bolt){
    const dx=v.endX-v.x,dy=v.endY-v.y;
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(0,-18);
      for(let n=1;n<=12;n++){
        const t=n/12,jitter=Math.sin(Math.PI*t)*Math.sin(n*23+i*43+Math.floor(14*p)*39)*6;
        c.lineTo(dx*t+jitter*.6,-18+(dy+9)*t+jitter);
      }
      stroke(2.4,color+'60');stroke(.55,'#d1ffff');
    }
    c.translate(dx,dy-9);
  }else if(slam){
    const r=radius*Math.sqrt(p);
    c.beginPath();c.ellipse(0,0,r,r*.62,0,0,Math.PI*2);stroke(3*(1-p)+.1,color);stroke(.7,'#ffe589');
    for(let i=0;i<12;i++){
      c.rotate(Math.PI/6);c.beginPath();c.moveTo(0,0);c.lineTo(r*.32,2);c.lineTo(r*.5,-2);c.lineTo(r*.82,1);stroke(.6,color);
    }
  }else{
    c.translate(0,-9);c.rotate(v.angle||0);
    const end=-1.1+Math.min(1,p*1.7)*2.5;
    c.beginPath();c.arc(0,0,radius*.86,end-1.9,end);
    c.arc(0,0,radius*.66,end,end-1.9,true);c.closePath();c.fillStyle=color+'4a';c.fill();
    c.beginPath();c.arc(0,0,radius*.86,end-1.9,end);stroke(1.25,'#cfffff');
    c.translate(radius*.66,0);
  }
  const glow=c.createRadialGradient(0,0,0,0,0,14);
  glow.addColorStop(0,color+'a0');glow.addColorStop(1,color+'00');
  c.fillStyle=glow;c.fillRect(-14,-14,28,28);
  for(let i=0;i<18;i++){
    const a=i*2.4,r=(6+i%5*4)*p,dx=Math.cos(a),dy=Math.sin(a);
    c.beginPath();c.moveTo(dx*r,dy*r-13*p*(1-p));c.lineTo(dx*(r+2),dy*(r+2)-13*p*(1-p));stroke(.55,i%2?color:'#fffbd4');
  }
  c.restore();
}
