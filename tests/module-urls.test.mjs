// Cada módulo do site precisa ser importado sempre pelo mesmo endereço (mesmo ?v=).
// Endereços diferentes fazem o navegador baixar e executar o arquivo duas vezes: titles.js
// (340 KB) era carregado em dobro e api.js virava duas cópias com caches separados.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,dirname,resolve,relative} from 'node:path';

const root=resolve(import.meta.dirname,'..');
const files=[];
(function walk(dir){for(const name of readdirSync(dir)){const p=join(dir,name);if(statSync(p).isDirectory())walk(p);else if(p.endsWith('.js'))files.push(p)}})(join(root,'src'));

test('cada módulo de src/ é importado por um único endereço',()=>{
 const seen=new Map(); // arquivo -> Map(endereço -> quem importa)
 for(const file of files){
  const code=readFileSync(file,'utf8');
  for(const m of code.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)){
   const [path,query='']=m[1].split('?');
   const target=relative(root,resolve(dirname(file),path));
   if(!seen.has(target))seen.set(target,new Map());
   seen.get(target).set(query,relative(root,file));
  }
 }
 const conflicts=[...seen].filter(([,v])=>v.size>1).map(([k,v])=>k+': '+[...v].map(([q,f])=>(q||'(sem ?v)')+' em '+f).join(' | '));
 assert.deepEqual(conflicts,[]);
});
