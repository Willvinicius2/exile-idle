import { createGameState, deserializeState, serializeState, selectZone } from '../src/core/combat.js';
import { advance, walkTo, neighbors, interact, stepPatrols, patrols, trailCast, trailSkills } from '../src/core/travel.js';
import { getHeroStats } from '../src/core/stats.js';
import { regions } from '../src/data/regions.js';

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
let held='',cx=117,cz=402,elapsed=0,carry=0,heading=.5,started=false;
function use(){
  const zone=interact(s);
  if(zone!==undefined){
    if(zone!==s.zoneIndex)selectZone(s,zone);
    save();location.assign('./index.html?arena');
  }else save();
}
function move(dx,dy){
  const j=s.journey,map=regions[j.region];
  if(j.route.length||s.paused)return;
  let best=.12,next;
  for(const id of neighbors(map,j.node)){
    const [x,z]=map.points[id],a=x-j.x,b=z-j.y;
    const score=(a*dx+b*dy)/Math.hypot(a,b);
    if(score>best){next=id;best=score;}
  }
  if(next!==undefined)walkTo(j,next);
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
  if(id===j.node&&!j.route.length)use();
  else walkTo(j,id);
}
el('world').onpointerdown=e=>{
  const {width,height,left,top}=e.target.getBoundingClientRect();
  aim(cx+120*(e.clientX-left-width/2)/height,cz+150*((e.clientY-top)/height-.5));
};
el('mini').onpointerdown=e=>{
  const {width,height,left,top}=e.target.getBoundingClientRect();
  aim(720*(e.clientX-left)/width,480*(e.clientY-top)/height);
};
el('use').onclick=use;
el('pause').onclick=()=>{s.paused=!s.paused;el('pause').textContent=s.paused?'Continuar':'Pausar';};
for(const id in trailSkills)el(id).onclick=()=>trailCast(s,id,getHeroStats(s));
window.addEventListener('keydown',e=>{
  if(keys[e.code]){held=e.code;e.preventDefault();return;}
  if(e.repeat)return;
  if(e.code==='KeyF')use();
  if(e.code==='Space'){e.preventDefault();el('pause').click();}
  for(const id in trailSkills)if(e.code==='Key'+trailSkills[id].key)el(id).click();
});
window.addEventListener('keyup',e=>{if(e.code===held)held='';});
window.addEventListener('blur',()=>held='');
const mini=el('mini').getContext('2d');
function paint(j,map){
  const site=map.sites[j.node];
  if(maps[j.region].naturalWidth)mini.drawImage(maps[j.region],0,0,360,240);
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
  const j=s.journey,map=regions[j.region];
  if(ready&&!started){started=true;el('loading').hidden=true;}
  if(!ready||s.paused)dt=0;
  carry+=dt;
  while(carry>=1/60){
    if(keys[held])move(...keys[held]);
    if(stepPatrols(s,1/60,getHeroStats(s))){j.time+=1/60;j.ttl=Math.max(0,j.ttl-1/60);}
    else if(advance(j,1/60)){
      const site=map.sites[j.node];
      if(site?.key||site?.clue){interact(s);save();}
    }
    carry-=1/60;
  }
  elapsed+=dt;
  if(elapsed>5){save();elapsed=0;}
  paint(j,map);
  const f=new Float32Array(59).fill(-1);
  const effect=j.effects?.at(-1);
  if(j.swing&&effect){
    heading=effect.type==='spark'?Math.atan2(effect.endX-j.x,effect.endY-j.y):Math.PI/2-effect.angle;
  }
  f.set([dt,Number(j.region==='vault'),j.swing?{cleave:1,spark:2,rolling_slam:3}[j.action]:0,
    j.swing?1-j.swing/j.duration:0,heading,innerWidth/innerHeight,j.x,j.y,1]);
  patrols(j).forEach((g,i)=>{if(Number.isFinite(g.x)&&!g.cooldown)f.set([g.x,g.y,g.flash],9+i*3);});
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
