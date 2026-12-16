// Resumo gerado por IA a partir do texto integral (tabela resumos_ia, preenchida por
// scripts/resumir_propostas.py). Só substitui o resumo automático; o texto validado
// pela redação continua com prioridade.
import {changeSectionFor,hasValidatedEditorial,AI_NOTICE_HTML} from './components.js?v=foco-resumo-ia-3';
import {hasCuratedTitle} from '../lib/titles.js?v=editorial-titles-lote-037-inclusoes-005-fix1';
import {rememberAiTitles} from '../lib/ai-titles.js';

const URL_RESUMOS='https://ltihbrlamevhmjjlsphc.supabase.co/rest/v1/resumos_ia';
const KEY='sb_publishable_SoAeylRxXXv38jw34drQFA_nbgItFPE';
const COLS='titulo,resumo,hoje,proposta,pontos,areas,modelo,gerado_em';
// Versão do texto que o resumo descreve (migration 20261119). Sem as colunas, lê sem elas.
const VERSION_COLS=',fonte_url,texto_versao,texto_data,texto_orgao';
let versionColumns=true;
const cache=new Map();   // id -> linha ou null
const pending=new Map(); // id -> Promise
let activeId=null;

export function stopAiSummary(){activeId=null;setAiFooterNotice(false)}

// Aviso de "Resumo gerado por IA" no rodapé da página, só enquanto a ficha aberta usa o resumo da IA.
export function setAiFooterNotice(show,doc=globalThis.document){
  if(!doc)return;
  let note=doc.getElementById('aiFooterNote');
  if(!show){note?.remove();return}
  if(note)return;
  const box=doc.querySelector('footer .footer-inner--source');
  if(!box)return;
  note=doc.createElement('p');
  note.id='aiFooterNote';note.className='source-footer ai-footer-note';note.setAttribute('role','note');
  note.innerHTML=AI_NOTICE_HTML;
  box.appendChild(note);
}

export async function fetchAiSummary(id,{fetchImpl=globalThis.fetch}={}){
  const url=cols=>URL_RESUMOS+'?'+new URLSearchParams({select:cols,proposicao_id:'eq.'+Number(id),limit:'1'}).toString();
  const headers={apikey:KEY,Accept:'application/json'};
  let res=await fetchImpl(url(COLS+(versionColumns?VERSION_COLS:'')),{headers});
  if(res.status===400&&versionColumns){versionColumns=false;res=await fetchImpl(url(COLS),{headers})}
  if(!res.ok)return null;
  const rows=await res.json();
  const row=Array.isArray(rows)?rows[0]:null;
  return row&&typeof row.resumo==='string'&&row.resumo.trim()?row:null;
}

function apply(p){
  const row=cache.get(Number(p.id));
  const section=document.querySelector('.change-section');
  if(!row||!section||section.dataset.ai==='1')return;
  section.outerHTML=changeSectionFor(p,row);
  const fresh=document.querySelector('.change-section');
  if(fresh)fresh.dataset.ai='1';
  setAiFooterNotice(true);
  applyDetailTitle(p,row);
  document.dispatchEvent(new CustomEvent('oquemuda:changesection'));
}

// Título curto da IA: só onde a redação não escreveu um título à mão.
export function aiTitleFor(p,row){
  const t=typeof row?.titulo==='string'?row.titulo.trim():'';
  if(!t||hasCuratedTitle(Number(p?.id))||hasValidatedEditorial(p))return '';
  return t;
}
function applyDetailTitle(p,row){
  const t=aiTitleFor(p,row),h=document.getElementById('detailTitle');
  if(!t||!h)return;
  h.textContent=t;h.classList.remove('long');h.dataset.fonte='ia';
  setTimeout(()=>{if(activeId===Number(p.id))document.title=t+' — O que muda?'},0);
}

// Cards da lista e do carrossel: busca os títulos curtos de uma vez, por página.
const titleCache=new Map(); // id -> titulo ou ''
export async function fetchAiTitles(ids,{fetchImpl=globalThis.fetch}={}){
  const want=[...new Set(ids.map(Number))].filter(id=>Number.isInteger(id)&&id>0&&!titleCache.has(id));
  if(!want.length)return titleCache;
  const q=new URLSearchParams({select:'proposicao_id,titulo',proposicao_id:'in.('+want.join(',')+')',titulo:'not.is.null'});
  try{
    const res=await fetchImpl(URL_RESUMOS+'?'+q.toString(),{headers:{apikey:KEY,Accept:'application/json'}});
    const rows=res.ok?await res.json():[];
    for(const id of want)titleCache.set(id,'');
    for(const r of Array.isArray(rows)?rows:[])if(r?.titulo)titleCache.set(Number(r.proposicao_id),String(r.titulo).trim());
    rememberAiTitles([...titleCache.entries()].filter(([id])=>want.includes(id)));
  }catch{}
  return titleCache;
}
/**
 * Resumo e áreas afetadas da IA para os destaques ("Propostas em foco"), numa só consulta.
 * Retorna Map id -> {resumo, areas}; falha ou ausência devolve o Map vazio (o card fica como antes).
 */
const highlightCache=new Map(); // id -> {resumo, areas} ou null (sem resumo)
/** Resumo da IA já conhecido para um destaque (undefined se ainda não consultado). */
export function cachedAiHighlight(id){return highlightCache.get(Number(id))}
export async function fetchAiHighlights(ids,{fetchImpl=globalThis.fetch}={}){
  const all=[...new Set(ids.map(Number))].filter(id=>Number.isInteger(id)&&id>0);
  const out=new Map();
  for(const id of all){const r=highlightCache.get(id);if(r)out.set(id,r)}
  const want=all.filter(id=>!highlightCache.has(id));
  if(!want.length)return out;
  const q=new URLSearchParams({select:'proposicao_id,resumo,areas',proposicao_id:'in.('+want.join(',')+')',resumo:'not.is.null'});
  try{
    const res=await fetchImpl(URL_RESUMOS+'?'+q.toString(),{headers:{apikey:KEY,Accept:'application/json'}});
    const rows=res.ok?await res.json():[];
    for(const r of Array.isArray(rows)?rows:[]){
      const resumo=typeof r?.resumo==='string'?r.resumo.trim():'';
      if(!resumo)continue;
      const areas=Array.isArray(r.areas)?r.areas.filter(a=>typeof a==='string'&&a.trim()).map(a=>a.trim()).slice(0,4):[];
      out.set(Number(r.proposicao_id),{resumo,areas});
    }
    // Só marca "sem resumo" quando a consulta respondeu; falha de rede tenta de novo na próxima vez.
    if(res.ok)for(const id of want)highlightCache.set(id,out.get(id)||null);
  }catch{}
  return out;
}
/**
 * Busca os títulos curtos antes de desenhar a lista, sem atrasá-la: espera no máximo
 * `limite` ms. O que não chegar a tempo continua sendo trocado depois, como antes.
 */
export function prefetchAiTitles(ids,{limite=700,fetchImpl=globalThis.fetch}={}){
  return Promise.race([fetchAiTitles(ids,{fetchImpl}).catch(()=>null),new Promise(r=>setTimeout(r,limite))]);
}
// Cards da lista, card grande dos destaques (sem revisão da redação: h3.auto) e relacionadas.
export const CARD_TITLE_SELECTOR=['.card:not(.reviewed) h3','.editorial-feature h3.auto','.related-card h3']
 .map(h=>h+' a[href^="#/tema/"]:not([data-ai-title])').join(', ');
async function applyCardTitles(root=document){
  const links=[...root.querySelectorAll(CARD_TITLE_SELECTOR)];
  if(!links.length)return;
  for(const a of links)a.dataset.aiTitle='pending';
  const id=a=>Number(a.getAttribute('href').split('/').pop());
  const cache=await fetchAiTitles(links.map(id));
  for(const a of links){
    const t=cache.get(id(a));
    a.dataset.aiTitle=t?'1':'0';
    if(t&&!hasCuratedTitle(id(a))&&a.textContent!==t){a.title=a.textContent;a.textContent=t}
    a.removeAttribute('data-ai-wait');
  }
}
let timer=null;
export function watchCardTitles(root=document.querySelector('main')||document.body){
  if(!root||typeof MutationObserver==='undefined')return;
  const run=()=>{clearTimeout(timer);timer=setTimeout(()=>applyCardTitles(root),120)};
  new MutationObserver(run).observe(root,{childList:true,subtree:true});
  run();
}

export function mountAiSummary(p){
  const id=Number(p?.id);
  if(!Number.isInteger(id)||id<=0||hasValidatedEditorial(p))return;
  activeId=id;
  if(cache.has(id)){apply(p);return}
  if(!pending.has(id)){
    pending.set(id,fetchAiSummary(id).catch(()=>null).then(row=>{cache.set(id,row);pending.delete(id)}));
  }
  pending.get(id).then(()=>{if(activeId===id)apply(p)});
}
