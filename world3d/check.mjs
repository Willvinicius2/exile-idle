import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const model=readFileSync('world3d/assets/sentinel.glb');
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
