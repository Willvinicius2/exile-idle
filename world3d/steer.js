// World-space corridors around the painted paths. Project onto the closest
// segment so that diagonal movement slides along a wall instead of snagging.
export function steer(j,map,dx,dy,dt){
  const len=Math.hypot(dx,dy);
  if(!len)return;
  const x=j.x+dx*dt*70/len, y=j.y+dy*dt*70/len;
  let min=Infinity,ax=j.x,ay=j.y;
  const width=j.region==='vault'?13:17;
  for(const [a,b] of map.edges){
    const [u,v]=map.points[a], [p,q]=map.points[b];
    const vx=p-u,vy=q-v;
    const t=Math.max(0,Math.min(1,((x-u)*vx+(y-v)*vy)/(vx*vx+vy*vy||1)));
    const cx=u+t*vx,cy=v+t*vy;
    const dist=(x-cx)**2+(y-cy)**2;
    if(dist<min){min=dist;ax=cx;ay=cy;}
  }
  const fraction=Math.min(1,width/Math.sqrt(min||1));
  j.x=ax+(x-ax)*fraction;j.y=ay+(y-ay)*fraction;
  if(dx)j.facing=Math.sign(dx);
  j.route.length=0;
  let closest=Infinity;
  map.points.forEach(([px,py],i)=>{
    const d=(px-j.x)**2+(py-j.y)**2;
    if(d<closest){closest=d;j.node=i;}
  });
}
export function atSite(j,map){
  const [x,y]=map.points[j.node];
  return !j.route.length&&Math.hypot(j.x-x,j.y-y)<15;
}
