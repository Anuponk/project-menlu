import {gameScreenSource} from './game-screen-source.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=gameScreenSource();
const extract=(name,next)=>source.slice(source.indexOf('function '+name+'('),source.indexOf('\nfunction '+next,source.indexOf('function '+name+'(')));
test('#1566: only the capability shows Cockpit Central and the previews; a QA profile keeps its tools',()=>{
 const run=({capability,qa})=>{
  const nodes={adminTools:{},qaAccountTools:{},adminDesktopCockpit:{},adminPreviewTools:{}};
  const context=vm.createContext({syncAdministrationMenu:()=>{},navPreview:{sync(){}},hasInternalCapability:name=>capability&&name==='analytics_cockpit',qaActive:qa,document:{getElementById:id=>nodes[id]}});
  vm.runInContext(extract('updateAdminTools','cloudReconciliationMessage')+';updateAdminTools()',context);
  return Object.fromEntries(Object.entries(nodes).map(([id,node])=>[id,node.hidden]));
 };
 assert.deepEqual(run({capability:false,qa:false}),{adminTools:true,qaAccountTools:true,adminDesktopCockpit:true,adminPreviewTools:true},'a player gains no access');
 assert.deepEqual(run({capability:true,qa:false}),{adminTools:false,qaAccountTools:false,adminDesktopCockpit:false,adminPreviewTools:false},'an administrator sees Cockpit Central');
 assert.deepEqual(run({capability:false,qa:true}),{adminTools:false,qaAccountTools:false,adminDesktopCockpit:true,adminPreviewTools:true},'a QA profile keeps only its own tools');
});
test('#1566: support sessions in Cockpit Central: refusals are visible, stale answers never replace the next player',async()=>{
 const {mountSupportWorkspace,playerTarget}=await import('../src/admin/support-tools.js');
 assert.equal(playerTarget('u:abc'),'abc');assert.equal(playerTarget('a:guest'),null);assert.equal(playerTarget('u:'),null);
 const node=(tag='div')=>({tag,children:[],textContent:'',isConnected:true,className:'',dataset:{},append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},querySelector(){return null},scrollIntoView(){}});
 const doc={createElement:node};
 const player=node(),inboxHost=node(),lookupHost=node(),root={...node(),ownerDocument:doc,querySelector:s=>({'[data-support-player]':player,'[data-support-inbox]':inboxHost,'[data-support-lookup]':lookupHost})[s]??null};
 const mounted=[],calls=[];let release,allowed=true;
 const pending=new Promise(r=>release=r);
 const client={rpc:(name,args)=>{calls.push([name,args.p_player_key]);return args.p_player_key==='u:old'?pending:Promise.reject(Error('Bearer PRIVATE'))}};
 let inboxOptions;
 const load={
  inbox:async()=>({mountFeedbackInbox:(host,options)=>{inboxOptions=options;return {load(){},filterPlayer(){}}}}),
  support:async()=>({mountSupportDossier:(host,o)=>mounted.push(['dossier',o.target,o.owner,o.authorized]),mountSupportLookup:(host,o)=>mounted.push(['lookup',o.owner,o.authorized])}),
  i18n:async()=>({createTranslator:()=>({t:k=>k})}),
  sessions:async()=>({renderPlayerSessions:(host,data)=>{host.textContent='sessions:'+data.player}}),
  adventure:async()=>({mountAdventureAccess:(host,o)=>mounted.push(['adventure',o.target,o.owner,o.authorized,o.packs.length>0])}),
  play:async()=>({mountPlayInvitation:(host,o)=>mounted.push(['play',o.target,o.owner,o.authorized])}),
  content:async()=>({CONTENT_PACKS:[{id:'base-real-sky'}]}),
 };
 const workspace=await mountSupportWorkspace(root,{client,owner:'admin',authorized:()=>allowed,load});
 assert.equal(inboxOptions.authorized(),true);assert.equal(mounted[0][0],'lookup');assert.equal(mounted[0][1],'admin');
 const stale=workspace.showPlayer('old');
 await new Promise(r=>setTimeout(r,0));
 await workspace.showPlayer('current');
 assert.match(player.children.at(-1).textContent,/indisponible/,'a refused read says so');
 assert(!JSON.stringify(player.children.map(c=>c.textContent)).includes('PRIVATE'),'no transport detail is shown');
 release({data:{player:'old'}});await stale;
 assert(!player.children.some(c=>/sessions:old/.test(c.textContent)),'the stale answer never replaces the next player');
 const tools=mounted.filter(m=>m[1]==='current');
 assert.deepEqual(tools.map(m=>m[0]),['dossier','adventure','play']);
 assert(tools.every(m=>m[2]==='admin'&&m[3]()===true),'every panel gets the operator and a live guard');
 assert.equal(tools.find(m=>m[0]==='adventure')[4],true,'the adventure panel receives the catalogue packs');
 await workspace.showPlayer('other');
 assert(tools.every(m=>m[3]()===false),'selecting another player revokes the previous panels');
 allowed=false;
 assert.equal(inboxOptions.authorized(),false,'an account switch revokes the inbox actions');
 assert.deepEqual(calls.map(c=>c[1]),['u:old','u:current','u:other']);
});
test('#1392/#1566: the player view of Cockpit Central shows the storage health once read, or says it is unavailable',async()=>{
 const {mountSupportWorkspace}=await import('../src/admin/support-tools.js');
 const node=(tag='div')=>({tag,children:[],textContent:'',isConnected:true,className:'',dataset:{},append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},querySelector(){return null},scrollIntoView(){}});
 const doc={createElement:node},player=node();
 const root={...node(),ownerDocument:doc,querySelector:s=>({'[data-support-player]':player,'[data-support-inbox]':node(),'[data-support-lookup]':node()})[s]??null};
 const calls=[];let refuse=false;
 const client={rpc:async(name,args)=>{calls.push([name,args]);if(name==='lumen_admin_player_health'){if(refuse)throw Error('Bearer PRIVATE');return {data:{players:{'u:p1':{facts:true}}}}}return {data:{player:'p1'}}}};
 const load={inbox:async()=>({mountFeedbackInbox:()=>({load(){},filterPlayer(){}})}),support:async()=>({mountSupportDossier(){},mountSupportLookup(){}}),
  i18n:async()=>({createTranslator:()=>({t:k=>k})}),sessions:async()=>({renderPlayerSessions(){}}),adventure:async()=>({mountAdventureAccess(){}}),
  play:async()=>({mountPlayInvitation(){}}),content:async()=>({CONTENT_PACKS:[]}),
  health:async()=>({playerHealth:(facts)=>facts?{state:'trouble',icon:'⚠',label:'En difficulté',reasons:['Stockage local presque plein · copies de sauvegarde 7,1 Mo']}:{state:'unknown',icon:'?',label:'Inconnu',reasons:['x']}})};
 const workspace=await mountSupportWorkspace(root,{client,owner:'admin',authorized:()=>true,load});
 await workspace.showPlayer('p1');
 assert.deepEqual(calls.find(c=>c[0]==='lumen_admin_player_health')[1],{p_player_keys:['u:p1']},'one bounded read for this player');
 assert.equal(player.children[0].dataset.health,'trouble');
 assert.match(player.children[0].textContent,/En difficulté · Stockage local presque plein · copies de sauvegarde 7,1 Mo/);
 refuse=true;await workspace.showPlayer('p1');
 assert.equal(player.children[0].textContent,'Santé du joueur indisponible.');
 assert(!JSON.stringify(player.children.map(c=>c.textContent)).includes('PRIVATE'));
});
test('explicit Auth, confirmed domain receipts and waiting devices remain independent across resume',async()=>{
 const {playerDates}=await import('../src/ui/cockpit-dates.js');
 const player={last_seen:'2026-10-23T10:00:00Z'},proof={auth_at:'2026-10-22T10:00:00Z',domains:{canonical:null,legacy:null,wallet:'2026-10-23T09:00:00Z'},state:'pending'};
 const opening=playerDates({...player,last_seen:'2026-10-25T05:00:00Z'},proof);
 assert.equal(opening.auth,proof.auth_at);assert.equal(opening.domains.wallet,proof.domains.wallet);
 const reconnect=playerDates(player,{...proof,auth_at:'2026-10-25T06:00:00Z'});assert.notEqual(reconnect.auth,opening.auth);
 assert.equal(reconnect.domains.wallet,opening.domains.wallet);
 const resumed=playerDates(player,{...proof,domains:{...proof.domains,wallet:'2026-10-25T07:00:00Z'},state:'confirmed'});
 assert.equal(resumed.auth,opening.auth);assert.notEqual(resumed.domains.wallet,opening.domains.wallet);assert.equal(resumed.state,'observed');
});
