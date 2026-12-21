import { getHeroStats } from '../core/stats.js';
import { regions } from '../data/regions.js';
import { walkTo, advance, interact, neighbors, stepPatrols, trailSkills, trailCast } from '../core/travel.js';
import { selectZone } from '../core/combat.js';
import { drawWorld, destination } from '../render/world.js';

export function createExploration(canvas,getState,save){
  const el=id=>document.getElementById(id);
  const mode=el('mode'), action=el('explore-action');
  let active=true;
  const buttons=Object.entries(trailSkills).map(([id,def])=>{
    const btn=document.createElement('button');
    btn.type='button';btn.className='btn';btn.dataset.skill=id;
    btn.onclick=()=>trailCast(getState(),id,getHeroStats(getState()));
    el('trail-skills').appendChild(btn);
    return {btn,id,def};
  });
  function switchMode(value){
    active=value;
    document.body.classList.toggle('exploring',active);
    mode.textContent=active?'Combate idle':'Explorar o mapa';
    el('world-bar').hidden=!active;
    canvas.title=active?'Toque em uma trilha ou no minimapa para caminhar':'Toque para focar, esquivar ou coletar';
    canvas.setAttribute('aria-label',canvas.title);
  }
  switchMode(true);
  mode.onclick=()=>switchMode(!active);
  function use(){
    const s=getState(),zone=interact(s);
    if(zone!==undefined){
      if(zone!==s.zoneIndex)selectZone(s,zone);
      switchMode(false);
    }
    save();
  }
  action.onclick=use;
  el('zone-list').addEventListener('click',e=>{
    if(e.target.closest('button:not(:disabled)'))switchMode(false);
  });
  function move(id){
    const s=getState(),j=s.journey;
    if(s.paused)return;
    if(id===j.node&&!j.route.length)use();
    else { j.ttl=0;walkTo(j,id); }
  }
  return {
    get active(){return active;},
    click(x,y){move(destination(getState().journey,x,y));},
    key(e){
      if(e.code==='KeyM'){switchMode(!active);return true;}
      if(!active)return false;
      const skill=buttons.find(b=>e.code==='Key'+b.def.key);
      if(skill){skill.btn.click();return true;}
      if(e.code==='KeyF'){use();return true;}
      const dir={KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]}[e.code];
      if(!dir)return false;
      e.preventDefault();
      const j=getState().journey,map=regions[j.region];
      if(j.route.length)return true;
      let best=.1,next;
      for(const id of neighbors(map,j.node)){
        const [x,y]=map.points[id],dx=x-j.x,dy=y-j.y;
        const score=(dx*dir[0]+dy*dir[1])/Math.hypot(dx,dy);
        if(score>best){next=id;best=score;}
      }
      if(next!==undefined)move(next);
      return true;
    },
    step(dt){
      const j=getState().journey;
      if(stepPatrols(getState(),dt,getHeroStats(getState()))){j.time+=dt;j.ttl=Math.max(0,j.ttl-dt);return;}
      if(advance(j,dt)){
        const site=regions[j.region].sites[j.node];
        if(site?.key||site?.clue)use();
      }
    },
    draw(){
      const s=getState(),j=s.journey,map=regions[j.region],site=map.sites[j.node];
      drawWorld(canvas,s);
      for(const {btn,id,def} of buttons){
        const cd=j.timers?.[id]||0;
        const label=def.key+' · '+def.name+(cd>0?' '+cd.toFixed(1)+'s':'');
        if(btn.textContent!==label)btn.textContent=label;
        btn.disabled=cd>0||s.paused;
      }
      const goal=j.region==='wood'?
        (j.found.includes('seal')?'Investigue o arco nas rochas a nordeste.':'Explore a capela a noroeste do vale.'):
        (j.found.includes('altar')?'Volte pela sala a sudoeste.':'Busque as runas a noroeste e sudeste. Visite o altar ao norte.');
      const update=(id,text)=>{if(el(id).textContent!==text)el(id).textContent=text;};
      update('world-title',map.name+' · '+j.found.length+'/9 descobertas');
      update('world-goal',goal);
      action.disabled=!!j.route.length||!site||s.paused;
      update('explore-action',site?.exit?'Atravessar':site?.zone!==undefined?'Entrar na zona':'Investigar');
    }
  };
}
