// Run at repository root after build.mjs and wasm-bindgen.
import { readFileSync as read, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const text=p=>read(p,'utf8');
const data=path=>read(path).toString('base64');
const modules=new Map();
function collect(file){
  if(modules.has(file))return;
  const source=text(file).replace(/import\s*({[^}]+})\s*from '([^']+)';/g,(_,names,rel)=>{
    const dep=new URL(rel,'https://bundle.invalid/'+file).pathname.slice(1);
    collect(dep);
    return 'const '+names+'=components["'+dep+'"];';
  });
  const names=[];
  const code=source.replace(/export (const|function|class) (\w+)/g,(_,type,name)=>{
    names.push(name);return type+' '+name;
  });
  modules.set(file,'components["'+file+'"]=(()=>{\n'+code+'\nreturn {'+names.join(',')+'};})();');
}
collect('world3d/client.js');
let client=[...modules.values()].join('\n')
 .replace("import('./pkg/exile3d.js').then(m=>m.default())","launch()")
 .replace("maps[name].src='./art/'+name+'.webp'","maps[name].src=embedded['art/'+name+'.webp']")
 .replace("location.assign('./index.html?arena')","location.hash='arena'");
const glue=text('world3d/pkg/exile3d.js').replaceAll('arg0.fetch(getStringFromWasm0(arg1, arg2))','loadAsset(getStringFromWasm0(arg1, arg2))');
const compressed=gzipSync(read('world3d/pkg/exile3d_bg.wasm'),{level:9}).toString('base64');
const contents={};
for(const f of ['art/wood.webp','art/vault.webp','world3d/assets/sentinel.glb']){
  contents[f]='data:'+(f.endsWith('glb')?'model/gltf-binary':'image/webp')+';base64,'+data(f);
}
const bundle=glue+'\nconst embedded='+JSON.stringify(contents)+';\n'+
`function loadAsset(path){
 const uri=embedded[path.replace(/^\\.\\//,'')];
 if(!uri) return Promise.resolve(new Response(null,{status:404}));
 const b=Uint8Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0));
 return Promise.resolve(new Response(b));
}
async function launch(){
 const raw=atob('${compressed}');
 const bytes=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return __wbg_init({module_or_path:await new Response(stream).arrayBuffer()});
}
const components={};
`+client;
const base=text('Exile-Idle.html').replace('<div class="travel">','<div class="travel"><a id="open3d" class="btn" href="#world">Explorar em 3D</a>')
 .replace('new URLSearchParams(location.search).has("arena")','location.hash==="#arena"')
;
const out=text('3d.html').replace('./index.html?arena','#arena').replace('./index.html','#classic')
 .replace('<script type="module" src="./world3d/client.js"></script>',()=>
 `<script type="module">
window.addEventListener('hashchange',()=>location.reload());
if(['#arena','#classic'].includes(location.hash)){
 const encoded=atob('${Buffer.from(base).toString('base64')}');
 const html=new TextDecoder().decode(Uint8Array.from(encoded,c=>c.charCodeAt(0)));
 const page=new DOMParser().parseFromString(html,'text/html');
 const code=page.querySelector('script').textContent;
 page.querySelector('script').remove();
 document.head.replaceChildren(...page.head.childNodes);
 document.body.replaceChildren(...page.body.childNodes);
 const start=document.createElement('script');
 start.textContent=code;
 document.body.appendChild(start);
}
</script>
 <script type="module">${bundle.replace('const components={};',"if(!['#arena','#classic'].includes(location.hash)){const components={};").replaceAll('</script>', '<\\/script>')}
 }
 </script>`);
writeFileSync('Exile-Idle-3D.html',out);
