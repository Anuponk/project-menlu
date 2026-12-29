// Agent efficiency tools (#1444): context sheet, diagnosis, test summary, relay, routing, AGENTS.md split.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {extract,rank,blocks,buildContext,readTicket} from './agent-context.mjs';
import {diagnose,render} from './agent-diag.mjs';
import {parseFailures,group,summarize,runSuites,redact} from './agent-test.mjs';
import {buildRelay,parseRelay,parseSections,staleness} from './agent-relay.mjs';
import {classifyTask,escalate,routeFor} from './agent-route.mjs';
import {graph,suitesFor} from './agent-suites.mjs';

const fx=p=>new URL('./fixtures/'+p,import.meta.url);
// Secret-looking values are built at run time so that no scanner sees one in the repository.
const FAKE_JWT=['eyJ','hbGciOiJub25lIn0','.','eyJzdWIiOiJ0ZXN0In0','.','c2lnbmF0dXJl'].join('');
const FAKE_GH='gh'+'p_'+'x'.repeat(36);
const LEAKS=['joueur@example.com','9f0c3a52-1111-4111-8111-222222222222',FAKE_JWT,'hunter2','0612345678','Zorro','Kevin','11111111-2222-4333-8444-555555555555','drop table'];

test('context: extracts references, paths and symbols; ranks map blocks; bounded output',()=>{
  const ex=extract('Voir #1389 et #1393. `src/ui/ranking.js` appelle `rankingReason` puis lumen_ranking_board.');
  assert.deepEqual(ex.refs,['1389','1393']);
  assert.deepEqual(ex.paths,['src/ui/ranking.js']);
  assert.ok(ex.symbols.includes('rankingReason')&&ex.symbols.includes('lumen_ranking_board'));
  const rows=blocks('docs/architecture/feature-map.md');
  assert.ok(rows.length>40);
  assert.ok(rank('classement podium hebdomadaire',rows).some(b=>/podium|ranking/i.test(b.text)),'French words reach English map rows');
  const r=buildContext('1',{source:'file',title:'Écran de classement',body:'Le podium du classement ne se met pas à jour.',labels:[]},{max:30});
  assert.ok(r.text.split('\n').length<=34,'bounded by --max-lines');
  assert.match(r.text,/## Preuves/);assert.match(r.text,/## Hypothèses/);assert.match(r.text,/Coût de préparation/);
});

test('context: a ticket with no match says what is missing instead of guessing',()=>{
  const r=buildContext(null,{source:'file',title:'',body:'Le bidule quantique vibre trop fort.',labels:[]});
  assert.match(r.text,/aucun fichier probable/);
  assert.match(r.text,/aucun test associé/);
  assert.equal(r.data.files.length,0);
});

test('context: local fallback reads a ticket file',()=>{
  const f=path.join(fs.mkdtempSync(path.join(tmpdir(),'ctx-')),'t.md');fs.writeFileSync(f,'# x\nbody');
  const t=readTicket(null,{file:f});assert.equal(t.title,'x');assert.equal(t.body,'body');
});

for(const [name,expect] of [['timeout-1344',/délai de 8 s.*lumen_reconcile_acquisitions/],['sync-1410',/lumen_ranking_begin/],['partial-trace',/Exception côté client/]])
  test(`diag: ${name} keeps the allow-list and drops injected sensitive data`,()=>{
    const input=JSON.parse(fs.readFileSync(fx(`agent-diag/${name}.json`),'utf8'));
    input.access_token=FAKE_JWT;(input.timeline||[]).forEach(e=>{if(e&&typeof e==='object')e.access_token=FAKE_JWT});
    const out=render(diagnose(input));
    assert.match(out,expect);
    for(const leak of LEAKS)assert.ok(!out.includes(leak),`${leak} must not leak`);
    assert.ok(out.split('\n').length<=45);
  });

test('diag: an incomplete trace lists what is missing and does not conclude',()=>{
  const d=diagnose(JSON.parse(fs.readFileSync(fx('agent-diag/partial-trace.json'),'utf8')));
  assert.ok(d.missing.includes('version de l\'app')&&d.missing.includes('type de profil'));
  assert.equal(d.dropped,2);
});

test('agent:test parses node:test, plain assertions and custom gates; groups repeats',()=>{
  const multi=group(parseFailures(fs.readFileSync(fx('agent-test/multi.out'),'utf8')));
  assert.equal(multi.length,2);
  assert.equal(multi.find(f=>/locale/.test(f.title)).count,3);
  assert.ok([...multi[0].where][0].startsWith('scripts/multi.mjs:'));
  const crash=parseFailures(fs.readFileSync(fx('agent-test/crash.out'),'utf8'))[0];
  assert.equal(crash.expected,'1880');assert.equal(crash.actual,'9880');
  const i18n=parseFailures(fs.readFileSync(fx('agent-test/i18n.out'),'utf8').replace("tab)",`tab, token=${FAKE_GH})`));
  assert.match(i18n[0].title,/mastery fixture locale/);
  assert.ok(!JSON.stringify(i18n).includes('ghp_'),'tokens are redacted');
  assert.equal(redact('mail a@b.fr key sk_live_abcdef123'),'mail <email> key <key>');
});

test('agent:test keeps raw status: success, unknown failure and timeout',()=>{
  const dir=fs.mkdtempSync(path.join(tmpdir(),'agt-'));
  const ok=path.join(dir,'ok.mjs'),bad=path.join(dir,'bad.mjs'),hang=path.join(dir,'hang.mjs');
  fs.writeFileSync(ok,'console.log("fine")');fs.writeFileSync(bad,'console.log("weird output");process.exit(3)');fs.writeFileSync(hang,'setTimeout(()=>{},1e9)');
  const {results}=runSuites([ok,bad,hang],{timeout:2,logDir:dir});
  assert.deepEqual(results.map(r=>r.ok),[true,false,false]);
  assert.equal(results[1].status,3);assert.equal(results[2].timeout,true);
  const text=summarize(results);
  assert.match(text,/1\/3 suites OK/);assert.match(text,/échec non reconnu/);assert.match(text,/TIMEOUT/);
  const raw=spawnSync(process.execPath,[bad]);assert.equal(raw.status,3,'same status as the raw command');
});

test('relay: written note is parsed back; stale SHA and failed tests are never reported valid',()=>{
  const notes=parseSections('## Objectif\nReprendre #1446\n## Faits vérifiés\n- vu dans a.js:3 pour x@y.fr\n## Prochaine action\n- lancer les tests');
  const note=buildRelay({issue:'1446',notes,git:{sha:'a'.repeat(40),branch:'b',files:['src/ui/v2-rankings.js'],dirty:false},
    tests:{sha:'a'.repeat(40),dirty:false,suites:[{suite:'scripts/v2-rankings-tests.mjs',ok:true},{suite:'scripts/x-tests.mjs',ok:false}]}});
  assert.ok(!note.includes('x@y.fr'));
  const relay=parseRelay('older text\n'+note);
  assert.equal(relay.sha,'a'.repeat(40));
  const available=fs.readdirSync('scripts');
  const same=staleness(relay,{changed:[],available});
  assert.deepEqual(same.valid,['scripts/v2-rankings-tests.mjs']);assert.deepEqual(same.rerun,['scripts/x-tests.mjs']);
  const moved=staleness(relay,{changed:['src/ui/v2-rankings.js'],available});
  assert.ok(moved.rerun.includes('scripts/v2-rankings-tests.mjs'),'a change under the test re-opens it');
  assert.deepEqual(staleness(relay,{changed:[],available,known:false}).valid,[]);
  const dirty=parseRelay(buildRelay({issue:'1',notes:{},git:{sha:'b'.repeat(40),branch:'b',files:[],dirty:false},tests:{sha:'c'.repeat(40),dirty:false,suites:[{suite:'scripts/v2-rankings-tests.mjs',ok:true}]}}));
  assert.deepEqual(staleness(dirty,{changed:[],available}).valid,[],'results from another SHA must be revalidated');
});

test('routing: classes, escalation and settings for both agents',()=>{
  assert.equal(classifyTask({text:'Corriger une traduction du libellé'}).level,'light');
  assert.equal(classifyTask({text:'Le pop-up du classement ne s\'affiche pas'}).level,'standard');
  assert.equal(classifyTask({text:'La synchronisation cloud perd une victoire'}).level,'critical');
  assert.equal(classifyTask({text:'Ajouter une migration SQL'}).level,'critical');
  assert.equal(classifyTask({text:'Quelque chose'}).level,'standard','uncertain → standard');
  assert.equal(escalate('light',{failures:2}),'standard');assert.equal(escalate('standard',{dataRisk:true}),'critical');
  for(const c of ['light','standard','critical'])assert.match(routeFor(c).codex,/model_reasoning_effort=/);
});

test('AGENTS.md split keeps every former rule and every link resolves',()=>{
  const before=fs.readFileSync(fx('agents-md-before-1450.md'),'utf8').split('\n').filter(l=>l.startsWith('- '));
  const files=['AGENTS.md',...fs.readdirSync('docs/agents').map(f=>'docs/agents/'+f)];
  const now=files.map(f=>fs.readFileSync(f,'utf8').replace(/\]\(\.\.\/architecture\//g,'](docs/architecture/').replace(/\]\(\.\.\//g,'](docs/')).join('\n');
  const lost=before.filter(rule=>!now.includes(rule));
  assert.deepEqual(lost,[],'rules lost by the split');
  for(const f of files){const dir=path.dirname(f);
    for(const m of fs.readFileSync(f,'utf8').matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)){
      if(/^https?:/.test(m[1]))continue;
      assert.ok(fs.existsSync(path.join(dir,m[1])),`${f}: broken link ${m[1]}`);}}
  assert.ok(fs.readFileSync('AGENTS.md','utf8').length<8000,'the core stays short');
  assert.equal(fs.readFileSync('CLAUDE.md','utf8').trim(),'@AGENTS.md');
});

test('agent:suites: direct import, path read, changed ids; bounded and silent when nothing matches (#1523)',()=>{
  const root=fs.mkdtempSync(path.join(tmpdir(),'ags-'));
  const put=(f,t)=>{fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),t)};
  put('src/ui/a.js','export const a=1');put('src/ui/b.js',"import {a} from './a.js'");put('src/ui/alone.js','');
  put('scripts/other-tests.mjs',"import {a} from '../src/ui/a.js'");
  put('scripts/far-tests.mjs',"const m=await import('../src/ui/b.js')");
  put('scripts/reads-tests.mjs',"readFileSync('src/ui/a.js')");
  put('scripts/page-browser-tests.mjs',"click('#gardienRare')");
  put('scripts/none-tests.mjs',"const word='nothing'");
  put('scripts/not-a-suite.mjs',"import {a} from '../src/ui/a.js'");
  const g=graph(root),names=(files,o)=>suitesFor(files,g,o).map(s=>s.suite);
  assert.deepEqual(names(['src/ui/a.js']),['scripts/other-tests.mjs','scripts/reads-tests.mjs','scripts/far-tests.mjs']);
  assert.deepEqual(names(['src/ui/a.js'],{limit:1}),['scripts/other-tests.mjs']);
  assert.deepEqual(names(['src/ui/alone.js']),[],'no invented link');
  assert.deepEqual(names(['src/ui/alone.js'],{changed:'<p id="gardienRare">'}),['scripts/page-browser-tests.mjs']);
  assert.deepEqual(names(['scripts/none-tests.mjs']),['scripts/none-tests.mjs'],'an edited suite is always listed');
  assert.deepEqual(names(['scripts/deleted-tests.mjs']),[]);
});
