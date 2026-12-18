import assert from 'node:assert/strict';
import test from 'node:test';
import {setupDailyMorning,createMorningRecap,morningLine,morningHasResults,MORNING_KEY,PENDING_BOARD_MS} from '../src/ui/daily-morning.js';
import {setupDailyPushSettings} from '../src/ui/daily-push.js';
import {createTranslator} from '../src/ui/i18n.js';

// Minimal DOM: enough for the recap builder, the podium and focus handling.
class Node {
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.parentNode=null;this.attrs={};this.dataset={};this.text='';this.hidden=false;this.className='';this.listeners={};
    this.classList={add:(...n)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...n])].join(' ')}}}
  get parentElement(){return this.parentNode}
  get nextSibling(){const p=this.parentNode;return p?p.children[p.children.indexOf(this)+1]??null:null}
  get isConnected(){let n=this;while(n.parentNode)n=n.parentNode;return n.isBody===true}
  append(...nodes){for(const n of nodes){n.remove?.();n.parentNode=this;this.children.push(n)}}
  insertBefore(node,ref){node.remove();node.parentNode=this;const i=ref?this.children.indexOf(ref):-1;if(i<0)this.children.push(node);else this.children.splice(i,0,node)}
  remove(){const p=this.parentNode;if(p){p.children.splice(p.children.indexOf(this),1);this.parentNode=null}}
  setAttribute(k,v){this.attrs[k]=String(v)}
  set textContent(v){this.text=String(v??'');this.children=[]}
  get textContent(){return this.text+this.children.map(c=>c.textContent??'').join(' ')}
  addEventListener(type,fn){this.listeners[type]=fn}
  closest(sel){let n=this;while(n){if(sel==='button'&&n.tagName==='BUTTON')return n;if(sel==='[hidden]'&&n.hidden)return n;n=n.parentNode}return null}
  querySelectorAll(sel){const out=[];const walk=n=>{for(const c of n.children??[]){if(sel==='button'&&c.tagName==='BUTTON')out.push(c);walk(c)}};walk(this);return out}
  focus(){doc.activeElement=this}
}
const doc={activeElement:null,createElement:tag=>new Node(tag),body:Object.assign(new Node('body'),{isBody:true})};
const {t}=createTranslator({locale:'fr'});
const formatDuration=s=>`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
const find=(root,pred)=>{for(const c of root.children??[]){if(pred(c))return c;const f=find(c,pred);if(f)return f}return null};
const buttonOf=(root,action)=>find(root,n=>n.tagName==='BUTTON'&&n.dataset.action===action);

const yesterday={day:'2026-12-05',final:true,my_run:{status:'completed',score:95,catchup:false},
  general:{participants:42,top:[{nickname:'Ana',score:61,rank:1},{nickname:'Bo',score:70,rank:2},{nickname:'Cy',score:80,rank:3}],me:{rank:5,score:95}}};

test('own line: ranked, completed catch-up, unfinished and missed, in three languages',()=>{
  assert.equal(morningLine(yesterday,{t,formatDuration}),'Tu as fini en 1:35 : 5e sur 42');
  assert.equal(morningLine({my_run:{status:'completed',score:100,catchup:true},general:{me:null}},{t,formatDuration}),'Tu as fini en 1:40');
  assert.equal(morningLine({my_run:{status:'abandoned'},general:{}},{t,formatDuration}),'Tu ne l’as pas terminé.');
  assert.equal(morningLine({my_run:null,general:{}},{t,formatDuration}),'Dommage, tu n’étais pas au classement hier. Tente ta chance aujourd’hui !');
  for(const locale of ['en','es']){
    const tr=createTranslator({locale}).t;
    for(const line of [morningLine(yesterday,{t:tr,formatDuration}),morningLine({general:{}},{t:tr,formatDuration})])
      assert.doesNotMatch(line,/daily\./,'translated in '+locale);
  }
  assert.equal(morningHasResults({general:{top:[]},my_run:null}),false,'an empty day invents nothing');
  assert.equal(morningHasResults({general:{top:[]},my_run:{status:'started'}}),true);
});

test('recap shows podium, provisional note, push host and Jouer; × and Jouer close',()=>{
  let closed=0,played=0;
  const recap=createMorningRecap(doc,{...yesterday,final:false},{t,locale:()=>'fr',formatDuration,onClose:()=>closed++,onPlay:()=>played++});
  const text=recap.root.textContent;
  assert.match(text,/Le défi d’hier/);assert.match(text,/Ana/);assert.match(text,/provisoire/);
  assert.equal(recap.root.attrs.role,'dialog');
  recap.root.listeners.click({target:buttonOf(recap.root,'play')});
  assert.deepEqual([closed,played],[1,1]);
  recap.root.listeners.click({target:buttonOf(recap.root,'close')});
  assert.deepEqual([closed,played],[2,1]);
  const empty=createMorningRecap(doc,{day:'2026-12-05',general:{top:[]},my_run:null},{t,locale:()=>'fr',formatDuration,onClose(){},onPlay(){}});
  assert.match(empty.root.textContent,/nouveau défi/);assert.doesNotMatch(empty.root.textContent,/hier/);
});

function harness({local='open',todayRun=null,board=yesterday,offer=true,safe=true,readBoard=null}={}){
  const store=new Map(),reads=[],clock={now:0};
  const ctx={owner:'a',client:{},day:'2026-12-06',enabled:true,localToday:local,safe};
  const pushOffer={offered:0,released:0,async morningOffer(host){if(!offer)return false;this.offered++;host.append(new Node('div'));return true},releaseOffer(){this.released++}};
  const read=async day=>{reads.push(day);return day===ctx.day?{day,my_run:todayRun,general:{top:[]}}:board};
  doc.body.children=[];
  const morning=setupDailyMorning({document:doc,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
    context:()=>ctx,t,locale:()=>'fr',formatDuration,pushOffer,
    now:()=>clock.now,readBoard:day=>readBoard?readBoard(day,read):read(day)});
  return {clock,morning,store,reads,ctx,pushOffer};
}

test('first opening of the Paris day: two bounded reads, one pop-up, never again that day',async()=>{
  const h=harness();
  await h.morning.wake();
  assert.deepEqual(h.reads,['2026-12-06','2026-12-05'],'today then yesterday');
  assert.equal(doc.body.children.length,1);assert.equal(h.morning.open(),true);
  assert.equal(h.store.get(MORNING_KEY+':a'),'2026-12-06');
  await h.morning.wake();assert.equal(h.reads.length,2,'no read while open');
  h.morning.close();assert.equal(h.pushOffer.released,1,'the band goes back to its place');
  await h.morning.wake();assert.equal(h.reads.length,2,'once per account and day');
  h.ctx.day='2026-12-07';await h.morning.wake();assert.equal(h.reads.length,4,'a new Paris day shows again');
});

test('today already started here or elsewhere: no pop-up, at most one read',async()=>{
  const local=harness({local:'started'});
  await local.morning.wake();assert.equal(local.reads.length,0,'this device knows: no read');
  const remote=harness({todayRun:{status:'completed'}});
  await remote.morning.wake();
  assert.deepEqual(remote.reads,['2026-12-06']);assert.equal(remote.morning.open(),false);
  await remote.morning.wake();assert.equal(remote.reads.length,1);
});

test('empty yesterday: reminder band and Jouer only, nothing when the reminder is already on',async()=>{
  const withBand=harness({board:{day:'2026-12-05',general:{top:[]},my_run:null}});
  await withBand.morning.wake();assert.equal(withBand.morning.open(),true);
  withBand.morning.close();
  const nothing=harness({board:{day:'2026-12-05',general:{top:[]},my_run:null},offer:false});
  await nothing.morning.wake();assert.equal(nothing.morning.open(),false);
  assert.equal(nothing.store.get(MORNING_KEY+':a'),'2026-12-06','a bare « Jouer » is skipped for the day');
});

test('not idle: waits, then shows the kept board without re-reading',async()=>{
  const h=harness({safe:false});
  await h.morning.wake();assert.equal(h.reads.length,0,'nothing is read during a game');
  h.ctx.safe=true;const shown=harness();await shown.morning.wake();assert.equal(shown.morning.open(),true);
  shown.morning.close();
  const owner=harness();owner.ctx.owner=null;await owner.morning.wake();assert.equal(owner.reads.length,0,'guests never see it');
  const off=harness();off.ctx.enabled=false;await off.morning.wake();assert.equal(off.reads.length,0,'V1 or daily off: nothing');
});

test('#1323 an open recap from the day before gives way to the new day, once',async()=>{
  const h=harness();
  assert.equal(await h.morning.wake(),'open');
  h.ctx.day='2026-12-07';
  assert.equal(await h.morning.wake(),'open');
  assert.equal(doc.body.children.length,1,'never two recaps');
  assert.deepEqual(h.reads.slice(2),['2026-12-07','2026-12-06'],'yesterday only, no queue of late recaps');
  h.morning.close();assert.equal(await h.morning.wake(),'done');assert.equal(h.reads.length,4);
});

test('#1323 a failed or interrupted read never counts as seen',async()=>{
  let fail=true;const h=harness({readBoard:async(day,read)=>{if(fail)throw Error('offline');return read(day)}});
  assert.equal(await h.morning.wake(),'retry');
  assert.equal(h.store.size,0);
  fail=false;assert.equal(await h.morning.wake(),'open');
});

test('#1323 Mon ciel left during the reads: kept a few minutes, then today is checked again',async()=>{
  const leave=harness({readBoard:async(day,read)=>{const board=await read(day);if(day!==leave.ctx.day)leave.ctx.safe=false;return board}});
  assert.equal(await leave.morning.wake(),'wait');
  assert.equal(leave.store.size,0,'not shown, not seen');
  leave.ctx.safe=true;leave.clock.now+=60_000;
  assert.equal(await leave.morning.wake(),'open');assert.equal(leave.reads.length,2,'no second read');
  let run=null;
  const late=harness({readBoard:async(day,read)=>{const board=await read(day);if(day!==late.ctx.day)late.ctx.safe=false;else board.my_run=run;return board}});
  assert.equal(await late.morning.wake(),'wait');
  late.ctx.safe=true;late.clock.now+=PENDING_BOARD_MS;run={status:'started'};
  assert.equal(await late.morning.wake(),'done','started on another device meanwhile');
  assert.equal(late.morning.open(),false);
});

test('#1323 today started here while the reads are under way: nothing',async()=>{
  const h=harness({readBoard:async(day,read)=>{h.ctx.localToday='started';return read(day)}});
  assert.equal(await h.morning.wake(),'done');assert.equal(h.morning.open(),false);
});

test('push band in the morning recap: Plus tard hides it for today without the account-wide dismissal',async()=>{
  const elements=new Map(),dismissed=[];
  const el=id=>{if(!elements.has(id))elements.set(id,Object.assign(new Node('div'),{id}));return elements.get(id)};
  const modal=new Node('div');modal.append(el('dailyPushOffer'));
  let enabled=false,permission='default';
  const client={permission:()=>permission,supported:true,owner:()=> 'a',dismissed:()=>dismissed.length>0,dismiss:()=>dismissed.push(1),
    read:async()=>({owner:'a',available:true,dailyEnabled:enabled,deviceRegistered:enabled,vapidPublicKey:'k'}),
    enable:async()=>{permission='granted';enabled=true;return true},refreshDevice:async()=>{},ownerChanged:async()=>{}};
  const settings=setupDailyPushSettings({client,t:k=>k,document:{getElementById:el}});
  const host=new Node('div');
  assert.equal(await settings.morningOffer(host),true);
  assert.equal(el('dailyPushOffer').parentNode,host);assert.equal(el('dailyPushOffer').hidden,false);
  el('dailyPushOfferLater').onclick();
  assert.equal(dismissed.length,0,'tomorrow it is offered again');assert.equal(el('dailyPushOffer').hidden,true);
  settings.releaseOffer();assert.equal(el('dailyPushOffer').parentNode,modal,'back in the result screen');
  await settings.morningOffer(host);
  await el('dailyPushOfferEnable').onclick();
  assert.equal(el('dailyPushOffer').hidden,false,'confirmation stays in place');
  assert.equal(el('dailyPushOfferAsk').hidden,true);
  assert.equal(el('dailyPushOfferStatus').textContent,'daily.pushOn');
  settings.releaseOffer();
  assert.equal(await settings.morningOffer(host),false,'already on for this device: no band');
  const unsupported=setupDailyPushSettings({client:{...client,permission:()=>'unsupported'},t:k=>k,document:{getElementById:el}});
  assert.equal(await unsupported.morningOffer(host),false);
});
