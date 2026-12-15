// A visão padrão da cópia local normaliza só a página exibida; o resultado precisa ser
// idêntico ao do caminho completo (todas as propostas normalizadas).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const sandbox={window:{}};
vm.runInNewContext(readFileSync(new URL('../dados/catalogo.js',import.meta.url),'utf8'),sandbox);
globalThis.window={OBM_EDITORIAL:{},OBM_PARTIDOS_DEPUTADOS:{},OBM_DATA:sandbox.window.OBM_DATA};
const {fromSnapshot}=await import('../src/data/api.js');
const cases=[{page:1,year:'2026',type:'Todos'},{page:3,year:'Todos',type:'PL'},{page:2,year:'2025',type:'PEC'},{page:1,year:'Todos',type:'Todos',keywords:'PEC'}];

test('cópia local: caminho rápido igual ao completo',()=>{
 const fast=cases.map(c=>fromSnapshot(c));
 fromSnapshot({area:'Saúde',year:'Todos',type:'Todos'}); // força a normalização completa
 const full=cases.map(c=>fromSnapshot(c));
 assert.ok(fast[0].items.length>0);
 assert.deepEqual(JSON.parse(JSON.stringify(fast)),JSON.parse(JSON.stringify(full)));
});
