import { effect } from './effects.js';
import { patrols } from '../core/travel.js';
import { actor } from './illustrations.js';
import { regions } from '../data/regions.js';
const wood=new Image(),vault=new Image();
wood.src='./art/wood.webp';
vault.src='./art/vault.webp';
function camera(j){
  return [Math.max(0,Math.min(480,j.x-120)),Math.max(0,Math.min(336,j.y-72))];
}
export function destination(j,x,y){
  const [l,t]=camera(j);
  const mini=x>=278 && x<=356 && y>=4 && y<=56;
  const u=mini?(x-278)*720/78:l+x/1.5, v=mini?(y-4)*480/52:t+y/1.5;
  const map=regions[j.region];
  let best=Infinity,id=j.node;
  map.points.forEach(([a,b],i)=>{
    const d=Math.hypot(a-u,b-v);
    if(d<best){best=d;id=i;}
  });
  return id;
}
export function drawWorld(canvas,s){
  const c=canvas.getContext('2d'), j=s.journey, map=regions[j.region];
  const [l,t]=camera(j), art=j.region==='wood'?wood:vault;
  c.save();
  c.setTransform(3,0,0,3,0,0);
  c.fillStyle='#101b23';c.fillRect(0,0,360,216);
  c.save();
  c.scale(1.5,1.5);c.translate(-l,-t);
  if(art.naturalWidth)c.drawImage(art,0,0,720,480);
  function dot(x,y,r,color){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  for(let i=0;i<65;i++){
    const a=j.time*.6+i;
    dot(l+(i*73+Math.sin(a)*4+240)%240,t+(i*43+Math.cos(a)*4+144)%144,
      .28+.14*Math.cos(a),j.region==='wood'?'#fff29baa':'#e9afffaa');
  }
  c.beginPath();c.moveTo(j.x,j.y);
  for(const i of j.route)c.lineTo(...map.points[i]);
  c.setLineDash([1.1,2.4]);c.strokeStyle='#ffdf98';c.lineWidth=.8;c.stroke();c.setLineDash([]);
  for(const [i,site] of Object.entries(map.sites)){
    const [x,y]=map.points[i],d=Math.hypot(j.x-x,j.y-y);
    if(site.zone===undefined && d>46 && i!=='0')continue;
    if(site.key&&j.found.includes(site.key))continue;
    const col=site.exit?'#c599ff':site.zone!==undefined?'#9afaf0':'#ffdc86';
    c.save();c.shadowColor=col;c.shadowBlur=14;
    c.translate(x,y-6+Math.sin(j.time*3)*1.3);c.rotate(Math.PI/4);
    c.fillStyle='#152127';c.fillRect(-2.8,-2.8,5.6,5.6);
    c.strokeStyle=col;c.lineWidth=.7;c.strokeRect(-2.8,-2.8,5.6,5.6);
    dot(0,0,1,col);c.restore();
  }
  for(const g of patrols(j)){
    if(g.cooldown>0||!Number.isFinite(g.x))continue;
    actor(c,{...g,hitFlash:g.flash,animPhase:j.time*5},g.type);
    if(g.hp<50){c.fillStyle="#210a0b";c.fillRect(g.x-7,g.y-30,14,1.8);c.fillStyle="#fc7866";c.fillRect(g.x-7,g.y-30,14*g.hp/50,1.8);}
  }
  const leap=j.action==='rolling_slam'&&j.swing>.26?9*Math.sin(Math.PI*(j.swing-.26)/.26):0;
  actor(c,{attackSwingTimer:j.swing,action:j.action,duration:j.duration,z:leap,
    x:j.x,y:j.y,facing:j.facing,stride:j.phase,clock:j.time,
    moving:j.route.length>0&&!j.engaged&&!j.swing},'hero');
  for(const v of j.effects||[])effect(c,v);
  c.restore();
  c.fillStyle='#060e19de';c.fillRect(277,3,80,54);
  if(art.naturalWidth)c.drawImage(art,278,4,78,52);
  c.strokeStyle='#ffde98';c.lineWidth=.55;c.strokeRect(278+l*78/720,4+t*52/480,26,15.6);
  dot(278+j.x*78/720,4+j.y*52/480,1.55,'#9dfff5');
  c.font='bold 6px system-ui';c.textBaseline='middle';c.textAlign='center';
  const site=map.sites[j.node];
  const label=s.paused?'Pausado':j.ttl>0?j.message:!j.route.length&&site?site.label:'';
  if(label){
    const width=Math.min(350,c.measureText(label).width+18);
    c.fillStyle='#041119e6';c.beginPath();c.roundRect(180-width/2,195,width,15,6);c.fill();
    c.fillStyle='#ffe2a1';c.fillText(label,180,202.5,335);
  }
  c.restore();
}
