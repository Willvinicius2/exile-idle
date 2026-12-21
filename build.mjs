// Bundle this game's named ES module imports for a self-contained offline copy.
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
const read=file=>readFileSync(file,'utf8');
const modules=new Map();
function bundle(file){
  if(modules.has(file)) return;
  let source=read(file).replace(/import\s*({[^}]+})\s*from '([^']+)';/g,(_,names,rel)=>{
    const id=join(dirname(file),rel);
    bundle(id);
    return 'const '+names+'=modules["'+id+'"];';
  });
  const names=[];
  source=source.replace(/export (const|function|class) (\w+)/g,(_,type,name)=>{
    names.push(name);
    return type+' '+name;
  });
  for(const asset of ['arena','units','wood','vault']){
    const url='./art/'+asset+'.webp';
    if(source.includes(url))source=source.replace(url,'data:image/webp;base64,'+readFileSync(url).toString('base64'));
  }
  modules.set(file,'modules["'+file+'"]=(()=>{\n'+source+'\nreturn {'+names.join(',')+'};})();');
}
bundle('src/main.js');
writeFileSync('Exile-Idle.html',read('index.html')
  .replace(/<a [^>]*id="open3d"[^>]*>[^<]*<\/a>/,'')
  .replace('<link rel="stylesheet" href="./styles.css" />',()=>'<style>'+read('styles.css')+'</style>')
  .replace('<script type="module" src="./src/main.js"></script>',()=>'<script>"use strict";const modules={};\n'+[...modules.values()].join('\n')+'</script>'));
