import assert from 'node:assert/strict';
import {setupDailyRecaps,READ_ATTEMPTS} from '../src/ui/daily-recaps.js';
import {createDailyClient} from '../src/campaign/daily-challenge.js';
import {renderDailyBoard} from '../src/ui/daily-view.js';
import {createTranslator} from '../src/ui/i18n.js';

let current={owner:'a',client:{},day:'2026-11-30',safe:false},calls=0;
const replies=[];
const recaps=setupDailyRecaps({document:{},context:()=>current,read:()=>{calls++;return new Promise(resolve=>{replies.push(resolve)})}});
await recaps.wake();assert.equal(calls,0,'Active quests never claim a recap');
current.safe=true;
const pending=recaps.wake();await recaps.wake();assert.equal(calls,1,'Concurrent UI refreshes share one attempt');
current={...current,owner:'b'};const other=recaps.wake();assert.equal(calls,2);
replies[1](null);await other;
await recaps.wake();assert.equal(calls,2,'One bounded read per account and day');
current.day='2026-12-01';const next=recaps.wake();replies[2](null);await next;
assert.equal(calls,3,'Foreground discovery on a new day can read again');
const requests=[];
const client=createDailyClient({rpc:async(name,args)=>{requests.push({name,args});return {data:null}}});
await client.weekBoard('2026-11-23');await client.recap();
assert.deepEqual(requests,[{name:'lumen_daily_week_board',args:{p_day:'2026-11-23'}},{name:'lumen_daily_recap_peek',args:{}}]);
const part={participants:4,top:[{nickname:'<Ana>',rank:1,points:70,played:7,score:420,mine:false}],me:{rank:4,points:28,played:7,score:840}};
for(const locale of ['fr','en','es']){
 const html=renderDailyBoard(part,{weekly:true,t:createTranslator({locale}).t});
 assert.match(html,/&lt;Ana&gt;/);assert.match(html,/70/);assert.match(html,/28/);assert.doesNotMatch(html,/<Ana>/);
 const privateHtml=renderDailyBoard({participants:0,top:[],me:{rank:null,points:14,played:7,score:420}},{weekly:true,t:createTranslator({locale}).t});
 assert.match(privateHtml,/14/,'An opted-out player can still see their own points');
}
console.log('Daily recap scheduling and weekly FR/EN/ES presentation passed');
// Complete the old request after owner B. It cannot affect its scope.
replies[0]({kind:'week',day:'2026-11-23',board:{final:true}});await pending;
await recaps.wake();assert.equal(calls,3,'A late old-owner response neither shows nor reopens a read');

// #1101: catch-up RPC contract (reading the grid never starts an attempt).
{
 const calls=[];
 const client=createDailyClient({rpc:async(name,args)=>{calls.push({name,args});return {data:{}}}});
 await client.catchup('2026-12-02');await client.catchupBegin('2026-12-02','daily-2026-12-02-x');
 assert.deepEqual(calls,[{name:'lumen_daily_catchup',args:{p_day:'2026-12-02'}},{name:'lumen_daily_catchup_begin',args:{p_day:'2026-12-02',p_operation_id:'daily-2026-12-02-x'}}]);
 console.log('Daily catch-up client contract passed');
}

// #1151: the caller may refuse a recap (V2 keeps only the week closure): it is claimed
// once, never shown and never read again for the same account and day.
{
 let reads=0;const appended=[];
 const doc={activeElement:null,body:{append:node=>appended.push(node)}};
 const client={},recaps=setupDailyRecaps({document:doc,context:()=>({owner:'a',client,day:'2026-12-02',safe:true}),
  read:async()=>{reads++;return {kind:'day',day:'2026-12-01',board:{final:true,general:{},friends:{}}}},
  accept:recap=>recap.kind==='week_closure'});
 await recaps.wake();await recaps.wake();
 assert.equal(reads,1,'one read');
 assert.equal(appended.length,0,'a refused day recap is never shown');
 console.log('Daily recap filter (#1151) passed');
}

// #1393: reading never consumes the recap; it is acknowledged once displayed.
{
 const requests=[];let peek={error:null,status:200,data:{kind:'week_closure',day:'2026-12-14',board:{final:true}}};
 const client=createDailyClient({rpc:async(name,args)=>{requests.push({name,args});return name==='lumen_daily_recap_peek'?peek:{data:true,error:null,status:200}}});
 const recap=await client.recap();
 assert.equal(recap.kind,'week_closure');
 assert.equal(await client.recapSeen(recap),true);
 assert.deepEqual(requests,[{name:'lumen_daily_recap_peek',args:{}},{name:'lumen_daily_recap_seen',args:{p_kind:'week_closure',p_day:'2026-12-14'}}]);
 // A server without the read: the historical call marks it seen; nothing to acknowledge.
 requests.length=0;peek={data:null,error:{code:'PGRST202',message:'missing'},status:404};
 const legacy=await createDailyClient({rpc:async(name,args)=>{requests.push({name,args});
  return name==='lumen_daily_recap_peek'?peek:{data:{kind:'week_closure',day:'2026-12-14',board:{final:true}},error:null,status:200}}}).recap();
 assert.equal(legacy.kind,'week_closure');
 assert.deepEqual(requests.map(r=>r.name),['lumen_daily_recap_peek','lumen_daily_recap']);
 assert.equal(await createDailyClient({rpc:async()=>{throw Error('no call expected')}}).recapSeen(legacy),true,'already marked by the historical call');
 assert.equal(JSON.stringify(legacy).includes('acknowledged'),false,'the marker never travels');
 // Any other failure is an error: the recap stays due on the server.
 peek={data:null,error:{code:'57014',message:'timeout'},status:500};
 await assert.rejects(createDailyClient({rpc:async()=>peek}).recap(),/timeout/);
 console.log('Daily recap read and acknowledgement contract (#1393) passed');
}
{
 const node=()=>({remove(){},isConnected:true,focus(){},append(){},setAttribute(){},classList:{add(){}},addEventListener(){},querySelector:()=>({focus(){},innerHTML:''}),querySelectorAll:()=>[],dataset:{},style:{}});
 const doc={activeElement:null,createElement:()=>({...node(),textContent:''}),body:{append:n=>appended.push(n)}};
 let appended=[],seen=[],reads=0,current;
 const closure={kind:'week_closure',day:'2026-12-14',board:{final:true,top:[],me:null}};
 const t=key=>key,setup=read=>setupDailyRecaps({document:doc,context:()=>current,read,seen:recap=>{seen.push(recap.kind+':'+recap.day);return Promise.resolve(true)},
  t,locale:()=>'fr',formatDuration:s=>String(s),accept:recap=>recap.kind==='week_closure'});
 // 1. A read that fails (timeout, page frozen) consumes nothing and may be tried again,
 //    a bounded number of times per account and day.
 current={owner:'a',client:{},day:'2026-12-21',safe:true};
 let recaps=setup(async()=>{reads++;throw Error('daily_read_timeout')});
 for(let i=0;i<6;i++)await recaps.wake();
 assert.equal(reads,READ_ATTEMPTS,'a failed read is retried a few times, never in a loop');
 assert.deepEqual(seen,[],'nothing acknowledged without display');
 // 2. An answer received after the session changed is dropped, not acknowledged.
 reads=0;let resolve;recaps=setup(()=>{reads++;return new Promise(r=>{resolve=r})});
 const late=recaps.wake();current={...current,client:{}};resolve(closure);await late;
 assert.deepEqual(seen,[],'a dropped answer is not acknowledged');
 const again=recaps.wake();assert.equal(reads,2,'the new session reads it again');
 resolve(closure);await again;
 assert.equal(appended.length,1,'then shows it');
 assert.deepEqual(seen,['week_closure:2026-12-14'],'acknowledged once displayed');
 // 3. Kept while Mon ciel is busy: acknowledged only when it finally opens.
 appended=[];seen=[];const idle={owner:'b',client:{},day:'2026-12-21',safe:true};current=idle;
 recaps=setup(async()=>{current={...idle,safe:false};return closure});
 await recaps.wake();
 assert.equal(appended.length,0);assert.deepEqual(seen,[],'a pending recap is not acknowledged');
 current=idle;await recaps.wake();
 assert.equal(appended.length,1);assert.deepEqual(seen,['week_closure:2026-12-14'],'acknowledged when displayed');
 // 4. A recap refused by the screen (#1151) is acknowledged without display.
 appended=[];seen=[];current={owner:'c',client:{},day:'2026-12-21',safe:true};
 recaps=setup(async()=>({kind:'day',day:'2026-12-20',board:{final:true,general:{},friends:{}}}));
 await recaps.wake();
 assert.equal(appended.length,0);assert.deepEqual(seen,['day:2026-12-20']);
 // 5. A failed acknowledgement never breaks the pop-up.
 appended=[];current={owner:'d',client:{},day:'2026-12-21',safe:true};
 recaps=setupDailyRecaps({document:doc,context:()=>current,read:async()=>closure,seen:async()=>{throw Error('offline')},t,locale:()=>'fr',formatDuration:String});
 await recaps.wake();await new Promise(r=>setTimeout(r,0));
 assert.equal(appended.length,1);
 console.log('Daily recap marked seen only once displayed (#1393) passed');
}
