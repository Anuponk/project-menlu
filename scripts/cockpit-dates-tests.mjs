import test from 'node:test';
import assert from 'node:assert/strict';

// #708 (24/11): the former 15-minute « Signal ancien » rule is replaced by
// player-health.js (last known state, freshness apart): see player-health-tests.mjs.
test('dates keep Auth, game activity, durable commits and pending observations independent', async()=>{
 const {playerDates}=await import('../src/ui/cockpit-dates.js');
 // #708 (24/11): analytics collection stopped on 25/10, so last_seen froze there while the
 // player kept playing; activity now comes from the last completed quest receipt.
 const source={last_seen:'2026-10-25T05:00:00Z',updated_at:'2026-10-25T06:00:00Z'};
 const proof={auth_at:'2026-10-23T10:00:00Z',game_at:'2026-11-24T08:18:37Z',domains:{wallet:'2026-10-24T10:00:00Z'},state:'pending'};
 const before=JSON.stringify({source,proof});
 const result=playerDates(source,proof);
 assert.equal(result.activity,proof.game_at,'never the frozen analytics date');assert.equal(result.auth,proof.auth_at);
 assert.equal(playerDates(source,{auth_at:proof.auth_at}).activity,undefined,'no receipt: unavailable, never Auth');
 assert.equal(result.domains.wallet,proof.domains.wallet);assert.equal(result.state,'pending');
 assert.equal(JSON.stringify({source,proof}),before);
 assert.equal(playerDates({...source,last_seen:'2026-10-25T07:00:00Z'},proof).activity,proof.game_at);
 assert.deepEqual(playerDates(source).domains,{});assert.equal(playerDates(source).auth,undefined);
 assert.equal(playerDates(source,{...proof,state:'confirmed'}).state,'observed');
});
test('dates show qualified absence, local timezone, full time, UTC and signal age',async()=>{
 const {datePresentation}=await import('../src/ui/cockpit-dates.js');
 assert.equal(datePresentation(undefined).text,'Indisponible');
 assert.equal(datePresentation(null).text,'Jamais observée');
 assert.equal(datePresentation('not-a-date').text,'Indisponible');
 const options={now:Date.parse('2026-10-25T06:30:00Z'),timeZone:'Europe/Paris'};
 const p=datePresentation('2026-10-25T05:30:00Z',options);
 assert.match(p.text,/06:30:00/);assert.match(p.title,/05:30:00.*UTC/);assert.match(p.title,/60 min/);
 assert.match(datePresentation('2026-10-25T05:30:00Z',{...options,timeZone:'America/New_York'}).text,/01:30:00/);
});
test('timeline never publishes a stale account result or an older player selection',async()=>{
 // #1566: the player sessions now open in Cockpit Central › Support (support-tools.js).
 const {mountSupportWorkspace}=await import('../src/admin/support-tools.js');
 let resolve,owner='admin';const pending=new Promise(r=>resolve=r);
 const node=()=>({children:[],textContent:'',isConnected:true,dataset:{},append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c}});
 const box=node(),root={isConnected:true,ownerDocument:{createElement:node},querySelector:s=>s==='[data-support-player]'?box:null};
 const load={inbox:async()=>({mountFeedbackInbox:()=>({load(){},filterPlayer(){}})}),support:async()=>({mountSupportDossier(){},mountSupportLookup(){}}),i18n:async()=>({createTranslator:()=>({t:k=>k})}),
  sessions:async()=>({renderPlayerSessions:host=>{host.textContent='stale'}}),adventure:async()=>({mountAdventureAccess(){}}),play:async()=>({mountPlayInvitation(){}}),content:async()=>({CONTENT_PACKS:[]})};
 const workspace=await mountSupportWorkspace(root,{client:{rpc:()=>pending},owner:'admin',authorized:()=>owner==='admin',load});
 const loading=workspace.showPlayer('player');await new Promise(r=>setTimeout(r,0));
 owner='other';box.children=['new account'];
 resolve({data:[],error:null});await loading;assert.deepEqual(box.children,['new account']);
});
