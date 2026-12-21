import { regions } from '../data/regions.js';

export function newJourney(saved={}) {
  const region=saved?.region==='vault'?'vault':'wood';
  const map=regions[region];
  const node=Number.isInteger(saved?.node)&&map.points[saved.node]?saved.node:map.start;
  const [x,y]=map.points[node];
  return {region,node,x,y,route:[],time:0,phase:0,facing:1,message:'',ttl:0,
    found:Array.isArray(saved?.found)?[...new Set(saved.found.filter(v=>typeof v==='string'))]:[]};
}

export function neighbors(map,i) {
  return map.edges.filter(edge=>edge.includes(i)).map(([a,b])=>a===i?b:a);
}

export function route(map,start,end) {
  const costs=map.points.map(()=>Infinity),prev=[],open=new Set(map.points.keys());
  costs[start]=0;
  while(open.size){
    const i=[...open].reduce((a,b)=>costs[a]<costs[b]?a:b);
    open.delete(i);
    if(i===end || !isFinite(costs[i])) break;
    const [x,y]=map.points[i];
    for(const j of neighbors(map,i)){
      const [u,v]=map.points[j], cost=costs[i]+Math.hypot(x-u,y-v);
      if(cost<costs[j]){costs[j]=cost;prev[j]=i;}
    }
  }
  if(!isFinite(costs[end]))return [];
  const path=[];
  for(let j=end;j!==start;j=prev[j])path.unshift(j);
  return path;
}

export function walkTo(j,dest) {
  const map=regions[j.region];
  if(!map.points[dest])return;
  // If already on a trail, finish the current segment or retrace it.
  if(j.route.length){
    const first=j.route[0];
    const path=route(map,j.node,dest);
    j.route=path[0]===first?path:[j.node,...path];
  }else j.route=route(map,j.node,dest);
}
export function advance(j,dt){
  j.time+=dt;
  j.ttl=Math.max(0,j.ttl-dt);
  if(!j.route.length)return false;
  const [x,y]=regions[j.region].points[j.route[0]];
  const dx=x-j.x, dy=y-j.y, d=Math.hypot(dx,dy), step=dt*70;
  j.phase+=Math.min(step,d)*.35;
  if(Math.abs(dx)>1)j.facing=Math.sign(dx);
  if(d<=step){
    j.x=x;j.y=y;j.node=j.route.shift();
    return !j.route.length;
  }
  j.x+=dx/d*step;j.y+=dy/d*step;
  return false;
}
export function hint(j,text){
  j.message=text;j.ttl=4;
}
export function interact(s){
  const j=s.journey;
  if(j.route.length||s.paused)return;
  const site=regions[j.region].sites[j.node];
  if(!site)return;
  if(site.key==="altar" && !["west","east"].every(k=>j.found.includes(k))){hint(j,"Busque as runas nos relicários a noroeste e sudeste.");return;}
  if(site.clue && !site.key)hint(j,site.clue);
  if(site.zone!==undefined){
    if(s.unlockedZones.includes(site.zone))return site.zone;
    hint(j,'Derrote o chefe anterior para entrar.');
  }else if(site.exit){
    if(site.requires&&!j.found.includes(site.requires)){
      hint(j,'Há uma cavidade na pedra. Procure um selo na capela.');
      return;
    }
    s.journey=newJourney({region:site.exit,node:site.arrival,found:j.found});
    hint(s.journey,regions[site.exit].name);
  }else if(site.key){
    if(j.found.includes(site.key)){hint(j,site.clue||'Este esconderijo já foi vasculhado.');return;}
    j.found.push(site.key);
    s.hero.gold+=site.gold||0;
    if(site.orb)s.orbs[site.orb]+=1;
    hint(j,site.reward);
  }
}

// Patrols guard short stretches of road. Their progress is local to each visit.
export function patrols(j){
  if(!j.guards){
    const roads=j.region==='wood'?
      [[6,5,'walker'],[11,16,'archer'],[21,24,'brute'],[35,36,'cultist'],[29,30,'walker'],[38,39,'archer']]:
      [[4,6,'cultist'],[11,12,'brute'],[18,20,'archer'],[23,24,'walker']];
    j.guards=roads.map(([a,b,type])=>({a,b,type,hp:50,cooldown:0,flash:0}));
  }
  return j.guards;
}
export function stepPatrols(s,dt,stats){
  const j=s.journey, map=regions[j.region];
  j.swing=Math.max(0,(j.swing||0)-dt);
  j.cooldown=Math.max(0,(j.cooldown||0)-dt);
  for(const key in j.timers)j.timers[key]=Math.max(0,j.timers[key]-dt);
  j.effects=(j.effects||[]).filter(v=>(v.life-=dt)>0);
  if(j.cut && j.swing<=j.duration*.52){
    const {damage,event}=j.cut;
    j.cut=null;
    j.effects.push(event);
    const inRange=patrols(j).filter(g=>g.hp>0&&Math.hypot(g.x-j.x,g.y-j.y)<=event.radius);
    for(const g of inRange.slice(0,6))hit(s,g,damage);
  }
  if(j.landing && j.swing<=.26){
    const {event,damage}=j.landing;
    j.landing=null;
    j.effects.push(event);
    for(const g of patrols(j)){
      if(g.hp>0&&Math.hypot(j.x-g.x,j.y-g.y)<=event.radius)hit(s,g,damage);
    }
  }
  let engaged=false;
  for(const g of patrols(j)){
    g.cooldown=Math.max(0,g.cooldown-dt);
    g.flash=Math.max(0,g.flash-dt);
    if(g.cooldown>0)continue;
    if(g.hp<=0)g.hp=50;
    const [x,y]=map.points[g.a],[u,v]=map.points[g.b];
    const t=0.5+0.36*Math.sin(j.time*.95+g.a);
    if(!g.flash){
      g.x=x+(u-x)*t;g.y=y+(v-y)*t;
      g.facing=Math.sign((u-x)*Math.cos(j.time*.95+g.a));
    }
    if(Math.hypot(g.x-j.x,g.y-j.y)>22)continue;
    if(engaged)continue;
    engaged=true;
    j.facing=g.x>=j.x?1:-1;
    if(j.cooldown<=0)trailCast(s,'cleave',stats,true);
  }
  j.engaged=engaged;
  return engaged||j.swing>0;
}

export const trailSkills={
  cleave:{key:'Q',name:'Fender',radius:36,cd:.65,duration:.48,mult:2.2},
  spark:{key:'E',name:'Centelha',radius:112,cd:2.3,duration:.42,mult:2.8},
  rolling_slam:{key:'R',name:'Impacto',radius:52,cd:4,duration:.52,mult:4}
};
function hit(s,g,damage){
  g.lastDamage=Math.min(g.hp,damage);
  g.hp-=damage;g.flash=.18;
  if(g.hp<=0){
    g.cooldown=45;s.hero.gold+=8;s.hero.kills++;
    hint(s.journey,'Patrulha derrotada · +8 de ouro');
  }
}
export function trailCast(s,id,stats,auto=false){
  const j=s.journey,def=trailSkills[id];
  if(!def||s.paused||(j.swing>0&&!j.autoSwing)||(j.timers?.[id]>0&&!auto))return false;
  const distance=g=>Math.hypot(g.x-j.x,g.y-j.y);
  const targets=patrols(j).filter(g=>g.hp>0&&!g.cooldown&&distance(g)<=def.radius)
    .sort((a,b)=>distance(a)-distance(b));
  const first=targets[0];
  if(first)j.facing=first.x>=j.x?1:-1;
  j.cut=null;
  if(id==='cleave'){
    j.backhand=!j.backhand && j.time-(j.lastCut??-10)<1.15;
    j.lastCut=j.time;
  }
  j.autoSwing=auto;
  j.action=id;
  j.duration=auto?Math.min(def.duration,Math.max(.27,.54/stats.attackSpeed)):def.duration;
  j.swing=j.duration;
  j.cooldown=auto ? Math.max(j.duration,.62/stats.attackSpeed):def.duration;
  j.timers??={};
  if(!auto)j.timers[id]=def.cd;
  const event={x:j.x,y:j.y,radius:def.radius,life:def.duration,maxLife:def.duration,
    type:id==='rolling_slam'?'slam':id,angle:first?Math.atan2(first.y-j.y,first.x-j.x):j.facing<0?Math.PI:0};
  j.effects??=[];
  j.attackAngle=event.angle;
  if(id==='cleave'){
    event.life=event.maxLife=.21;
    j.cut={event,damage:Math.max(1,stats.baseDamage*(1+stats.increasedPhys/100)*(auto?1:def.mult))};
    return true;
  }
  if(id==='rolling_slam'){
    j.landing={event,damage:Math.max(1,stats.baseDamage*(1+stats.increasedPhys/100)*def.mult)};
    return true;
  }
  if(id==='spark'){
    for(const g of targets.length?targets.slice(0,3):[{x:j.x+90*j.facing,y:j.y}]){
      j.effects.push({...event,endX:g.x,endY:g.y});
    }
  }else j.effects.push(event);
  for(const g of targets.slice(0,id==='spark'?3:6)){
    hit(s,g,Math.max(1,stats.baseDamage*(1+stats.increasedPhys/100)*(auto?1:def.mult)));
  }
  return true;
}
