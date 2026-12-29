#!/usr/bin/env node
// Ticket context sheet for Claude and Codex (#1445). Deterministic, local, no AI call.
// Usage: npm run -s agent:context -- <issue> [--file ticket.md] [--max-lines 110] [--json]
// The ticket comes from the GitHub REST API (gh, then GITHUB_TOKEN), or from --file / stdin.
// Every line says whether it is a proof (found in git or the code) or a hypothesis (map match).
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {classifyTask,routeFor} from './agent-route.mjs';

const REPO=process.env.LUMEN_REPO||'Anuponk/project-menlu';
const MAPS=['docs/architecture/feature-map.md','docs/architecture/dependency-map.md','docs/architecture/test-map.md'];
const CONTRACT_DOCS=['docs/AGENT_CONTRACTS.md','docs/DATA_AND_ARCHITECTURE.md','docs/GAMEPLAY.md','docs/PROGRESSION.md','docs/UX_AND_VISUAL_DIRECTION.md','docs/TESTING.md'];
const STOP=new Set(('the and for with that this from are not but was have has will when what which into only also than then them they their there here each more most such over under after before about would could should does done doing being been were your ours like just very same other another '+
 'dans pour avec sans sont mais plus moins tout tous toute toutes cette cela comme elle elles leur leurs nous vous être avoir fait faire quand alors encore aussi entre depuis après avant chez sous vers lors dont même donc ainsi déjà jamais toujours rien chaque autre autres doit peut ticket issue critères recette attendu constat '+
 'agent agents claude codex lumen does should must').split(' '));

// French product words → the English names used in code and maps.
const SYN={classement:'ranking leaderboard',defi:'challenge daily',defis:'challenge daily',quete:'quest',quetes:'quest',sauvegarde:'save persistence cloud',synchro:'sync cloud',synchronisation:'sync cloud',
 'pop-up':'popup dialog',hebdomadaire:'weekly week',recap:'recap',recapitulatif:'recap',bilan:'recap',etoile:'star stars',etoiles:'star stars',aventure:'adventure',invite:'guest',achat:'purchase store',boutique:'shop store',
 cloche:'bell notifications',compte:'account',record:'record personal best',connexion:'signin auth',ciel:'sky',podium:'podium ranking',grille:'grid board',indice:'hint',chrono:'clock timer time',temps:'time clock',
 traduction:'i18n locale',libelle:'locale text',ecran:'screen',resultat:'result review',revision:'revision grid',signalement:'feedback report',classements:'ranking',joueur:'player',amis:'friends'};
export function expand(ws){const out=[...ws];for(const w of ws)if(SYN[w])out.push(...SYN[w].split(' '));return out}
export function fold(text){return String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
export function words(text){return (fold(text).match(/[a-z][a-z0-9_-]{3,}/g)||[]).filter(w=>!STOP.has(w))}
const sh=(cmd,args,opts={})=>{try{return execFileSync(cmd,args,{encoding:'utf8',maxBuffer:1<<24,stdio:['ignore','pipe','ignore'],...opts})}catch{return ''}};

export function readTicket(id,{file,stdin}={}){
  const local=(source,raw)=>{const m=raw.match(/^#\s+(.+)\n/);return {source,title:m?m[1].trim():'',body:m?raw.slice(m[0].length):raw,labels:[]}};
  if(file)return local('file',fs.readFileSync(file,'utf8'));
  if(stdin)return local('stdin',fs.readFileSync(0,'utf8'));
  const pick=j=>({source:'github',title:j.title||'',body:j.body||'',labels:(j.labels||[]).map(l=>l.name),state:j.state});
  const viaGh=sh('gh',['api',`repos/${REPO}/issues/${id}`]);
  if(viaGh)try{return pick(JSON.parse(viaGh))}catch{}
  const token=process.env.GITHUB_TOKEN||process.env.GH_TOKEN;
  if(token){const out=sh('curl',['-sf','-H',`Authorization: Bearer ${token}`,`https://api.github.com/repos/${REPO}/issues/${id}`]);if(out)try{return pick(JSON.parse(out))}catch{}}
  return null;
}

export function extract(text){
  const refs=[...new Set((text.match(/#(\d{2,5})\b/g)||[]).map(r=>r.slice(1)))];
  const ticks=[...new Set([...text.matchAll(/`([^`\n]{2,80})`/g)].map(m=>m[1].trim()))];
  const paths=ticks.filter(t=>/^[\w./-]+\.(?:m?js|sql|css|html|json|md|py|yml)$/.test(t));
  const symbols=[...new Set([...ticks.filter(t=>/^[A-Za-z_$][\w$.]*\(?\)?$/.test(t)&&!paths.includes(t)).map(t=>t.replace(/[()]/g,'')),
    ...(text.match(/\b(?:[a-z]+[A-Z][A-Za-z0-9]+|lumen_[a-z0-9_]+|[a-z]+_[a-z0-9_]{3,})\b/g)||[])])].slice(0,12);
  const ids=[...new Set(ticks.filter(t=>/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(t)))];
  return {refs,paths,symbols,ids};
}

// Map blocks: table rows or paragraphs, each with its line number.
export function blocks(file){
  const lines=fs.readFileSync(file,'utf8').split('\n'),out=[];let cur=null,head='';
  lines.forEach((line,i)=>{
    if(/^#{1,4} /.test(line)){head=line.replace(/^#+ /,'');cur=null;return}
    if(!line.trim()||/^\|[-| :]+\|$/.test(line)){cur=null;return}
    if(line.startsWith('|')||!cur){cur={file,line:i+1,head,text:line};out.push(cur)}else cur.text+=' '+line;
  });
  return out;
}

export function rank(query,items){
  const df=new Map();for(const b of items)for(const w of new Set(words(b.text)))df.set(w,(df.get(w)||0)+1);
  const q=new Set(expand(words(query)));
  const N=items.length,avg=items.reduce((n,b)=>n+b.text.length,0)/(N||1);
  // BM25-like: rare shared words count most, long blocks are damped, one shared word is not enough.
  return items.map(b=>{const ws=new Set(words(b.text));let s=0;const hit=[];
    for(const w of q)if(ws.has(w)){s+=Math.log(1+N/(df.get(w)||1));hit.push(w)}
    s=s*2.2/(1+1.2*(0.25+0.75*b.text.length/avg));
    return {...b,score:hit.length>=2?s:0,hit}}).filter(b=>b.score>0).sort((a,b)=>b.score-a.score);
}

const pathRe=/`?((?:src|scripts|supabase|docs|content|android|\.github)\/[\w./{},-]+\.(?:m?js|sql|css|html|json|md|py|ya?ml|ts))`?|`((?:[\w-]+\/)*[\w-]+-tests?\.mjs|[\w-]+\.test\.mjs)`/g;
export function pathsIn(text){const out=[];for(const m of text.matchAll(pathRe)){const p=m[1]||m[2];if(p)out.push(p.includes('/')?p:'scripts/'+p)}return out}
const exists=p=>fs.existsSync(p);
// Shared files every commit touches: never a lead by themselves.
const NOISE=/^\.github\/|^docs\/|\.json$|^src\/ui\/locales\/|^package|bug-history|quality-gate-suites/;
const short=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;

export function buildContext(id,ticket,{max=110}={}){
  const t0=Date.now();
  const text=`${ticket.title}\n${ticket.body}`;
  const ex=extract(text);
  const proofs=[],hyps=[],missing=[];
  // Proof 1: commits that name the ticket or its references.
  const linked=[id,...ex.refs.filter(r=>r!==String(id))].filter(Boolean).slice(0,8);
  const commitLines=[],touched=new Map();
  for(const ref of linked){
    const log=sh('git',['log','-n','4','--format=%h %ad %s','--date=short','-E',`--grep=#${ref}([^0-9]|$)`]).trim();
    if(!log)continue;
    for(const l of log.split('\n'))commitLines.push(`#${ref} ${short(l,110)}`);
    const files=sh('git',['log','-n','4','--format=','--name-only','-E',`--grep=#${ref}([^0-9]|$)`]).split('\n').filter(f=>f&&!f.startsWith('docs/validation/'));
    // The ticket's own commits weigh more than those of a ticket it only mentions (maybe to rule it out).
    const w=ref===String(id)?3:1;
    for(const f of files)if(exists(f)&&!NOISE.test(f))touched.set(f,(touched.get(f)||0)+w);
  }
  // Proof 2: symbols, paths and stable ids quoted by the ticket, found in the code.
  const symbolHits=[];
  for(const s of [...ex.symbols,...ex.ids].slice(0,14)){
    const g=sh('git',['grep','-n','-I','-F','-w','-m','2',s,'--','src','supabase','scripts',':!src/vendor',':!**/generated/**',':!scripts/fixtures/**']).trim().split('\n').filter(Boolean);
    if(g.length)symbolHits.push(`${s} → ${g.slice(0,3).map(x=>x.split(':').slice(0,2).join(':')).join(', ')}`);else missing.push(`symbole introuvable : ${s}`);
  }
  for(const p of ex.paths){if(exists(p))proofs.push(`fichier cité présent : ${p}`);else missing.push(`fichier cité absent : ${p}`)}
  // Hypotheses: best matching map blocks, and the files and tests they name.
  const all=MAPS.filter(exists).flatMap(blocks);
  const query=`${text} ${[...touched.keys()].join(' ')}`;
  const ranked=rank(query,all);
  const feat=ranked.filter(b=>!b.file.endsWith('test-map.md')).slice(0,5);
  const testRows=ranked.filter(b=>b.file.endsWith('test-map.md')).slice(0,4);
  const cand=new Map();
  for(const [f,n] of touched)cand.set(f,{score:n*2,why:'commit lié'});
  feat.forEach((b,i)=>{for(const p of pathsIn(b.text))if(exists(p)&&!/tests?\.mjs$/.test(p)){const c=cand.get(p)||{score:0,why:'carte'};c.score+=5-i;cand.set(p,c)}});
  // Source files whose name shares a ticket word (ranking.js for « classement »).
  // A word counts more when the title uses it or the body repeats it; a passing word counts little.
  const titleW=new Set(expand(words(ticket.title||'')));const counts=new Map();for(const w of expand(words(text)))counts.set(w,(counts.get(w)||0)+1);
  const weightOf=w=>(titleW.has(w)?3:0)+Math.min(3,counts.get(w)||0)-1;
  const srcFiles=sh('git',['ls-files','src','supabase/functions']).split('\n').filter(f=>/\.m?js$|\.ts$/.test(f)&&!/vendor|generated|locales/.test(f));
  const partsOf=f=>f.split('/').pop().replace(/\.\w+$/,'').split(/[-_.]/).filter(x=>x.length>=4);
  const partDf=new Map();for(const f of srcFiles)for(const x of new Set(partsOf(f)))partDf.set(x,(partDf.get(x)||0)+1);
  for(const f of srcFiles){
    // Only rare name parts count: « ranking » names a few files, « screen » or « guest » name many.
    let n=0;for(const x of partsOf(f))n+=weightOf(x)/Math.sqrt(partDf.get(x)||1);
    if(n>=1){const c=cand.get(f)||{score:0,why:'nom de fichier'};c.score+=3*n;cand.set(f,c)}
  }
  const files=[...cand].filter(([f])=>!/-tests?\.mjs$|\.test\.mjs$|^docs\//.test(f)).sort((a,b)=>b[1].score-a[1].score).slice(0,8);
  const tests=new Map();
  for(const [f] of touched)if(/-tests?\.mjs$|\.test\.mjs$|fixtures\/.*\.sql$/.test(f))tests.set(f,'commit lié');
  for(const b of [...testRows,...feat])for(const p of pathsIn(b.text))if(/tests?\.mjs$|fixtures\/.*\.sql$/.test(p)&&exists(p)&&!tests.has(p))tests.set(p,'carte');
  for(const [f] of files.slice(0,4)){const base=f.split('/').pop().replace(/\.m?js$/,'');if(!base||base.length<4)continue;
    for(const s of sh('git',['grep','-l','-F',`/${base}.js`,'--','scripts/*tests*.mjs','scripts/*.test.mjs']).split('\n').filter(Boolean).slice(0,3))if(!tests.has(s))tests.set(s,'importe '+base);}
  // Latest migration that defines each SQL function named by the ticket or the two best map rows.
  const sqlNames=[...new Set([...`${text} ${feat.slice(0,2).map(b=>b.text).join(' ')}`.matchAll(/\b((?:lumen_)?[a-z]+(?:_[a-z0-9]+){1,5})\b/g)].map(m=>m[1].replace(/^lumen_/,'')))].filter(n=>n.length>=8).slice(0,20);
  const sqlDefs=[];
  for(const n of sqlNames){
    const hits=sh('git',['grep','-l','-E',`function +(public\\.lumen_|lumen_commands\\.)${n}\\(`,'--','supabase/migrations']).split('\n').filter(Boolean).sort();
    if(hits.length){const last=hits.at(-1);const line=sh('git',['grep','-n','-E',`function +(public\\.lumen_|lumen_commands\\.)${n}\\(`,'--',last]).split(':')[1];sqlDefs.push(`${n} → ${last}:${line}${hits.length>1?` (dernière de ${hits.length} définitions)`:''}`)}
    if(sqlDefs.length>=5)break;
  }
  // Contracts: headings of owning documents that share the ticket's words.
  const heads=CONTRACT_DOCS.filter(exists).flatMap(f=>fs.readFileSync(f,'utf8').split('\n').map((l,i)=>({file:f,line:i+1,text:l})).filter(h=>/^#{2,4} /.test(h.text)));
  const contracts=rank(text,heads.map(h=>({...h,text:h.text.replace(/^#+ /,'')}))).slice(0,4);
  const cls=classifyTask({text,files:files.map(([f])=>f),labels:ticket.labels});
  const route=routeFor(cls.level);
  const sha=sh('git',['rev-parse','--short','HEAD']).trim();
  // Render, bounded.
  const L=[];
  L.push(`# Fiche de contexte #${id||'?'} · ${short(ticket.title||'(sans titre)',90)}`);
  L.push(`Base ${sha} · source ${ticket.source}${ticket.state?' · '+ticket.state:''}${ticket.labels.length?' · '+ticket.labels.join(', '):''}`);
  const goal=(ticket.body.split('\n').find(l=>l.trim()&&!/^#|^[-*] \[|^EPIC/.test(l.trim()))||'').trim();
  L.push('','## Objectif (texte du ticket)',short(goal||'(non trouvé)',240));
  L.push('',`## Classe et réglage : **${cls.level}** (${cls.reasons.join(', ')||'aucun signal fort'})`,`Modèle : ${route.claude} · Codex : ${route.codex} · ${route.reading}`);
  L.push('','## Preuves (git et code)');
  if(commitLines.length)L.push(...commitLines.slice(0,8).map(l=>'- commit '+l));else missing.push('aucun commit ne cite ce ticket ni ses références');
  L.push(...symbolHits.slice(0,8).map(l=>'- symbole '+l),...sqlDefs.map(l=>'- SQL '+l),...proofs.map(l=>'- '+l));
  if(L[L.length-1]==='## Preuves (git et code)')L.push('- (aucune)');
  L.push('','## Hypothèses : fichiers probables (à confirmer par grep -n)');
  if(files.length)for(const [f,c] of files){const lines=sh('wc',['-l',f]).trim().split(' ')[0];L.push(`- ${f} (${lines} l.${+lines>1000?', grep seulement':''}; ${c.why})`)}else{L.push('- (aucun)');missing.push('aucun fichier probable : élargir avec `rg -n` sur un mot du constat')}
  L.push('','## Hypothèses : lignes de carte');
  for(const b of feat.slice(0,4))L.push(`- ${b.file.replace('docs/architecture/','')}:${b.line} ${short(b.text.replace(/\s+/g,' '),170)}`);
  if(!feat.length)L.push('- (aucune)');
  L.push('','## Contrats à relire (titres)');
  for(const c of contracts)L.push(`- ${c.file}:${c.line} ${short(c.text,100)}`);
  if(!contracts.length)L.push('- (aucun titre proche ; voir AGENTS.md « Preserve contracts »)');
  L.push('','## Tests');
  const tl=[...tests].slice(0,6);
  for(const [f,why] of tl)L.push(`- \`${f.endsWith('.sql')?'(job ledger-sql) '+f:'node '+f}\` — ${why}`);
  if(!tl.length)missing.push('aucun test associé trouvé : chercher dans test-map ou écrire le test de régression');
  L.push('- Après modification : `npm run -s agent:suites` (suites liées aux lignes changées)');
  L.push('- `npm run -s agent:test` (résumé de test:affected) avant de pousser ; la CI de PR reste le gate complet');
  if(linked.length>1)L.push('','## Tickets liés',linked.slice(1).map(r=>'#'+r).join(' '));
  L.push('','## Manques',...(missing.length?missing.slice(0,8).map(m=>'- '+m):['- (aucun)']));
  const ms=Date.now()-t0;
  const body=L.slice(0,max);if(L.length>max)body.push(`… ${L.length-max} lignes coupées (--max-lines)`);
  const out=body.join('\n');
  return {text:out+`\n\nCoût de préparation : ${ms} ms, ${out.length} caractères (≈ ${Math.round(out.length/4)} tokens, estimation 4 car./token).`,
    data:{id,sha,level:cls.level,files:files.map(([f])=>f),tests:[...tests.keys()],commits:commitLines.length,missing,ms}};
}

function main(argv=process.argv.slice(2)){
  const opt={max:110};let id=null;
  for(let i=0;i<argv.length;i++){const a=argv[i];
    if(a==='--file')opt.file=argv[++i];else if(a==='--stdin')opt.stdin=true;else if(a==='--max-lines')opt.max=+argv[++i];else if(a==='--json')opt.json=true;else if(/^#?\d+$/.test(a))id=a.replace('#','');}
  if(!id&&!opt.file&&!opt.stdin){console.error('usage: npm run -s agent:context -- <issue> [--file ticket.md|--stdin] [--max-lines N] [--json]');return 2}
  const ticket=readTicket(id,opt);
  if(!ticket){console.error(`Ticket #${id} illisible (gh et GITHUB_TOKEN indisponibles). Relancer avec --file ticket.md ou --stdin.`);return 3}
  const r=buildContext(id,ticket,opt);
  console.log(opt.json?JSON.stringify(r.data,null,1):r.text);return 0;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=main();
