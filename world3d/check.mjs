import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const model=readFileSync('world3d/assets/ranger.glb');
const gltf=JSON.parse(model.subarray(20,20+model.readUInt32LE(12)));
assert.equal(gltf.skins[0].joints.length,16);
for(const part of gltf.meshes[0].primitives){
  assert.ok('JOINTS_0' in part.attributes && 'WEIGHTS_0' in part.attributes);
}
const bytes=readFileSync('world3d/pkg/exile3d_bg.wasm');
const module = new WebAssembly.Module(bytes);
assert.ok(WebAssembly.Module.imports(module).some(i=>i.name.includes('exileStep')));
const nodes={};
global.document={getElementById(id){
  return nodes[id]??={getContext:()=>new Proxy({},{get:()=>()=>{}}),
    getBoundingClientRect:()=>({width:720,height:480,top:0,left:0})};
}};
global.window=global;
global.Image=class{};
global.innerWidth=1280;global.innerHeight=720;
const events={};
global.addEventListener=(k,fn)=>events[k]=fn;
global.localStorage={getItem:()=>null,setItem:(k,v)=>{global.saved=JSON.parse(v)}};
await import('./client.js');
const step=()=>window.exileStep(1/60,true,117,402);
const f=step();
assert.equal(f.length,59);assert.equal(f[6],117);
const press=code=>events.keydown({code,preventDefault(){}});
press('KeyD');press('KeyS');
for(let i=0;i<8;i++)step();
events.keyup({code:'KeyD'});events.keyup({code:'KeyS'});
const stopped=step();
assert.ok(stopped[6]>117 && stopped[7]>402);
for(let i=0;i<20;i++)assert.deepEqual(step().slice(6,8),stopped.slice(6,8));
press('KeyA');press('KeyW');
for(let i=0;i<8;i++)step();
events.blur();
assert.ok(Math.abs(step()[6]-117)<.001);
nodes.cleave.onclick();assert.equal(step()[2],1);
nodes.pause.onclick();assert.equal(step()[0],0);nodes.pause.onclick();
nodes.mini.onpointerdown({clientX:109,clientY:96,target:nodes.mini});
for(let i=0;i<1400;i++)assert.ok(step().every(Number.isFinite));
events.pagehide();
assert.ok(saved.journey.found.includes('seal'));
nodes.mini.onpointerdown({clientX:649,clientY:80,target:nodes.mini});
for(let i=0;i<2000;i++)step();
nodes.use.onclick();assert.equal(step()[1],1);
console.log('Module, skin, pause, skills, movement, progression and secret passage OK');

// Sample each route in the generated terrain. The top surface under the
// centreline must be flat and at the same elevation as the rig's foot origin.
const {regions}=await import('../src/data/regions.js');
for(const [name,map] of Object.entries(regions)){
  const data=readFileSync('world3d/assets/'+name+'.bin');
  assert.equal(data.length%15,0);
  const floor=new Set();
  for(let i=0;i<data.length;i+=15){
    const [x,z,y,w,d,h]=Array.from({length:6},(_,j)=>data.readInt16LE(i+2*j)/32);
    assert.ok(w>0&&d>0&&h>0);
    if(w>=5.95&&d>=5.95&&h+y===0)floor.add(Math.floor(z/6)*120+Math.floor(x/6));
  }
  let count=0;
  for(const [a,b] of map.edges){
    const [x,y]=map.points[a],[u,v]=map.points[b];
    const n=Math.ceil(Math.hypot(u-x,v-y));
    for(let i=0;i<=n;i++){
      const tile=Math.floor((x+(u-x)*i/n)/6)+120*Math.floor((y+(v-y)*i/n)/6);
      assert.ok(floor.has(tile),name+' missing floor at '+tile);
      count++;
    }
  }
  console.log(name,count,'walkable route samples verified');
}
