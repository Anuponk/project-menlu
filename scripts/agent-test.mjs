#!/usr/bin/env node
// Compact test and CI failure summary for agents (#1448). Wraps existing commands, never replaces a gate.
// Usage:
//   npm run -s agent:test                      affected suites (same selection as test:affected)
//   npm run -s agent:test -- scripts/a.mjs …   these suites only
//   npm run -s agent:test -- --ci <run-id|pr>  failed jobs of a GitHub Actions run or PR head
//   options: --base REF, --timeout SECONDS (per suite, default 600), --lines N (default 60)
// Full logs stay in a private temp directory (mode 700); the exit code is the raw one (0 only if all pass).
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readdirSync,mkdirSync,chmodSync,readFileSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {changedFiles,selectTests} from './test-affected.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const REPO=process.env.LUMEN_REPO||'Anuponk/project-menlu';
const clean=s=>String(s).replace(/\x1b\[[0-9;]*m/g,'').replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /gm,'');
// Never echo secrets that a failing test might print.
export const redact=s=>s.replace(/eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}/g,'<jwt>').replace(/\b(?:sk|rk|pk)_(?:live|test)_\w{6,}/g,'<key>')
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'<email>').replace(/\b(gh[pousr]_\w{20,})\b/g,'<token>').replace(/(password|secret|token|apikey|api_key)(["'\s:=]+)[^\s"',]{6,}/gi,'$1$2<redacted>');
const norm=s=>s.replace(/\d+(?:\.\d+)?\s?(?:ms|s)\b/g,'#t').replace(/\b0x[0-9a-f]+\b|\d+/g,'#').trim();

// Parse one suite output into failures {title, where, message, expected, actual}.
export function parseFailures(output){
  const text=clean(output),lines=text.split('\n'),out=[];
  for(let i=0;i<lines.length;i++){
    const l=lines[i];
    let m=l.match(/^\s*not ok \d+ - (.+)$/);
    if(m){
      // Skip parent subtests that only aggregate children ("N subtests failed").
      const f={title:m[1].trim().replace(/^'|'$/g,''),where:'',message:'',expected:'',actual:''};
      for(let j=i+1;j<Math.min(lines.length,i+60)&&!/^\s*(?:not )?ok \d+ /.test(lines[j]);j++){
        const y=lines[j];let k;
        if((k=y.match(/^\s*location: '?([^']+?)'?$/)))f.where=k[1].replace(/^.*?\/scripts\//,'scripts/').replace(/^file:\/\/.*?\/(scripts|src)\//,'$1/');
        else if((k=y.match(/^\s*error: \|-?\s*$/))){const buf=[];for(let n=j+1;n<lines.length&&(/^\s{4,}/.test(lines[n])||(!lines[n].trim()&&/^\s{4,}/.test(lines[n+1]||'')));n++)buf.push(lines[n].trim());f.message=buf.filter(x=>x&&!/^[+-] |^\+ actual - expected$/.test(x)).slice(0,3).join(' ');}
        else if((k=y.match(/^\s*error: '?(.+?)'?$/)))f.message=k[1];
        else if((k=y.match(/^\s*expected: (.+)$/)))f.expected=k[1].replace(/^'|'$/g,'');
        else if((k=y.match(/^\s*actual: (.+)$/)))f.actual=k[1].replace(/^'|'$/g,'');
        else if(!f.where&&(k=y.match(/at .*?((?:scripts|src)\/[\w./-]+:\d+)/)))f.where=k[1];
      }
      if(/subtests? failed/.test(f.message))continue;
      out.push(f);continue;
    }
    m=l.match(/^(AssertionError(?: \[ERR_ASSERTION\])?|TypeError|ReferenceError|SyntaxError|RangeError|Error): (.*)$/);
    if(m&&!out.some(f=>f.raw===i)){
      const f={title:m[1],where:'',message:m[2].trim(),expected:'',actual:'',raw:i};
      for(let j=i+1;j<Math.min(lines.length,i+40);j++){const y=lines[j];let k;
        if(!f.where&&(k=y.match(/((?:scripts|src)\/[\w./-]+\.m?js:\d+)/)))f.where=k[1];
        if((k=y.match(/^\s*(?:expected|-\s*expected)\s*[:]\s*(.+)$/i))&&!f.expected)f.expected=k[1];
        if((k=y.match(/^\s*actual\s*:\s*(.+)$/i))&&!f.actual)f.actual=k[1];
        if((k=y.match(/^(\S+) !== (\S+)$/))){f.actual=f.actual||k[1];f.expected=f.expected||k[2]}
      }
      if(!f.message){const next=lines.slice(i+1,i+8).find(x=>x.trim()&&!/^\s*at /.test(x)&&!/^\s*[+-] (actual|expected)/.test(x));f.message=(next||'').trim()}
      out.push(f);continue;
    }
    m=l.match(/^\s*(?:✗|FAIL|✘)\s+(\S+.*)$/);
    if(m&&!/^FAIL\s+\S+\s+[\d.]+s$/.test(l.trim()))out.push({title:m[1].trim(),where:'',message:(lines[i+1]||'').trim(),expected:'',actual:''});
  }
  return out.map(({raw,...f})=>({...f,message:redact(f.message).slice(0,240),expected:redact(f.expected).slice(0,120),actual:redact(f.actual).slice(0,120)}));
}

export function group(failures){
  const g=new Map();
  for(const f of failures){const k=norm(`${f.title}|${f.message}`);const c=g.get(k);if(c){c.count++;c.where.add(f.where)}else g.set(k,{...f,count:1,where:new Set([f.where].filter(Boolean))})}
  return [...g.values()];
}

export function summarize(results,{maxLines=60,env='',logDir=''}={}){
  const fail=results.filter(r=>!r.ok);
  const L=[`agent:test — ${results.length-fail.length}/${results.length} suites OK${env?' · '+env:''}`];
  for(const r of fail){
    const failures=group(parseFailures(r.output));
    L.push('',`✗ ${r.suite} (${r.timeout?'TIMEOUT après '+r.seconds.toFixed(0)+' s':'code '+r.status}, ${r.seconds.toFixed(1)} s)`);
    if(r.timeout)L.push('  délai dépassé : aucun résultat partiel n\'est un succès');
    if(!failures.length&&!r.timeout){
      L.push('  échec non reconnu, dernières lignes :');
      for(const x of redact(clean(r.output)).trim().split('\n').slice(-12))L.push('  | '+x.slice(0,200));
    }
    for(const f of failures.slice(0,8)){
      L.push(`  - ${f.title}${f.count>1?` (×${f.count})`:''}${f.where.size?' @ '+[...f.where].slice(0,3).join(', '):''}`);
      if(f.message&&f.message!==f.title)L.push(`    ${f.message}`);
      if(f.expected||f.actual)L.push(`    attendu ${f.expected||'?'} · obtenu ${f.actual||'?'}`);
    }
    if(failures.length>8)L.push(`  … ${failures.length-8} échecs distincts de plus`);
    L.push(`  reproduire : ${r.repro}`);
  }
  if(logDir)L.push('',`Journaux complets (privés) : ${logDir}`);
  const passed=results.filter(r=>r.ok);
  if(passed.length&&passed.length<=6)L.push('OK : '+passed.map(r=>r.suite).join(', '));
  if(L.length>maxLines){const cut=L.length-maxLines;return [...L.slice(0,maxLines-1),`… ${cut} lignes coupées (--lines)`].join('\n')}
  return L.join('\n');
}

function privateDir(){const d=mkdtempSync(path.join(tmpdir(),'lumen-agent-test-'));chmodSync(d,0o700);return d}
const sh=(cmd,args)=>{try{return execFileSync(cmd,args,{cwd:root,encoding:'utf8',maxBuffer:1<<26,stdio:['ignore','pipe','pipe']})}catch(e){return e.stdout||''}};

export function runSuites(suites,{timeout=600,logDir=privateDir()}={}){
  const results=[];
  for(const suite of suites){
    const file=suite.includes('/')?suite:path.join('scripts',suite);
    const t=Date.now();
    const r=spawnSync(process.execPath,[file],{cwd:root,encoding:'utf8',maxBuffer:1<<26,timeout:timeout*1000,killSignal:'SIGKILL'});
    const output=(r.stdout||'')+(r.stderr||'')+(r.error&&r.error.code!=='ETIMEDOUT'?r.error.message:'');
    writeFileSync(path.join(logDir,path.basename(file)+'.log'),output);
    const timedOut=r.error?.code==='ETIMEDOUT'||r.signal==='SIGKILL';
    results.push({suite:file,ok:r.status===0&&!timedOut,status:r.status,timeout:timedOut,seconds:(Date.now()-t)/1000,output,repro:`node ${file}`});
  }
  return {results,logDir};
}

// Record what passed on which SHA, for the relay note (#1446). Not tracked by git.
function record(results,base){
  try{
    const sha=sh('git',['rev-parse','HEAD']).trim(),dirty=sh('git',['status','--porcelain']).trim().length>0;
    const dir=path.join(root,'.agent');mkdirSync(dir,{recursive:true});
    writeFileSync(path.join(dir,'last-test.json'),JSON.stringify({sha,dirty,base,at:new Date().toISOString(),suites:results.map(r=>({suite:r.suite,ok:r.ok,seconds:+r.seconds.toFixed(2)}))},null,1));
  }catch{}
}

function ciSummary(ref,{maxLines}){
  let runs=[];
  if(/^\d{1,6}$/.test(ref)){ // PR number → its head SHA → its runs
    const sha=sh('gh',['api',`repos/${REPO}/pulls/${ref}`,'--jq','.head.sha']).trim();
    if(sha)runs=JSON.parse(sh('gh',['api',`repos/${REPO}/actions/runs?head_sha=${sha}&per_page=20`])||'{"workflow_runs":[]}').workflow_runs.map(r=>r.id);
  }else runs=[ref];
  if(!runs.length){console.log(`Aucun run trouvé pour ${ref} (gh indisponible ?).`);return 3}
  const logDir=privateDir(),results=[];let pending=0;
  for(const run of runs){
    const jobs=JSON.parse(sh('gh',['api',`repos/${REPO}/actions/runs/${run}/jobs?per_page=50`])||'{"jobs":[]}').jobs;
    for(const j of jobs){
      if(j.status!=='completed'){pending++;continue}
      if(j.conclusion==='success'||j.conclusion==='skipped'){results.push({suite:j.name,ok:true});continue}
      const log=sh('gh',['api',`repos/${REPO}/actions/jobs/${j.id}/logs`]);
      writeFileSync(path.join(logDir,`job-${j.id}.log`),log);
      const step=(j.steps||[]).find(s=>s.conclusion==='failure');
      results.push({suite:`${j.name}${step?' › '+step.name:''}`,ok:false,status:j.conclusion,timeout:j.conclusion==='timed_out',seconds:(Date.parse(j.completed_at)-Date.parse(j.started_at))/1000||0,output:log,repro:`gh run rerun ${run} --failed  (job ${j.id})`});
    }
  }
  console.log(summarize(results,{maxLines,env:`CI ${ref}${pending?` · ${pending} jobs en cours`:''}`,logDir}));
  return pending?4:results.some(r=>!r.ok)?1:0;
}

export function main(argv=process.argv.slice(2)){
  let base='origin/main',timeout=600,maxLines=60,ci=null;const suites=[];
  for(let i=0;i<argv.length;i++){const a=argv[i];
    if(a==='--base')base=argv[++i];else if(a==='--timeout')timeout=+argv[++i];else if(a==='--lines')maxLines=+argv[++i];else if(a==='--ci')ci=argv[++i];
    else if(/\.m?js$/.test(a))suites.push(a);else{console.error('usage: npm run -s agent:test -- [suites…] [--base REF] [--timeout S] [--lines N] | --ci <run|pr>');return 2}}
  if(ci)return ciSummary(ci,{maxLines});
  let list=suites,env='suites demandées';
  if(!list.length){
    let files=[],full=false;try{files=changedFiles(root,base)}catch{full=true}
    const plan=selectTests(files,readdirSync(path.join(root,'scripts')),{full});
    list=plan.suites;env=`test:affected ${plan.mode}, ${files.length} fichiers modifiés, base ${base}`;
    if(!list.length){console.log(`agent:test — aucune suite concernée (${env})`);return 0}
  }
  const {results,logDir}=runSuites(list,{timeout});
  record(results,base);
  console.log(summarize(results,{maxLines,env:`${env} · node ${process.version}`,logDir}));
  return results.every(r=>r.ok)?0:1;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=main();
