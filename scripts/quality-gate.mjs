import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import os from "node:os";
import {spawn,spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
// #1434: reports go to LUMEN_VALIDATION_DIR, else a private temp directory, never to tracked files.
const validationDir=evidenceDir();
fs.mkdirSync(validationDir,{recursive:true});
// A failed suite must not upload JSON left in the checkout by a previous run.
for(const output of [...browserSuites.map(s=>s.output),'ci-quality-summary.json'])
 fs.rmSync(path.join(validationDir,output),{force:true});
import {evidenceDir} from './evidence-path.mjs';
import {browserSuites,selectQualityPlan} from './quality-gate-browser-suites.mjs';
import {selectNodeSuites} from "./quality-gate-suites.mjs";
import {runPool} from "./quality-gate-pool.mjs";

const started=[];
const summary=[];
const startedAt=Date.now();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function run(command,args,{env=process.env,cwd=root,label=command}={}){
 return new Promise((resolve,reject)=>{
  const t=Date.now(),child=spawn(command,args,{cwd,env,stdio:"inherit",shell:false});
  child.on("error",reject);
  child.on("exit",code=>{
   summary.push({label,seconds:Math.round((Date.now()-t)/100)/10,ok:code===0});
   if(code===0)resolve();else reject(Error(label+" failed with exit code "+code));
  });
 });
}
function mime(file){
 const ext=path.extname(file).toLowerCase();
 return {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json; charset=utf-8",".svg":"image/svg+xml"}[ext]||"application/octet-stream";
}
function startServer(){
 return new Promise((resolve,reject)=>{
  const port=Number(process.env.LUMEN_TEST_PORT||8000);
  const server=http.createServer((req,res)=>{
   try{
    const url=new URL(req.url,"http://127.0.0.1"),raw=decodeURIComponent(url.pathname),relative=(raw==="/"||/^\/admin\/analytics\/?$/.test(raw))?"index.html":/^\/admin\/?$/.test(raw)?"src/admin/index.html":raw.replace(/^\/+/, "");
    const file=path.resolve(root,relative),fromRoot=path.relative(root,file);
    if(fromRoot.startsWith("..")||path.isAbsolute(fromRoot)){res.writeHead(403);res.end("Forbidden");return}
    const stat=fs.existsSync(file)?fs.statSync(file):null;
    const target=stat?.isDirectory()?path.join(file,"index.html"):file;
    if(!fs.existsSync(target)){res.writeHead(404);res.end("Not found");return}
    res.writeHead(200,{"Content-Type":mime(target),"Cache-Control":"no-store"});fs.createReadStream(target).pipe(res);
   }catch(error){res.writeHead(500);res.end(String(error))}
  });
  server.once("error",reject);
  server.listen(port,"127.0.0.1",()=>{started.push(()=>new Promise(done=>server.close(()=>done())));resolve({server,port})});
 });
}
function chromeCandidates(){
 const c=[];
 if(process.env.LUMEN_CHROME_BIN)c.push(process.env.LUMEN_CHROME_BIN);
 if(process.platform==="win32"){
  for(const base of [process.env.PROGRAMFILES,process.env["PROGRAMFILES(X86)"],process.env.LOCALAPPDATA]){
   if(base)c.push(path.join(base,"Google","Chrome","Application","chrome.exe"),path.join(base,"Microsoft","Edge","Application","msedge.exe"));
  }
 }else{
  c.push("/usr/bin/chromium","/usr/bin/chromium-browser","/usr/bin/google-chrome","/usr/bin/google-chrome-stable");
 }
 return c.find(x=>x&&fs.existsSync(x));
}
async function stopProcess(child){
 if(!child||child.exitCode!==null)return;
 if(process.platform==="win32"){
  spawnSync("taskkill",["/PID",String(child.pid),"/T","/F"],{stdio:"ignore"});
 }else{
  child.kill("SIGTERM");await sleep(250);if(child.exitCode===null)child.kill("SIGKILL");
 }
}
async function startChrome(port){
 const executable=chromeCandidates();
 if(!executable)throw Error("Chrome/Chromium not found. Set LUMEN_CHROME_BIN to the browser executable.");
 let lastError="";
 for(let attempt=1;attempt<=3;attempt++){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),"lumen-quality-"));
  // Keep French regression expectations independent of the runner's language.
  const settings=path.join(profile,"Default");
  fs.mkdirSync(settings);
  fs.writeFileSync(path.join(settings,"Preferences"),JSON.stringify({intl:{accept_languages:"fr-FR,fr"}}));
  const args=["--headless=new","--remote-debugging-port="+port,"--remote-debugging-address=127.0.0.1","--user-data-dir="+profile,"--no-first-run","--no-default-browser-check","--disable-dev-shm-usage","--disable-background-networking","--disable-component-update","--no-sandbox","about:blank"];
  const child=spawn(executable,args,{cwd:root,stdio:["ignore","ignore","pipe"],shell:false});
  let chromeStderr="";child.stderr?.on("data",chunk=>{chromeStderr=(chromeStderr+chunk.toString()).slice(-8000)});
  let cleaned=false;
  const cleanup=async()=>{if(cleaned)return;cleaned=true;await stopProcess(child);for(let attempt=0;attempt<5;attempt++){try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100});break}catch(error){if(attempt===4)console.warn("Chrome profile cleanup skipped:",error.message);await sleep(200*(attempt+1))}}};
  started.push(cleanup);
  let ready=false;
  for(let i=0;i<450;i++){
   if(child.exitCode!==null){lastError="Chrome exited before CDP became ready";break}
   try{const response=await fetch("http://127.0.0.1:"+port+"/json/version");if(response.ok){ready=true;break}}catch(_){}
   await sleep(100);
  }
  if(ready)return {child,profile,cleanup};
  lastError=(lastError||"Chrome CDP did not become ready on port "+port)+(chromeStderr?"\nChrome stderr:\n"+chromeStderr:"");
  await cleanup();const index=started.indexOf(cleanup);if(index>=0)started.splice(index,1);
  if(attempt<3){console.warn("Chrome startup attempt "+attempt+" failed on CDP port "+port+"; retrying with a fresh profile.");await sleep(1000)}
 }
 throw Error(lastError);
}
async function runBrowser(script,output,port,suiteEnv){
 const chrome=await startChrome(port);
 try{
  await run(process.execPath,[path.join("scripts",script),path.join(validationDir,output)],{
   env:{...process.env,...suiteEnv,LUMEN_TEST_URL:"http://127.0.0.1:"+(process.env.LUMEN_TEST_PORT||8000)+"/",LUMEN_CDP_URL:"http://127.0.0.1:"+port},
   label:script
  });
 }finally{await chrome.cleanup();const index=started.indexOf(chrome.cleanup);if(index>=0)started.splice(index,1)}
}
async function cleanup(){
 while(started.length){const fn=started.pop();try{await fn()}catch(_){}}
}
let failed=null;
let plan=null;
try{
 plan=selectQualityPlan(process.argv.slice(2));
 const workers=Number(process.env.LUMEN_BROWSER_WORKERS||1);
 if(![1,2].includes(workers))throw Error("LUMEN_BROWSER_WORKERS must be 1 or 2");
 console.log("LUMEN quality gate — Node "+process.version+" — "+process.platform);
 console.log("Scope: "+plan.scope);
 if(plan.phase!=='browser')for(const suite of selectNodeSuites(plan.scope))await run(process.execPath,[path.join('scripts',suite)],{label:suite});
 if(plan.phase!=='node'){
  await startServer();
  await runPool(plan.suites.map(({script,output,port,env})=>()=>runBrowser(script,output,port,env)),workers);
 }
}catch(error){failed=error;console.error("\nQUALITY GATE FAILED:",error.message)}
finally{
 await cleanup();
 console.log("\nQuality summary");
 for(const item of summary)console.log((item.ok?"✓":"✗"),item.label,item.seconds+"s");
 console.log("Total",Math.round((Date.now()-startedAt)/100)/10+"s");
 const report={schema:1,kind:"quality",phase:plan?.phase||null,shard:plan?.shard||null,at:new Date().toISOString(),sha:process.env.GITHUB_SHA||null,
  platform:process.platform,node:process.version,browserWorkers:Number(process.env.LUMEN_BROWSER_WORKERS||1),
  seconds:(Date.now()-startedAt)/1000,ok:!failed,error:failed?.message||null,suites:summary};
 fs.writeFileSync(path.join(validationDir,"ci-quality-summary.json"),JSON.stringify(report,null,2)+'\n');
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `Quality: ${report.ok?'PASS':'FAIL'}; ${report.seconds.toFixed(1)}s; ${summary.length} suites attempted.\n`+
  summary.filter(item=>!item.ok).map(item=>`- Failed: ${item.label}\n`).join(''));
}
if(failed)process.exitCode=1;
