// Deterministic landscape. Units match the 720 x 480 travel graph.
import {regions} from '../src/data/regions.js';
import {writeFileSync} from 'node:fs';
let seed=821376;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const pick=a=>a[Math.floor(random()*a.length)];
const stone=['495269','64718a','53627a','697689'], moss=['2b7962','40935e','428d49','337d56'], grass=['639d46','78af46','90bb50','60a855'];
const pieces=[];
function box(x,z,y,w,d,h,color){
  pieces.push([x,z,y,w,d,h,parseInt(color,16)]);
}
function distance(map,x,z){
  let best=1e9;
  for(const [i,j] of map.edges){
    const [a,b]=map.points[i],[c,d]=map.points[j],u=c-a,v=d-b;
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)));
    best=Math.min(best,(x-a-t*u)**2+(z-b-t*v)**2);
  }
  return Math.sqrt(best);
}
function pine(x,z,y){
  const scale=.65+.55*random(),gold=random()<.18;
  box(x,z,y,4,4,23*scale,'633736');
  const palette=gold?['b24224','d86a22','ec922e','ffbf46']:['154c49','136750','21875b','4eac61'];
  for(let i=0;i<4;i++){
    const w=scale*[19,16,12,6][i],h=y+(9+i*6)*scale;
    box(x,z,h,w,w*.63,7*scale,palette[i]);
    box(x,z,h+.55,w*.62,w,7*scale,palette[i]);
  }
}
function crystals(x,z,h){
  for(let i=-1;i<=1;i++){
    const y=h+(i===0?15:6)+random()*6;
    box(x+i*4,z+i*2,h,4,4,y-h,'7546c1');
    box(x+i*4,z+i*2,y,3,3,3,'ba8bff');
    box(x+i*4,z+i*2,y+3,1.75,1.75,2,'eaaaff');
  }
}
function arch(x,z,vault){
  for(const sign of [-1,1]){
    for(let j=0;j<6;j++)box(x+sign*14,z,j*5,7,8,4.9,pick(stone));
    for(const y of [0,22,29])box(x+sign*14,z,y,9,10,2,'9497a1');
    box(x+sign*14,z+5,15,2,2,6,vault?'cd79ff':'4dfdde');
  }
  for(let i=-2;i<=2;i++)box(x+i*6,z,30,5.9,8,5,pick(stone));
  box(x,z,34,22,7,3,'8897a5');box(x,z+4,29,5,2,6,'fccc65');
}
function camp(x,z){
  for(const sign of [-1,1]){
    box(x+sign*12,z,0,2,22,14,'5d3131');
    for(let i=0;i<6;i++)box(x+sign*(12-i*2),z,10+i*2,3,25,2.4,i%2?'bf3d2d':'e96634');
  }
  box(x,z-9,0,23,2,12,'70322c');box(x,z,21,2,27,2,'f3b857');
  for(let i=0;i<8;i++)box(x+18+5*Math.cos(i*.785),z+13+5*Math.sin(i*.785),0,3,3,2,pick(stone));
  box(x+18,z+13,0,6,6,4,'f64d17');box(x+18,z+13,4,3,3,4,'ffe459');
}
for(const [name,map] of Object.entries(regions)){
  const vault=name==='vault',start=pieces.length;
  for(let x=3;x<720;x+=6)for(let z=3;z<480;z+=6){
    const d=distance(map,x,z);
    const noise=Math.sin(x*.056)+Math.cos(z*.071)+Math.sin((x-z)*.038)+random()*.7;
    if(vault){
      if(d<19+noise){
        box(x,z,-13,5.98,5.98,13,pick(['50536d','5d5976','625f80','565775']));
        if(d>15&&random()<.24)box(x,z,0,5,5,2,pick(stone));
      }else if(d>29&&random()<.034)crystals(x,z,-11);
      else if(d>39&&noise>1.9)box(x,z,-15,6,6,20+Math.floor(noise)*2,'323456');
      continue;
    }
    const road=d<10+noise*1.5, shore=d>28&&noise<-.95;
    const h=d<22?0:shore?-4:Math.floor((d-21)/12)*3+Math.max(0,Math.floor(noise))*2;
    const color=road?pick(['bb8858','cf9f62','d6a970','bd915c']):shore?pick(['167e95','199dab','209dab','198b9f']):pick(noise>.05?grass:moss);
    box(x,z,-7,6,6,h+7,color);
    if(road&&random()<.14)box(x+1,z-1,0,2.3,1,.16,'edc58a');
    if(shore&&random()<.17)box(x,z,h,4,.65,.2,'86eeed');
    if(d>35&&!shore&&x%18===9&&z%18===9&&random()<.65)pine(x,z,h);
    else if(d>24&&!shore&&random()<.09)box(x,z,h,5,5,3+random()*5,pick(stone));
    else if(!road&&!shore&&random()<.22){
      box(x,z,h,.65,.65,2.1,'21643b');
      box(x,z,h+2,1.5,1.5,1.3,pick(['ffbd36','ff7859','fff6c9','b87df5','92da48']));
    }
  }
  if(vault)box(360,240,-18,720,480,1,'18132f');
  else camp(107,375);
  for(const [id,site] of Object.entries(map.sites)){
    const [x,z]=map.points[id];
    if(site.exit||site.zone!==undefined||site.key==='seal'||site.key==='altar')arch(x,z-10,vault);
    else if(site.key){
      box(x+6,z-6,0,9,6,5,'8a4126');box(x+6,z-6,5,9,6,1,'ffc04b');
      box(x+6,z-2.9,3,2,1,2,'ffe788');
    }
  }
  for(const [i,[x,z]] of map.points.entries()){
    if(i%4!==1)continue;
    box(x-12,z-11,0,2,2,10,'4a3544');box(x-12,z-11,10,4,4,4,vault?'be81ff':'ffdf70');
    box(x-12,z-11,14,5,5,1,'473449');
  }
  console.log(name,pieces.length-start);
  const bytes=Buffer.alloc((pieces.length-start)*15);
  pieces.slice(start).forEach((row,i)=>{
    for(let j=0;j<6;j++)bytes.writeInt16LE(Math.round(row[j]*32),15*i+2*j);
    bytes.writeUIntBE(row[6],15*i+12,3);
  });
  writeFileSync(new URL('assets/'+name+'.bin',import.meta.url),bytes);
}
