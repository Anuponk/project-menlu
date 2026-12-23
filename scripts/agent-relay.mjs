#!/usr/bin/env node
// Relay note between sessions, Claude ↔ Codex (#1446). Short, tied to a SHA, stored on the issue.
// Write: npm run -s agent:relay -- write <issue> [--notes notes.md] [--post]
//   notes.md sections (all optional): ## Objectif, ## Faits vérifiés, ## Hypothèses écartées,
//   ## Incertitudes, ## Prochaine action. Branch, SHA, touched files and tests come from git and
//   from the last `agent:test` record (.agent/last-test.json, untracked).
// Read:  npm run -s agent:relay -- read <issue> [--file note.md]
//   Prints the latest relay, then what changed since its SHA and which test results are stale.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {selectTests} from './test-affected.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const REPO=process.env.LUMEN_REPO||'Anuponk/project-menlu';
const MARK='<!-- lumen-relay v1';
const SECTIONS=['Objectif','Faits vérifiés','Hypothèses écartées','Incertitudes','Prochaine action'];
const sh=(cmd,args,input)=>{try{return execFileSync(cmd,args,{cwd:root,encoding:'utf8',input,maxBuffer:1<<24,stdio:[input?'pipe':'ignore','pipe','ignore']})}catch{return ''}};
const redact=s=>s.replace(/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g,'<jwt>').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'<email>')
  .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,'<uuid>').replace(/\b(?:sk|rk)_(?:live|test)_\w+|gh[pousr]_\w{20,}/g,'<secret>');

export function parseSections(md){
  const out={};let cur=null;
  for(const line of String(md).split('\n')){const m=line.match(/^##\s+(.+?)\s*$/);if(m){cur=SECTIONS.find(s=>s.toLowerCase()===m[1].toLowerCase())||null;if(cur)out[cur]=[];continue}if(cur&&line.trim())out[cur].push(line.trim().replace(/^[-*]\s*/,''))}
  return out;
}

export function buildRelay({issue,notes={},git,tests}){
  const L=[`${MARK} sha=${git.sha} branch=${git.branch} -->`,`## Relais #${issue} · ${git.branch} @ ${git.sha.slice(0,8)}${git.dirty?' (+ modifications non commitées)':''}`];
  for(const s of SECTIONS.slice(0,3))if(notes[s]?.length)L.push('',`**${s}**`,...notes[s].slice(0,8).map(x=>'- '+redact(x).slice(0,220)));
  L.push('','**Fichiers touchés** (vs origin/main)');
  L.push(...(git.files.length?git.files.slice(0,15).map(f=>'- '+f):['- (aucun)']));
  if(git.files.length>15)L.push(`- … ${git.files.length-15} de plus`);
  L.push('','**Tests et résultats**');
  if(tests){const stale=tests.sha!==git.sha||tests.dirty;
    L.push(`- dernier \`agent:test\` sur ${tests.sha.slice(0,8)}${tests.dirty?' avec modifications non commitées':''}${stale?' : **à revalider sur ce SHA**':''}`);
    for(const t of tests.suites.slice(0,12))L.push(`- ${t.ok?'OK':'ÉCHEC'} ${t.suite}`);}
  else L.push('- aucun résultat enregistré (lancer `npm run -s agent:test`)');
  for(const s of SECTIONS.slice(3))if(notes[s]?.length)L.push('',`**${s}**`,...notes[s].slice(0,6).map(x=>'- '+redact(x).slice(0,220)));
  return L.join('\n');
}

function gitState(){
  const sha=sh('git',['rev-parse','HEAD']).trim(),branch=sh('git',['rev-parse','--abbrev-ref','HEAD']).trim();
  const files=sh('git',['diff','--name-only','origin/main...HEAD']).split('\n').filter(Boolean);
  return {sha,branch,files,dirty:sh('git',['status','--porcelain','--untracked-files=no']).trim().length>0};
}
function lastTests(){try{return JSON.parse(fs.readFileSync(path.join(root,'.agent','last-test.json'),'utf8'))}catch{return null}}

export function parseRelay(text){
  const i=text.lastIndexOf(MARK);if(i<0)return null;
  const body=text.slice(i),m=body.match(/sha=([0-9a-f]{7,40}) branch=(\S+)/);
  const tests=[...body.matchAll(/^- (OK|ÉCHEC) (\S+)$/gm)].map(x=>({ok:x[1]==='OK',suite:x[2]}));
  const stale=/à revalider sur ce SHA/.test(body);
  return m?{sha:m[1],branch:m[2],body,tests:tests.map(t=>({...t,ok:t.ok&&!stale})),stale}:null;
}

// What a reader must revalidate: files changed since the relay SHA and the suites they select.
export function staleness(relay,{changed,available,known=true}){
  if(!known)return {known:false,changed:[],rerun:relay.tests.map(t=>t.suite),valid:[]};
  const plan=changed.length?selectTests(changed,available):{mode:'none',suites:[]};
  const touchedTests=new Set(changed.filter(f=>f.startsWith('scripts/')).map(f=>f));
  const rerun=new Set(plan.mode==='full'?relay.tests.map(t=>t.suite):[]);
  for(const t of relay.tests){const name=t.suite.replace(/^scripts\//,'');if(plan.suites.includes(name)||touchedTests.has(t.suite))rerun.add(t.suite)}
  for(const t of relay.tests)if(!t.ok)rerun.add(t.suite);
  return {known:true,changed,mode:plan.mode,rerun:[...rerun],valid:relay.tests.filter(t=>t.ok&&!rerun.has(t.suite)).map(t=>t.suite)};
}

function readIssueRelays(issue){
  const out=sh('gh',['api',`repos/${REPO}/issues/${issue}/comments?per_page=100`,'--jq','[.[]|select(.body|contains("<!-- lumen-relay v1"))|.body]|last // ""']);
  return out.trim();
}

export function main(argv=process.argv.slice(2)){
  const [cmd,issueArg]=argv;const issue=(issueArg||'').replace('#','');
  const opt=(k)=>{const i=argv.indexOf(k);return i>=0?argv[i+1]:null};
  if(!/^(write|read)$/.test(cmd||'')||!/^\d+$/.test(issue)){console.error('usage: npm run -s agent:relay -- write <issue> [--notes notes.md] [--post] | read <issue> [--file note.md]');return 2}
  if(cmd==='write'){
    const notes=opt('--notes')?parseSections(fs.readFileSync(opt('--notes'),'utf8')):{};
    const note=buildRelay({issue,notes,git:gitState(),tests:lastTests()});
    if(argv.includes('--post')){const url=sh('gh',['api',`repos/${REPO}/issues/${issue}/comments`,'-F','body=@-','--jq','.html_url'],note).trim();console.log(url?`Relais publié : ${url}`:note+'\n\n(gh indisponible : coller cette note dans le ticket)')}
    else console.log(note);
    return 0;
  }
  const text=opt('--file')?fs.readFileSync(opt('--file'),'utf8'):readIssueRelays(issue);
  const relay=text&&parseRelay(text);
  if(!relay){console.log(`Aucun relais sur #${issue}. Démarrer avec : npm run -s agent:context -- ${issue}`);return 0}
  const head=sh('git',['rev-parse','HEAD']).trim();
  const known=sh('git',['cat-file','-t',relay.sha]).trim()==='commit';
  const changed=known?sh('git',['diff','--name-only',`${relay.sha}`,'HEAD']).split('\n').filter(Boolean):[];
  const st=staleness(relay,{changed,available:fs.readdirSync(path.join(root,'scripts')),known});
  const L=[relay.body.replace(/^<!--.*-->\n/,''),'','## Revalidation'];
  if(!known)L.push(`- SHA ${relay.sha.slice(0,8)} absent ici : \`git fetch origin ${relay.branch}\`, puis relire ; tous les tests sont à relancer`);
  else if(relay.sha===head||!changed.length)L.push(`- même contenu que le relais (${head.slice(0,8)}) : résultats OK réutilisables, ne pas relancer`);
  else{L.push(`- ${changed.length} fichiers modifiés depuis ${relay.sha.slice(0,8)} (sélection ${st.mode}) : relire seulement \`git diff ${relay.sha.slice(0,8)} HEAD -- <fichier>\``,...changed.slice(0,10).map(f=>'  - '+f))}
  if(st.rerun.length)L.push('- à relancer (périmés ou en échec) : '+st.rerun.join(', '));
  if(known&&st.valid.length)L.push('- encore valides : '+st.valid.join(', '));
  console.log(L.join('\n'));
  return 0;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=main();
