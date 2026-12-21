import { steer, atSite } from './steer.js';
import { createGameState, deserializeState, serializeState, selectZone } from '../src/core/combat.js';
import { advance, walkTo, interact, stepPatrols, patrols, trailCast, trailSkills } from '../src/core/travel.js';
import { getHeroStats } from '../src/core/stats.js';
import { regions } from '../src/data/regions.js';

// Inverse of the 30 degree camera yaw. The ground projects at 80% height.
const cos=Math.sqrt(3)/2, sin=.5, span=108;
const ground=(u,v)=>[u*cos+v*sin,v*cos-u*sin];
const el=id=>document.getElementById(id);
const key='exile_idle_v2';
let s, blocked=false;
try{
  const raw=localStorage.getItem(key);
  s=raw&&deserializeState(raw);
  if(raw&&!s)blocked=true;
}catch{blocked=true;}
s ||= createGameState();
function save(){
  if(!blocked)try{localStorage.setItem(key,serializeState(s));}catch{blocked=true;}
}
window.addEventListener('pagehide',save);
el('return').onclick=save;
const maps={};
for(const name of Object.keys(regions)){
  maps[name]=new Image();maps[name].src='./art/'+name+'.webp';
}
const keys={KeyW:[0,-1],KeyA:[-1,0],KeyS:[0,1],KeyD:[1,0],ArrowUp:[0,-1],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowRight:[1,0]};
const held=new Set();
let paintDelay=0,frames=0,lastSample=0;
let cx=117,cz=402,elapsed=0,carry=0,heading=.5,started=false;
function use(){
  if(!atSite(s.journey,regions[s.journey.region]))return;
  const zone=interact(s);
  if(zone!==undefined){
    if(zone!==s.zoneIndex)selectZone(s,zone);
    save();location.assign('./index.html?arena');
  }else save();
}
function aim(x,z){
  const j=s.journey;
  if(s.paused)return;
  const points=regions[j.region].points;
  let best=Infinity,id;
  points.forEach(([a,b],i)=>{
    const d=Math.hypot(a-x,b-z);
    if(d<best){best=d;id=i;}
  });
  if(id===j.node&&atSite(j,regions[j.region])&&regions[j.region].sites[id])use();
  else {
    walkTo(j,id);
    const [px,py]=points[j.node];
    if(!j.route.length || Math.hypot(px-j.x,py-j.y)>16&&j.route[0]!==j.node)j.route.unshift(j.node);
  }
}
el('world').onpointerdown=e=>{
  const {width,height,left,top}=e.target.getBoundingClientRect();
  const [x,z]=ground(span*(e.clientX-left-width/2)/height,span/.8*((e.clientY-top)/height-.5));
  aim(cx+x,cz+z);
};
el('mini').onpointerdown=e=>{
  const {width,height,left,top}=e.target.getBoundingClientRect();
  aim(720*(e.clientX-left)/width,480*(e.clientY-top)/height);
};
el('use').onclick=use;
el('pause').onclick=()=>{s.paused=!s.paused;el('pause').textContent=s.paused?'Continuar':'Pausar';};
for(const id in trailSkills)el(id).onclick=()=>trailCast(s,id,getHeroStats(s));
window.addEventListener('keydown',e=>{
  if(keys[e.code]){held.add(e.code);e.preventDefault();return;}
  if(e.repeat)return;
  if(e.code==='KeyF')use();
  if(e.code==='Space'){e.preventDefault();el('pause').click();}
  for(const id in trailSkills)if(e.code==='Key'+trailSkills[id].key)el(id).click();
});
window.addEventListener('keyup',e=>{held.delete(e.code);});
window.addEventListener('blur',()=>held.clear());
const mini=el('mini').getContext('2d');
function paint(j,map){
  const site=atSite(j,map)?map.sites[j.node]:null;
  if(maps[j.region].naturalWidth)mini.drawImage(maps[j.region],0,0,360,240);
  mini.fillStyle='#0415236b';mini.fillRect(0,0,360,240);
  mini.beginPath();
  for(const [a,b] of map.edges){
    mini.moveTo(map.points[a][0]/2,map.points[a][1]/2);
    mini.lineTo(map.points[b][0]/2,map.points[b][1]/2);
  }
  mini.strokeStyle=j.region==='wood'?'#ffe2a991':'#ead0ffaa';
  mini.lineWidth=2;mini.stroke();
  for(const [i,site] of Object.entries(map.sites)){
    if(site.zone===undefined&&!site.exit&&!(site.key==='seal'&&!j.found.includes('seal')))continue;
    if(site.requires&&!j.found.includes(site.requires))continue;
    const [x,y]=map.points[i];
    mini.fillStyle=site.exit?'#ca94ff':site.key==='seal'?'#ffca4d':'#f78a54';
    mini.fillRect(x/2-4,y/2-4,8,8);
  }
  mini.beginPath();mini.moveTo(j.x/2,j.y/2);
  for(const id of j.route){const [x,y]=map.points[id];mini.lineTo(x/2,y/2);}
  mini.strokeStyle='#ffce61';mini.lineWidth=3;mini.stroke();
  mini.fillStyle='#80ffed';mini.beginPath();mini.arc(j.x/2,j.y/2,6,0,Math.PI*2);mini.fill();
  el('area').textContent=map.name;
  el('gold').textContent=s.hero.gold+' ouro  ·  '+j.found.length+'/9 descobertas'+(blocked?' · Sem salvamento':'');
  const objective=j.region==='vault'?'Investigue os relicários e o altar':j.found.includes('seal')?'Siga para o arco a nordeste':'Procure a capela a noroeste';
  el('msg').textContent=s.paused?'Pausado':j.ttl>0?j.message:!j.route.length&&site?site.label+' · '+objective:objective+' · WASD ou toque no mapa';
  el('use').disabled=!!j.route.length||!site||s.paused;
  el('use').textContent=site?.exit?'F · Atravessar':site?.zone!==undefined?'F · Entrar':'F · Investigar';
  for(const [id,def] of Object.entries(trailSkills)){
    const cd=j.timers?.[id]||0;
    el(id).textContent=def.key+' · '+def.name+(cd>0?' '+cd.toFixed(1)+'s':'');
    el(id).disabled=cd>0||s.paused;
  }
}
// Frame layout (Float32): dt, map, action, phase, aim, aspect, 7 actors,
// 15 markers, lightning target. All coordinates use the shared map plane.
window.exileStep=(dt,ready,x,z)=>{
  cx=x;cz=z;
  const now=performance.now();
  if(!lastSample||now-lastSample>2500){lastSample=now;frames=0;}
  frames++;
  if(now-lastSample>=1000){
    el('fps').textContent=Math.round(frames*1000/(now-lastSample))+' FPS';
    frames=0;lastSample=now;
  }
  const j=s.journey,map=regions[j.region];
  if(ready&&!started){paintDelay=0;started=true;el('loading').hidden=true;}
  if(!ready||s.paused)dt=0;
  carry+=dt;
  while(carry>=1/60){
    let dx=0,dy=0;
    for(const k of held){dx+=keys[k][0];dy+=keys[k][1];}
    if(stepPatrols(s,1/60,getHeroStats(s))){j.time+=1/60;j.ttl=Math.max(0,j.ttl-1/60);}
    else if(held.size){
      const was=atSite(j,map)?j.node:-1;
      steer(j,map,...ground(dx,dy),1/60);
      j.time+=1/60;j.ttl=Math.max(0,j.ttl-1/60);
      if(was!==j.node&&atSite(j,map)&&map.sites[j.node]?.key){interact(s);save();}
    }else if(advance(j,1/60)){
      const site=map.sites[j.node];
      if(site?.key||site?.clue){interact(s);save();}
    }
    carry-=1/60;
  }
  elapsed+=dt;
  if(elapsed>5){save();elapsed=0;}
  paintDelay-=dt;
  if(paintDelay<=0){paint(j,map);paintDelay=1/12;}
  const f=new Float32Array(59).fill(-1);
  const effect=j.effects?.at(-1);
  if(j.swing){
    heading=Math.PI/2-j.attackAngle;
  }
  f.set([dt,Number(j.region==='vault'),j.swing?{cleave:j.backhand?4:1,spark:2,rolling_slam:3}[j.action]:0,
    j.swing?1-j.swing/j.duration:0,heading,innerWidth/innerHeight,j.x,j.y,1]);
  patrols(j).forEach((g,i)=>{
    if(g.lastDamage&&document.createElement){
      const label=document.createElement('span');
      label.className='hit';
      label.textContent=Math.round(g.lastDamage);
      label.style.left=(innerWidth/2+((g.x-cx)*cos-(g.y-cz)*sin)*innerHeight/span)+'px';
      label.style.top=(innerHeight*.38+((g.y-cz)*cos+(g.x-cx)*sin)*innerHeight*.8/span)+'px';
      label.style.color=j.action==='spark'?'#95edff':j.backhand&&j.action==='cleave'?'#78ffde':'#ffcf75';
      document.body.appendChild(label);
      setTimeout(()=>label.remove(),600);
      g.lastDamage=0;
    }
    if(Number.isFinite(g.x)&&(!g.cooldown||g.flash>0))f.set([g.x,g.y,g.flash],9+i*3);
  });
  let index=29;
  for(const [i,site] of Object.entries(map.sites)){
    const [u,v]=map.points[i];
    if(site.key&&j.found.includes(site.key))continue;
    if(site.zone===undefined&&Math.hypot(j.x-u,j.y-v)>46)continue;
    if(index<57)f.set([u,v],index);index+=2;
  }
  f.set([effect?.endX??j.x,effect?.endY??j.y],57);
  return f;
};
const failed=()=>{el('status').textContent='Não foi possível abrir o modo 3D. Confira a compilação e a aceleração gráfica do navegador.';};
window.addEventListener('error',failed);
if(typeof navigator!=="undefined"&&typeof location!=="undefined")setTimeout(()=>{if(!started)failed();},60000);
if(typeof location!=="undefined")import('./pkg/exile3d.js').then(m=>m.default()).catch(e=>{
  if(!String(e).includes('Using exceptions for control flow')){console.error(e);failed();}
});
