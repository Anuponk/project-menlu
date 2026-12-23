#!/usr/bin/env node
// Compact, anonymised incident diagnosis for agents (#1447). Local, deterministic, no collection.
// Input: a JSON file already obtained through the existing authorised paths, e.g. the cockpit
// incident response of #534 ({timeline, signatures}), plus optional bounded aggregates:
//   context: {app_version, platform, browser, profile:{type, bytes, quests}}
//   requests: [{rpc, status, ms, count}]   (from an aggregated, bounded log query, #1158)
// Usage: npm run -s agent:diag -- <file.json> | --stdin [--json]
// Output: an allow-list only. Identifiers, free text, tokens and raw rows are never printed.
import fs from 'node:fs';
import {buildIncidentInvestigation} from '../src/ui/incident-investigation.js';
import {DIAGNOSTIC_PLATFORMS,DIAGNOSTIC_BROWSERS} from '../src/persistence/diagnostic-reporter.js';

const pick=(values,value,fallback='inconnu')=>values.includes(value)?value:fallback;
const version=v=>typeof v==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}(?:\+\d{1,9})?$/.test(v)?v:'inconnue';
const num=v=>Number.isFinite(+v)&&+v>=0?+v:null;
const bucketKb=b=>b==null?'inconnue':b<100e3?'< 100 ko':b<500e3?'100–500 ko':b<1e6?'500 ko–1 Mo':'> 1 Mo';
const bucketN=n=>n==null?'inconnu':n<100?'< 100':n<1000?'100–1 000':'> 1 000';
const STATEMENT_TIMEOUT_MS=8000; // role authenticated (#1344)

// Code families → hypotheses, the tests that cover them and known tickets. Hypotheses, never verdicts.
const LEADS=[
  {test:e=>e.requests.some(r=>r.ms>=STATEMENT_TIMEOUT_MS||r.status===500||r.status===57014),
   lead:r=>`RPC au-delà du délai de ${STATEMENT_TIMEOUT_MS/1000} s ou en erreur 500 : ${r.slowRpcs.join(', ')||'?'} (déjà vu : #1344 réconciliation d'un gros profil, #1410 base saturée)`,
   tests:['scripts/cloud-persistence-regression-tests.mjs','scripts/fixtures/commit-guards-bounded.sql'],
   next:r=>`git grep -n "function public.${r.slowRpcs[0]||'lumen_…'}(" -- supabase/migrations | tail -3`},
  {test:e=>e.events.filter(x=>x.kind==='conflict'||x.code==='sync_conflict').length>=3,
   lead:()=>'Conflit répété sans issue (réconciliation qui boucle) : même motif que #1344',
   tests:['scripts/cloud-unsynced-recovery-tests.mjs','scripts/cloud-profile-transitions-tests.mjs'],next:()=>'node scripts/cloud-profile-transitions-tests.mjs'},
  {test:e=>e.events.some(x=>/^(?:sync_write_failed|hydration_blocked|hydration_failed)$/.test(x.code)),
   lead:()=>'Écriture ou lecture du profil cloud refusée : vérifier la taille du profil et le délai serveur avant le client (#1410)',
   tests:['scripts/cloud-hydration-mirror-session-tests.mjs','scripts/canonical-outbox-recovery-tests.mjs'],next:()=>'node scripts/canonical-outbox-recovery-tests.mjs'},
  {test:e=>e.events.some(x=>x.code.startsWith('outbox_')),
   lead:()=>'File d\'attente locale (outbox) : victoire capturée mais pas encore accusée',
   tests:['scripts/canonical-outbox-recovery-tests.mjs'],next:()=>'node scripts/canonical-outbox-recovery-tests.mjs'},
  {test:e=>e.events.some(x=>x.kind==='quota'||x.kind==='storage'),
   lead:()=>'Stockage local saturé ou refusé (quota)',tests:['scripts/cloud-local-quota-tests.mjs'],next:()=>'node scripts/cloud-local-quota-tests.mjs'},
  {test:e=>e.events.some(x=>x.code.startsWith('guided_')),
   lead:()=>'Transition guidée (erreur, annulation, saisie bloquée)',tests:['scripts/learning-browser-tests.mjs'],next:()=>'node scripts/learning-browser-tests.mjs'},
  {test:e=>e.events.some(x=>/runtime_exception|unhandled_rejection|resource_failed/.test(x.code)),
   lead:()=>'Exception côté client sans message (non collecté) : reproduire sur la même version et le même navigateur',tests:[],next:()=>'npm run -s agent:context -- <ticket>'},
];

export function sanitize(input){
  const raw=input&&typeof input==='object'?input:{};
  const ignored=new Set();
  const known=new Set(['timeline','signatures','context','requests']);
  for(const k of Object.keys(raw))if(!known.has(k))ignored.add(k);
  const inv=buildIncidentInvestigation({timeline:raw.timeline,signatures:raw.signatures});
  const dropped=(Array.isArray(raw.timeline)?Math.min(100,raw.timeline.length):0)-inv.episodes.reduce((n,e)=>n+e.events.length,0);
  const ctx=raw.context&&typeof raw.context==='object'?raw.context:{};
  for(const k of Object.keys(ctx))if(!['app_version','platform','browser','profile'].includes(k))ignored.add('context.'+k);
  const p=ctx.profile&&typeof ctx.profile==='object'?ctx.profile:{};
  const firstEvent=inv.episodes[0]?.events[0];
  const context={
    version:ctx.app_version?version(ctx.app_version):(firstEvent?.app_version&&firstEvent.app_version!=='unknown'?firstEvent.app_version:'inconnue'),
    platform:ctx.platform?pick(DIAGNOSTIC_PLATFORMS,ctx.platform):firstEvent?.platform||'inconnue',
    browser:ctx.browser?pick(DIAGNOSTIC_BROWSERS,ctx.browser):firstEvent?.browser||'inconnu',
    profile:pick(['guest','account','premium'],p.type),size:bucketKb(num(p.bytes)),quests:bucketN(num(p.quests))};
  const requests=[];
  for(const r of (Array.isArray(raw.requests)?raw.requests:[]).slice(0,50)){
    const rpc=typeof r?.rpc==='string'&&/^(?:public\.)?lumen_[a-z0-9_]{2,60}$/.test(r.rpc)?r.rpc.replace(/^public\./,''):null;
    if(!rpc){ignored.add('requests[].rpc non conforme');continue}
    requests.push({rpc,status:Number.isInteger(r.status)?r.status:null,ms:num(r.ms),count:Number.isInteger(r.count)&&r.count>0?r.count:1});
  }
  const events=inv.episodes.flatMap(e=>e.events);
  return {context,episodes:inv.episodes,events,signatures:inv.signatures,requests,dropped:Math.max(0,dropped),ignored:[...ignored].sort()};
}

export function diagnose(input){
  const s=sanitize(input);
  const slowRpcs=[...new Set(s.requests.filter(r=>r.ms>=STATEMENT_TIMEOUT_MS||r.status===500||r.status===57014).map(r=>r.rpc))];
  const leads=LEADS.filter(l=>l.test(s)).map(l=>({text:l.lead({slowRpcs}),tests:l.tests.filter(t=>fs.existsSync(t)),next:l.next({slowRpcs})}));
  const missing=[];
  if(s.context.version==='inconnue')missing.push('version de l\'app');
  if(s.context.platform==='inconnue')missing.push('plateforme');
  if(s.context.profile==='inconnu')missing.push('type de profil');
  if(!s.events.length)missing.push('chronologie (aucun événement valide)');
  if(!s.requests.length)missing.push('latences serveur (agrégat de logs borné, #1158)');
  return {...s,slowRpcs,leads,missing};
}

export function render(d,{maxEvents=12}={}){
  const L=['# Diagnostic compact (anonymisé, liste blanche)',
    `Contexte : version ${d.context.version} · ${d.context.platform} · ${d.context.browser} · profil ${d.context.profile} · taille ${d.context.size} · quêtes ${d.context.quests}`];
  L.push('','## Chronologie bornée (ordre de session, sans identifiant ni date)');
  d.episodes.slice(0,3).forEach((ep,i)=>{
    L.push(`Épisode ${i+1} (${ep.events.length} événements)`);
    // Collapse repeats: same code/stage/kind in a row.
    const rows=[];for(const e of ep.events){const k=`${e.code} · ${e.stage} · ${e.kind}`;const last=rows.at(-1);if(last?.k===k)last.n++;else rows.push({k,n:1})}
    for(const r of rows.slice(0,maxEvents))L.push(`- ${r.k}${r.n>1?` ×${r.n}`:''}`);
    if(rows.length>maxEvents)L.push(`- … ${rows.length-maxEvents} lignes de plus`);
  });
  if(!d.episodes.length)L.push('- (aucun événement valide)');
  if(d.requests.length){L.push('','## Requêtes serveur (agrégat fourni)');
    const by=new Map();for(const r of d.requests){const k=r.rpc;const c=by.get(k)||{rpc:k,n:0,max:0,err:0};c.n+=r.count;c.max=Math.max(c.max,r.ms||0);if(r.status>=500)c.err+=r.count;by.set(k,c)}
    for(const c of [...by.values()].sort((a,b)=>b.max-a.max).slice(0,8))L.push(`- ${c.rpc} : ${c.n} appels, max ${Math.round(c.max)} ms, ${c.err} erreurs ≥ 500`);}
  if(d.signatures.length){L.push('','## Signatures agrégées');for(const s of d.signatures.slice(0,5))L.push(`- ${s.code} · ${s.stage} · ${s.app_version} · ${s.platform} : ${s.occurrences} fois, ${s.sessions} sessions`)}
  L.push('','## Pistes (hypothèses argumentées)');
  if(d.leads.length)for(const l of d.leads.slice(0,4)){L.push(`- ${l.text}`);if(l.tests.length)L.push(`  tests : ${l.tests.map(t=>t.endsWith('.sql')?'(job ledger-sql) '+t:'node '+t).join(' ; ')}`);L.push(`  suite : \`${l.next}\``)}
  else L.push('- aucune piste reconnue : ne pas conclure, compléter la trace');
  L.push('','## Manques et filtrage');
  L.push(`- manquants : ${d.missing.join(', ')||'aucun'}`);
  L.push(`- lignes rejetées par la liste blanche : ${d.dropped}${d.ignored.length?` · champs ignorés : ${d.ignored.slice(0,8).join(', ')}`:''}`);
  L.push('- aucune réparation automatique ; reproduire sur un compte de test avant toute conclusion');
  return L.join('\n');
}

function main(argv=process.argv.slice(2)){
  const json=argv.includes('--json'),file=argv.find(a=>!a.startsWith('--'));
  if(!file&&!argv.includes('--stdin')){console.error('usage: npm run -s agent:diag -- <incident.json> | --stdin [--json]');return 2}
  let input;try{input=JSON.parse(fs.readFileSync(file||0,'utf8'))}catch(e){console.error('JSON illisible : '+(e.code||'syntaxe'));return 3}
  const d=diagnose(input);
  console.log(json?JSON.stringify({context:d.context,leads:d.leads.map(l=>l.text),missing:d.missing,dropped:d.dropped},null,1):render(d));
  return 0;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=main();
