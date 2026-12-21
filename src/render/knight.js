// Joint locations are in world units, with the origin between the boots.
const tau=Math.PI*2;
const mix=(a,b,t)=>a+(b-a)*t;
function bend(a,b,length,side){
  const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y)||.01;
  const h=side*Math.sqrt(Math.max(0,length*length-d*d*.25))/d;
  return [(a[0]+b[0])*.5+y*h,(a[1]+b[1])*.5-x*h];
}
export function pose(u){
  const time=u.clock??u.animPhase??0;
  const p=u.stride??0,run=u.moving?1:0;
  const roll=u.roll>0?1-u.roll/.28:0;
  const t=u.attackSwingTimer>0?1-u.attackSwingTimer/(u.duration||.33):1;
  const action=t<1?u.action:'';
  const slash=action==='cleave',cast=action==='spark',slam=action==='rolling_slam';
  const swing=slash?Math.sin(Math.PI*t):0;
  const power=slam?Math.sin(Math.PI*t):0;
  const push=cast?Math.sin(Math.PI*t):0;
  const tuck=Math.sin(roll*Math.PI);
  const hip=[2*swing,-15-Math.abs(Math.sin(p))*1.6*run+power*3+tuck*4];
  const chest=[hip[0]+1.6*run+3*swing+push-(u.hitFlash>0?2:0),hip[1]-9+.52*Math.sin(time*3.4)+power*2+tuck*3];
  const legs=[-1,1].map(side=>{
    const cycle=p+(side<0?Math.PI:0);
    const ankle=[side*(3.8+2*swing)+run*6.5*Math.sin(cycle),-1.7-run*5*Math.max(0,Math.cos(cycle))-tuck*5-(u.z>0?3:0)];
    const socket=[hip[0]+side*1.65,hip[1]];
    return [socket,bend(socket,ankle,7.8,1),ankle];
  });
  const hand=[chest[0]+6-run*4*Math.sin(p)+swing*4-power*5,chest[1]+6-12*power-5*swing];
  const sword=slash?mix(-2.2,1.05,Math.min(1,t*1.65))-.95*t*t:
    slam?-1.56+2.42*Math.min(1,t*1.6):.12+.12*Math.sin(time*3)+.29*run*Math.sin(p);
  return {time,p,run,hip,chest,legs,hand,sword,roll,t,push,power,swing,tuck,cast,slash,slam};
}
export function knight(c,u,ghost){
  const {time,p,run,hip,chest,legs,hand,sword,roll,t,push,power,swing,tuck,cast,slash,slam}=pose(u);
  const edge='#071325',gold='#f4c278',ice='#a1ffff';
  function grad(a,b,colors){
    const g=c.createLinearGradient(...a,...b);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  const metal=(x,y,w)=>grad([x,y],[x+w,y+1],['#1a2c4a','#688ba2','#f8ffff','#91acbc','#304565']);
  function fill(color,stroke=edge,width=.48){
    c.fillStyle=color;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function poly(points,color,stroke=edge,width){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();fill(color,stroke,width);
  }
  function dot(x,y,r,color,stroke=edge){
    c.beginPath();c.arc(x,y,r,0,tau);fill(color,stroke);
  }
  function armor(a,b,w){
    c.save();c.translate(...a);c.rotate(Math.atan2(b[1]-a[1],b[0]-a[0])-Math.PI/2);
    const d=Math.hypot(b[0]-a[0],b[1]-a[1]);
    poly([[-w,0],[w,0],[w*.68,d],[-w*.72,d]],metal(-w,0,w*2));
    poly([[-w,.6],[w,.6],[w,1.5],[-w,1.5]],gold,edge,.22);c.restore();
  }
  c.save();c.translate(u.x,u.y);c.lineJoin='round';c.lineCap='round';
  if(!ghost){
    c.beginPath();c.ellipse(0,0,11,3.2,0,0,tau);fill('#02091696','#6bf4ea99',.55);
  }
  c.scale(u.facing<0?-1:1,1);
  c.translate(0,-(u.z||0));
  if(roll){c.translate(0,-14-tuck*4);c.rotate(tau*roll);c.translate(0,14);}
  const [x,y]=chest;
  // Five free folds trail the shoulders with a phase lag toward the hem.
  const hem=Array.from({length:6},(_,i)=>[
    x-20+2.9*i-7*run+Math.sin(time*4+i*.55)*1.6,
    y+14+i%2*2.1+Math.sin(time*5+i*.8)*1.8-4*run]);
  for(let i=0;i<5;i++){
    c.beginPath();c.moveTo(x-3+i*.6,y-3);
    c.bezierCurveTo(x-10,y,x-8-i,y+8,...hem[i]);
    c.lineTo(...hem[i+1]);c.quadraticCurveTo(x-5,y+9,x+i*.5,y);
    fill(grad([x,y],hem[i],['#ff7050','#b61c34',i%2?'#64132e':'#e43837']),'#70152c',.24);
  }
  const far=[x+5+run*3*Math.sin(p)+push*7,y+5-8*push];
  const arm=[x+2,y];
  const elbow=bend(arm,far,5.1,-1);
  armor(arm,elbow,1.8);armor(elbow,far,1.65);dot(...far,1.7,metal(far[0]-2,far[1],4));
  for(const [a,k,b] of legs){
    armor(a,k,2.35);armor(k,b,2.05);dot(...k,2.05,metal(k[0]-2,k[1],4));
    c.save();c.translate(...b);
    poly([[-1.9,-1],[1.5,-1.4],[4.4,.3],[4.5,1.65],[-2,1.65]],metal(-2,0,6));c.restore();
  }
  c.save();c.translate(x,y);
  poly([[-5,-2],[4,-2],[5,3],[2,10],[-4,10],[-5,4]],metal(-5,0,10));
  for(let i=0;i<3;i++)poly([[-4,4+i*2],[0,6+i*2],[4,4+i*2],[3,6+i*2],[0,8+i*2],[-4,6+i*2]],metal(-4,5,8));
  poly([[-5,9],[4,9],[4,11],[-5,11]],'#552c26');dot(0,10,1.25,gold);
  poly([[-5,11],[3,11],[5,17],[0,15],[-5,17]],'#97223b',gold,.35);
  // Crested great helm, visor slit and gorget.
  c.rotate(-.07+.16*swing);
  c.beginPath();c.moveTo(-1,-9);c.quadraticCurveTo(-6,-15,-13,-6+Math.sin(time*6)*2);
  c.quadraticCurveTo(-8,-10,-2,-6);fill('#ed4735','#63182a');
  poly([[-4,-7],[-1,-10],[2,-10],[4,-7],[4,-3],[2,-.3],[-3,-2]],metal(-4,-8,8));
  poly([[-1,-6],[4.6,-6.6],[4,-4.8],[.3,-4]],edge);
  poly([[.4,-5.5],[4,-6],[2.8,-5.2],[.6,-4.8]],ice,null);
  poly([[1,-10.4],[2.2,-10],[3,-6.3],[1.6,-6.1]],gold);
  poly([[-5,-3],[3,-1],[4,.5],[-3,1.2],[-6,0]],'#b52132');
  c.restore();
  const shoulder=[x-3,y+.7],joint=bend(shoulder,hand,5.7,-1);
  armor(shoulder,joint,2.2);armor(joint,hand,1.9);
  poly([[x-8,y+2],[x-6,y-2],[x-3,y-3],[x,y-1],[x+.5,y+2],[x-4,y+4]],metal(x-8,y,9),gold,.6);
  dot(x-4,y+.6,1.3,'#2aecfa',edge);
  c.save();c.translate(...hand);c.rotate(sword);
  if(slash||slam){
    c.globalCompositeOperation='lighter';c.beginPath();c.moveTo(0,0);c.arc(0,0,20,-1.2,0);
    fill(slam?'#ff6a194f':'#58dfff54',null);c.globalCompositeOperation='source-over';
  }
  poly([[-3,-.5],[4,-.5],[4,.5],[-3,.5]],gold);
  poly([[2,-4],[4,-2],[4,2],[2,4],[2.4,0]],gold);
  c.shadowColor=slam?'#ff701a':'#46dfff';c.shadowBlur=7;
  poly([[4,-1.35],[17,-.88],[22,0],[17,1],[4,1.35]],slam?'#ff9947':'#39cae5','#dcffff',.45);
  poly([[4,-1.15],[22,0],[4,0]],'#f4ffff',null);
  c.restore();dot(...hand,1.65,metal(hand[0]-2,hand[1],4));
  if(cast){
    c.shadowColor='#32afff';c.shadowBlur=15;
    dot(...far,2+3*push,'#89ffff','#fff');
    c.beginPath();c.arc(...far,8*push,t*6,t*6+5);c.strokeStyle=ice;c.lineWidth=.8;c.stroke();
  }
  c.restore();
  return true;
}
