#!/usr/bin/env node
// Which suites read these files? (#1523) Deterministic, local: imports, then paths named in strings.
// Browser suites load the whole page and import nothing: they are found by the rare ids, classes and
// functions they share with the changed lines.
// Usage: npm run -s agent:suites -- src/ui/podium.js [...]     (no file: the current changes)
// A shortlist to iterate with. It never replaces agent:test, the full gate or the PR CI.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {changedFiles} from './test-affected.mjs';

const isSuite=name=>/(?:-tests?|\.test)\.mjs$/.test(name);
const importRe=/(?:\bfrom\s*|\bimport\s*\(?\s*)(['"`])(\.{1,2}\/[^'"`$\n]+?)(?:\?[^'"`\n]*)?\1/g;
const pathRe=/(?:src|supabase|scripts|content|docs|\.github)\/[\w./-]+\.\w+/g;
// Composite names only (camelCase, kebab-case, snake_case): plain words link everything.
const tokens=text=>new Set((text.match(/[A-Za-z][\w-]{5,}/g)||[]).filter(w=>/[a-z][A-Z]|[a-z]-[a-z]|_/.test(w)));
const walk=(dir,keep,out=[])=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=dir+'/'+e.name;
  if(e.isDirectory()){if(!/vendor|generated|node_modules/.test(e.name))walk(p,keep,out)}else if(keep(p))out.push(p)}return out};

// file → {imports, named}: what a file loads, and the repository paths its strings mention.
export function graph(root){
  const at=p=>path.join(root,p),files=[...walk(at('src'),p=>/\.m?js$/.test(p)),...fs.readdirSync(at('scripts')).filter(n=>/\.mjs$/.test(n)).map(n=>at('scripts/'+n))];
  const g=new Map();
  for(const file of files){
    const rel=path.relative(root,file),text=fs.readFileSync(file,'utf8'),imports=new Set(),named=new Set();
    for(const m of text.matchAll(importRe))imports.add(path.posix.normalize(path.posix.join(path.posix.dirname(rel),m[2])));
    if(rel.startsWith('scripts/')){
      for(const m of text.matchAll(pathRe))if(!imports.has(m[0]))named.add(m[0]);
      // new URL('../index.html') and readFileSync('index.html').
      for(const m of text.matchAll(/['"`](?:\.\.\/)?(index\.html|sw\.js|package\.json|manifest\.\w+)['"`]/g))named.add(m[1]);
    }
    g.set(rel,{imports,named,words:isSuite(rel)?tokens(text):null});
  }
  return g;
}

// Suites that reach `file`, nearest first. Import distance 1 is a direct test of the module.
export function suitesFor(files,g,{limit=6,depth=3,changed=''}={}){
  const importers=new Map();
  for(const [f,{imports}] of g)for(const i of imports)(importers.get(i)??importers.set(i,[]).get(i)).push(f);
  const score=new Map();
  const add=(suite,points,why)=>{const s=score.get(suite)??{score:0,why};if(points>(s.best??0)){s.best=points;s.why=why}s.score+=points;score.set(suite,s)};
  for(const file of files){
    if(isSuite(file)&&file.startsWith('scripts/')){if(g.has(file))add(file,20,'modifiée');continue}
    const stem=path.posix.basename(file).replace(/\.\w+$/,'').replace(/^\d{14}_/,'');
    const seen=new Set([file]);let edge=[file];
    // A module that everything imports says little about each of its readers.
    for(let d=1;d<=depth&&edge.length;d++){const next=[];
      for(const f of edge)for(const i of importers.get(f)??[]){if(seen.has(i))continue;seen.add(i);next.push(i)}
      const suites=next.filter(f=>isSuite(f)&&f.startsWith('scripts/'));
      for(const s of suites)add(s,(d===1?8:d===2?2:0.7)/Math.sqrt(1+suites.length/6),d===1?'importe '+stem:'atteint '+stem);
      edge=next.filter(f=>!isSuite(f));
    }
    const readers=[...g].filter(([f,n])=>isSuite(f)&&n.named.has(file)).map(([f])=>f);
    for(const s of readers)add(s,5/Math.sqrt(1+readers.length/6),'lit '+stem);
    // Repository convention: src/ui/podium.js ↔ scripts/podium-tests.mjs.
    if(stem.length>=4)for(const f of g.keys())if(isSuite(f)){const name=path.posix.basename(f).replace(/(?:-browser)?-tests?\.mjs$|\.test\.mjs$/,'');
      if(name.replace(/^v2-/,'')===stem.replace(/^v2-/,''))add(f,6,'même nom');else if(name.startsWith(stem+'-')||stem.startsWith(name+'-'))add(f,2,'nom proche')}
  }
  if(changed){
    const all=[...g].filter(([f,n])=>n.words&&f.startsWith('scripts/')),mine=tokens(changed),df=new Map();
    for(const [,n] of all)for(const w of n.words)if(mine.has(w))df.set(w,(df.get(w)||0)+1);
    // A name shared by more than a dozen suites says nothing; one shared by two says a lot.
    for(const [f,n] of all){let points=0,best=['',99];for(const [w,k] of df)if(k<=12&&n.words.has(w)){points+=3/k;if(k<best[1])best=[w,k]}
      if(points)add(f,Math.min(9,points),'partage '+best[0])}
  }
  return [...score].map(([suite,s])=>({suite,score:+s.score.toFixed(2),why:s.why})).sort((a,b)=>b.score-a.score||a.suite.localeCompare(b.suite)).slice(0,limit);
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  const args=process.argv.slice(2),files=args.length?args:changedFiles(root);
  // Changed lines, both sides: a removed id matters as much as a new one.
  let changed='';try{const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',maxBuffer:1<<26,stdio:['ignore','pipe','ignore']});
    changed=git('diff','-U0',git('merge-base','HEAD','origin/main').trim(),'--',...files.filter(f=>!isSuite(f)&&!f.startsWith('docs/'))).split('\n').filter(l=>/^[-+](?![-+])/.test(l)).join('\n')}catch{}
  const list=suitesFor(files,graph(root),{changed});
  console.log(list.length?list.map(s=>`node ${s.suite}  — ${s.why}`).join('\n'):'Aucune suite ne lit ces fichiers : chercher dans test-map ou écrire le test.');
}
