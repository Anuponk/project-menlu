#!/usr/bin/env node
// Exact line windows for functions in large files (#1449), so an agent reads 30 lines, not 8 800.
// Usage: npm run -s agent:locate -- <name|/regex/> [file…] [--callers] [--clusters]
// Default file: src/ui/game-screen.js. Functions nested in startGameScreen are found too.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const acorn=createRequire(import.meta.url)('acorn');

export function functionsOf(file){
  const src=fs.readFileSync(file,'utf8');
  const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'module',locations:true,allowHashBang:true});
  const out=[];
  const add=(name,node,depth)=>out.push({name,start:node.loc.start.line,end:node.loc.end.line,depth});
  const visit=(nodes,depth)=>{for(const n of nodes||[]){
    const d=n.type==='ExportNamedDeclaration'||n.type==='ExportDefaultDeclaration'?n.declaration:n;
    if(!d)continue;
    if(d.type==='FunctionDeclaration'&&d.id){add(d.id.name,n,depth);if(depth<2)visit(d.body.body,depth+1)}
    else if(d.type==='VariableDeclaration')for(const v of d.declarations){
      if(v.id?.type==='Identifier'&&/Function|ArrowFunction/.test(v.init?.type||'')){add(v.id.name,v,depth);if(depth<2&&v.init.body?.body)visit(v.init.body.body,depth+1)}}
  }};
  visit(ast.body,0);
  return out;
}

// Responsibility clusters of game-screen.js, by name (the module plan of #1449).
export const CLUSTERS=[
  ['daily','daily|Daily|week|Week|archive|Archive|morning|recap|Recap'],
  ['ranking','rank|Rank|podium|Podium|leader|score|Score|highscore'],
  ['cloud','cloud|Cloud|sync|Sync|outbox|Outbox|hydrat|Hydrat|digest|restore|Restore|persist|Persist|backup|mirror|canonical|Canonical|legacy|Legacy'],
  ['commerce','shop|Shop|store|Store|premium|Premium|purchase|Purchase|offer|Offer|price|Price|wallet|Wallet|commerce|quota|Quota|entitle'],
  ['account','auth|Auth|account|Account|signIn|signin|signOut|login|Login|nickname|Nickname|profile|Profile|guest|Guest|erase'],
  ['social','friend|Friend|challenge|Challenge|duel|Duel|invite|Invite|social|Social|share|Share|circle|Circle'],
  ['notifications','push|Push|notif|Notif|bell|Bell|toast|Toast'],
  ['learning','learn|Learn|tutorial|Tutorial|guide|Guide|onboard|Onboard|intro|Intro|teach|lesson|scripted|Scripted'],
  ['admin','admin|Admin|cockpit|Cockpit|support|Support|diagnos|Diagnos|qa|Qa|QA'],
  ['sky','sky|Sky|constellation|Constellation|adventure|Adventure|chapter|Chapter|pack|Pack|map|Map|v2|V2'],
  ['board','board|Board|cell|Cell|grid|Grid|attempt|Attempt|hint|Hint|verify|Verify|undo|Undo|drag|Drag|tap|Tap|clock|Clock|timer|Timer|solve|Solve|win|Win|victory|Victory|mark|Mark|star|Star|badge|Badge|quest|Quest|puzzle|Puzzle'],
];
export function clusterOf(name){for(const [c,re] of CLUSTERS)if(new RegExp(re).test(name))return c;return 'shell'}

function main(argv=process.argv.slice(2)){
  const flags=new Set(argv.filter(a=>a.startsWith('--')));const pos=argv.filter(a=>!a.startsWith('--'));
  const files=pos.slice(1).length?pos.slice(1):['src/ui/game-screen.js'];
  if(flags.has('--clusters')){
    for(const f of files){const fns=functionsOf(f).filter(x=>x.depth===1);const by=new Map();
      for(const x of fns){const c=clusterOf(x.name);const v=by.get(c)||{n:0,lines:0};v.n++;v.lines+=x.end-x.start+1;by.set(c,v)}
      console.log(`${f}: ${fns.length} fonctions internes`);for(const [c,v] of [...by].sort((a,b)=>b[1].lines-a[1].lines))console.log(`  ${c.padEnd(14)} ${String(v.n).padStart(4)} fonctions ${String(v.lines).padStart(5)} lignes`);}
    return 0;
  }
  const q=pos[0];if(!q){console.error('usage: npm run -s agent:locate -- <name|/regex/> [file…] [--callers] | --clusters [file…]');return 2}
  const re=q.startsWith('/')&&q.endsWith('/')?new RegExp(q.slice(1,-1)):null;
  let found=0;
  for(const f of files)for(const x of functionsOf(f)){
    if(re?!re.test(x.name):x.name!==q)continue;found++;
    let callers='';
    if(flags.has('--callers')){const c=execFileSync('git',['grep','-c','-w',x.name,'--','src','scripts'],{encoding:'utf8'}).trim().split('\n').slice(0,6).join(', ');callers=` · ${c}`}
    console.log(`${f}:${x.start}-${x.end} ${x.name} (${x.end-x.start+1} l., ${clusterOf(x.name)}) → sed -n '${x.start},${Math.min(x.end,x.start+60)}p' ${f}${callers}`);
    if(found>=20){console.log('… 20 résultats au plus');return 0}
  }
  if(!found){console.log(`Aucune fonction « ${q} » dans ${files.join(', ')} ; essayer : git grep -n "${q}" -- src`);return 1}
  return 0;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=main();
