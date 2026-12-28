// V2 morning recap · Real page and stylesheet on a phone. The fixture backend does not
// hydrate a cloud profile (see v2-week-chrono-browser-tests.mjs, closure), so the
// scheduler is driven in the page with the shipped module: yesterday's own result,
// podium, the real reminder band (#dailyPushOffer) and « Jouer le défi du jour » fit on
// one screen at 360 × 640 and 390 × 844. « Plus tard » hides the band for today only;
// « Jouer » closes the recap, puts the band back and is not shown again that day.
// #1323 · Then the game's own wiring, on a signed-in profile with a hydrated cloud
// save (the mastery fixture) and a daily backend: the recap opens by itself over Mon
// ciel, also while a bonus quest waits under it; yesterday played, not played or not
// finished; nothing once today is started; once a day; before the Monday closure.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { BASE, fixture, dailyQuest } from './v2-browser-fixture.mjs';
import { masteryFixture } from './fixtures/mastery-states.mjs';
import { officialDailyJourney } from './daily-challenge-browser.mjs';

const { send, evaluate, errors } = await connectBrowser();
await send('Page.enable');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

async function open(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
  const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: fixture(true, null, undefined, false, 'fr') });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  await sleep(1200);
  await acknowledgeLearningMilestones(evaluate).catch(() => {});
}

try {
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    await open(width, height);
    const shown = await evaluate(
      `(async()=>{
      const {setupDailyMorning}=await import('/src/ui/daily-morning.js');
      const {createTranslator}=await import('/src/ui/i18n.js');
      const offer=document.getElementById('dailyPushOffer'),home=offer.parentElement;
      // Stand-in for dailyPushSettings: lends the real band as the game does.
      const pushOffer={async morningOffer(host){host.append(offer);offer.hidden=false;
        document.getElementById('dailyPushOfferAsk').hidden=false;document.getElementById('dailyPushOfferBlocked').hidden=true;return true},
        releaseOffer(){offer.hidden=true;home.append(offer)}};
      const store=new Map(),reads=[],client={};let played=0;
      const board={day:'2026-12-05',final:true,my_run:{status:'completed',score:95,catchup:false},
        general:{participants:42,top:[{nickname:'Nébula',score:61,rank:1},{nickname:'Orion',score:70,rank:2},{nickname:'Vega',score:80,rank:3}],me:{rank:5,score:95}}};
      const morning=setupDailyMorning({document,storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
        context:()=>({owner:'morning-owner',client,day:'2026-12-06',enabled:true,localToday:'open',safe:true}),
        readBoard:async day=>{reads.push(day);return day==='2026-12-06'?{day,my_run:null,general:{top:[]}}:board},
        pushOffer,t:createTranslator({locale:'fr'}).t,locale:()=>'fr',formatDuration:s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0'),
        onPlay:()=>played++});
      await morning.wake();
      if(!document.getElementById('dailyMorningRecap'))return {err:'no recap after reads '+JSON.stringify(reads)};
      const r=document.getElementById('dailyMorningRecap'),card=r.querySelector('.daily-morning-card');
      const box=card.getBoundingClientRect(),play=r.querySelector('.daily-closure-play').getBoundingClientRect();
      window.__morning={morning,offer,home,get played(){return played},reads};
      return {text:card.textContent.replace(/\\s+/g,' '),podium:r.querySelectorAll('.lumen-step').length,band:r.contains(offer)&&!offer.hidden,
        fits:card.scrollHeight<=card.clientHeight+1&&box.top>=0&&box.bottom<=innerHeight&&play.bottom<=innerHeight,
        focus:r.contains(document.activeElement),reads};
    })()`,
      true,
    );
    assert.equal(shown.err, undefined, shown.err);
    if (process.env.LUMEN_MORNING_SHOT) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(process.env.LUMEN_MORNING_SHOT + '-' + width + '.png', Buffer.from(data, 'base64'));
    }
    // The cross sits in the middle of its button (shared with the week closure).
    const cross = await evaluate(`(()=>{const b=document.querySelector('#dailyMorningRecap .daily-closure-close'),box=b.getBoundingClientRect(),range=document.createRange();
      range.selectNodeContents(b);const mark=range.getBoundingClientRect();
      return {width:box.width,height:box.height,dx:mark.x+mark.width/2-box.x-box.width/2,dy:mark.y+mark.height/2-box.y-box.height/2}})()`);
    assert.ok(Math.abs(cross.dx) <= 1 && Math.abs(cross.dy) <= 1, 'centred cross ' + JSON.stringify(cross));
    assert.ok(cross.width >= 44 && cross.height >= 44, 'touch target kept');
    assert.match(shown.text, /Le défi d’hier/);
    assert.match(shown.text, /Tu as fini en 1:35 : 5e sur 42/);
    assert.equal(shown.podium, 3, 'podium of yesterday');
    assert.equal(shown.band, true, 'reminder band inside the recap');
    assert.equal(shown.fits, true, 'one screen without scrolling at ' + width + '×' + height);
    assert.equal(shown.focus, true);
    assert.deepEqual(shown.reads, ['2026-12-06', '2026-12-05'], 'today, then yesterday');
    // The invitation shown when yesterday was not played is longer: still one screen.
    for (const locale of ['fr', 'en', 'es']) {
      const missed = await evaluate(
        `(async()=>{const {createTranslator}=await import('/src/ui/i18n.js');const t=createTranslator({locale:'${locale}'}).t;
        const line=document.querySelector('#dailyMorningRecap .daily-morning-mine'),card=line.closest('.daily-morning-card'),kept=line.textContent;
        line.textContent=t('daily.morningMissed');const box=card.getBoundingClientRect();
        const fits=card.scrollHeight<=card.clientHeight+1&&card.scrollWidth<=card.clientWidth+1&&box.top>=0&&box.bottom<=innerHeight;
        line.textContent=kept;return fits})()`,
        true,
      );
      assert.equal(missed, true, 'missed line fits in ' + locale + ' at ' + width + '×' + height);
    }
    const after = await evaluate(
      `(async()=>{
      document.getElementById('dailyPushOfferLater').click();
      const bandHidden=window.__morning.offer.hidden,stillOpen=!!document.getElementById('dailyMorningRecap');
      document.querySelector('#dailyMorningRecap [data-action="play"]').click();
      const gone=!document.getElementById('dailyMorningRecap'),back=window.__morning.home.contains(window.__morning.offer);
      await window.__morning.morning.wake();
      return {bandHidden,stillOpen,gone,back,played:window.__morning.played,again:!!document.getElementById('dailyMorningRecap'),reads:window.__morning.reads.length};
    })()`,
      true,
    );
    assert.deepEqual(after, { bandHidden: true, stillOpen: true, gone: true, back: true, played: 1, again: false, reads: 2 });
    results.push({ viewport: width + 'x' + height, shown: true, fits: true, later: true, play: true, onceADay: true });
  }
  // #1323 · The game's own wiring. The daily backend answers for the real Paris day.
  const dailyServer = ({ yesterday = 'played', today = 'open', closure = false, push = null } = {}) => `(()=>{
   const paris=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris'}).format(d);
   const day=paris(new Date()),before=paris(new Date(Date.now()-86400000));
   const make=window.supabase.createClient;
   window.__dailyReads=[];
   window.supabase.createClient=function(){const client=make.apply(this,arguments),rpc=client.rpc;
    client.rpc=async(name,args)=>{
     if(!/^lumen_daily_/.test(name))return rpc(name,args);
     window.__dailyReads.push(name==='lumen_daily_board'?(args.p_day===day?'today':args.p_day===before?'yesterday':'other'):name);
     if(name==='lumen_daily_today')return {data:{enabled:true,day,quest_id:${JSON.stringify(dailyQuest.id)},grid_revision:${dailyQuest.gridRevision},server_now:new Date().toISOString(),closes_at:new Date(Date.now()+3600e3).toISOString()},error:null};
     if(name==='lumen_daily_board'){
      const top=[['Nébula',44],['Orion',48],['Sélène',52]].map(([nickname,score],i)=>({rank:i+1,nickname,score,mine:false}));
      if(args.p_day===day)return {data:{day,final:false,closes_at:new Date(Date.now()+3600e3).toISOString(),my_run:${today === 'started'}?{day,status:'started'}:null,general:{participants:9,top,me:null},friends:{participants:0,top:[],me:null}},error:null};
      const run=${JSON.stringify(yesterday)}==='played'?{day:args.p_day,status:'completed',score:61}:${JSON.stringify(yesterday)}==='unfinished'?{day:args.p_day,status:'abandoned'}:null;
      return {data:{day:args.p_day,final:true,closes_at:args.p_day+'T23:00:00Z',my_run:run,general:{participants:31,top,me:run?.score?{rank:8,score:61}:null},friends:{participants:0,top:[],me:null}},error:null};
     }
     // #1393: read until the page acknowledges it, once displayed.
     if(name==='lumen_daily_recap_seen'){sessionStorage.setItem('__closureServed','1');return {data:true,error:null}}
     if(name==='lumen_daily_recap_peek'){
      if(!${closure}||sessionStorage.getItem('__closureServed'))return {data:null,error:null};
      return {data:{kind:'week_closure',day:before,board:{final:true,monday:before,participants:31,top:[{rank:1,nickname:'Nébula',score:465},{rank:2,nickname:'Orion',score:478},{rank:3,nickname:'Sélène',score:486}],me:{rank:8,score:520}}},error:null};
     }
     if(name==='lumen_daily_push_v1')return {data:${JSON.stringify(push ?? { version: 1, available: false, dailyEnabled: false, deviceRegistered: false })},error:null};
     return {data:null,error:null};
    };return client};
  })();`;
  let wired = null;
  async function openWired(state, options, width = 412, height = 915) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, mobile: true, deviceScaleFactor: 1 });
    if (wired) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: wired });
    await evaluate('(()=>{try{sessionStorage.clear();localStorage.clear()}catch{}})()');
    wired = (await send('Page.addScriptToEvaluateOnNewDocument', { source: masteryFixture(state) + ';' + dailyServer(options) })).identifier;
    await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: BASE });
  }
  const until = async (expression, ms = 8000) => {
    for (let waited = 0; waited < ms; waited += 100) {
      if (await evaluate(expression).catch(() => false)) return true;
      await sleep(100);
    }
    return false;
  };
  const recapShown = "!!document.getElementById('dailyMorningRecap')";
  const reads = () => evaluate('window.__dailyReads.filter(r=>r==="today"||r==="yesterday")');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase.co*'] });

  // The defect: a bonus quest waits under Mon ciel. Its prompt keeps no [hidden]
  // and is masked by the V2 style; it must not count as an open window.
  await openWired('done', { yesterday: 'played' });
  assert.equal(await until(recapShown), true, 'the recap opens by itself while a bonus quest waits under Mon ciel');
  const waiting = await evaluate(`(()=>{const q=document.getElementById('questStart'),r=document.getElementById('dailyMorningRecap'),card=r.querySelector('.daily-morning-card').getBoundingClientRect();
    return {prompt:!q.hidden,displayed:q.getClientRects().length>0,sky:!document.getElementById('mapModal').hidden,text:r.textContent,podium:r.querySelectorAll('.lumen-step').length,
      fits:card.top>=0&&card.bottom<=innerHeight,focus:r.contains(document.activeElement)}})()`);
  assert.deepEqual({ prompt: waiting.prompt, displayed: waiting.displayed, sky: waiting.sky }, { prompt: true, displayed: false, sky: true }, 'the masked prompt is the case under test');
  assert.match(waiting.text, /Le défi d’hier/);
  assert.match(waiting.text, /Tu as fini en 1:01 : 8e sur 31/);
  assert.equal(waiting.podium, 3);
  assert.equal(waiting.fits, true);
  assert.equal(waiting.focus, true);
  assert.deepEqual(await reads(), ['today', 'yesterday'], 'two bounded reads');
  if (process.env.LUMEN_MORNING_SHOT) {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(process.env.LUMEN_MORNING_SHOT + '-wired-412.png', Buffer.from(data, 'base64'));
  }
  // Once a day: closed, then a reload on the same day shows and reads nothing more.
  await evaluate(`document.querySelector('#dailyMorningRecap [data-action="close"]').click()`);
  await navigateAndWait({ send, evaluate }, 'Page.reload');
  assert.equal(await until(recapShown, 3500), false, 'not shown again on the same Paris day');
  assert.deepEqual(await reads(), [], 'no board read once seen');
  // A window really open still holds the recap back; it opens at the next return.
  await evaluate(`(()=>{for(const k of Object.keys(localStorage))if(k.startsWith('lumenDailyMorningV1'))localStorage.removeItem(k);
    document.getElementById('rulesModal').hidden=false;document.dispatchEvent(new Event('visibilitychange'))})()`);
  assert.equal(await until(recapShown, 1500), false, 'never over an open window');
  assert.deepEqual(await reads(), [], 'and nothing is read meanwhile');
  await evaluate("document.getElementById('rulesModal').hidden=true;document.dispatchEvent(new Event('visibilitychange'))");
  assert.equal(await until(recapShown), true, 'shown once the window is closed and the game is back in front');
  assert.deepEqual(await reads(), ['today', 'yesterday'], 'read once, when Mon ciel is free');
  results.push({ wiring: 'real', waitingBonusQuest: true, onceADay: true, heldByOpenWindow: true });

  // Yesterday not played, not finished; today already started (any device).
  for (const [yesterday, copy] of [
    ['missed', /Dommage, tu n’étais pas au classement hier\. Tente ta chance aujourd’hui !/],
    ['unfinished', /Tu ne l’as pas terminé\./],
  ]) {
    await openWired('done', { yesterday });
    assert.equal(await until(recapShown), true, yesterday);
    assert.match(await evaluate("document.getElementById('dailyMorningRecap').textContent"), copy);
    if (process.env.LUMEN_MORNING_SHOT) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(process.env.LUMEN_MORNING_SHOT + '-' + yesterday + '.png', Buffer.from(data, 'base64'));
    }
  }
  await openWired('done', { today: 'started' });
  assert.equal(await until("window.__dailyReads.includes('today')"), true);
  assert.equal(await until(recapShown, 2500), false, 'nothing once today is started');
  assert.deepEqual(await reads(), ['today'], 'yesterday is not even read');
  results.push({ wiring: 'real', missed: true, unfinished: true, todayStarted: true });

  // Monday: the recap first; the week closure only once it is closed, never stacked.
  await openWired('done', { closure: true });
  assert.equal(await until(recapShown), true);
  await sleep(600);
  assert.equal(await evaluate("!!document.getElementById('dailyWeekClosure')"), false, 'the closure waits behind the recap');
  await evaluate(`document.querySelector('#dailyMorningRecap [data-action="close"]').click()`);
  assert.equal(await until("!!document.getElementById('dailyWeekClosure')"), true, 'the closure follows the recap');
  assert.equal(await evaluate(recapShown), false);
  assert.match(await evaluate("document.getElementById('dailyWeekClosure').textContent"), /La semaine est terminée !/);
  results.push({ wiring: 'real', mondayOrder: true });

  // #1520 · The two reminder moments, with the game's own wiring, in the Android app (the tab
  // remembers it) on a phone where Android no longer allows Lumen (« ask », then refused).
  const reminder = (consented) => ({
    version: 1,
    available: true,
    preview: false,
    dailyEnabled: consented,
    deviceRegistered: false,
    revision: consented ? 1 : 0,
    reminderHour: 18,
    vapidPublicKey: 'B' + 'A'.repeat(86),
  });
  const android = (consented, key) => `(()=>{
    window.__asks=0;
    const inApp=()=>{sessionStorage.setItem('lumenAndroidAppV1','1');${key ? `localStorage.setItem(${JSON.stringify(key)},new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris'}).format(new Date()));` : ''}};
    window.__afterStorageReset=inApp;try{inApp()}catch{}
    Object.defineProperty(Notification,'permission',{configurable:true,get:()=>'default'});
    Notification.requestPermission=async()=>{window.__asks++;return 'default'};
    let real;Object.defineProperty(window,'supabase',{configurable:true,get:()=>real,set(value){
      inApp();
      const make=value.createClient;value.createClient=function(){const client=make.apply(this,arguments),rpc=client.rpc;
        client.rpc=async(name,args)=>{if(name!=='lumen_daily_push_v1')return rpc(name,args);
          return {data:${JSON.stringify(reminder(consented))},error:null}};
        return client};real=value}});
  })();`;
  const inviteShown = "!!document.getElementById('reminderInvite')";
  const tap = async (id) => {
    const at = await evaluate(
      `(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`,
    );
    for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await sleep(250);
  };
  const invite = () =>
    evaluate(`(()=>{const r=document.getElementById('reminderInvite'),card=r.querySelector('.daily-morning-card'),box=card.getBoundingClientRect(),
      seen=id=>document.getElementById(id).checkVisibility();
      return {title:document.getElementById('reminderInviteTitle').textContent,ask:seen('dailyPushOfferAsk')&&document.getElementById('dailyPushOfferEnable').textContent,
        question:seen('dailyPushOfferTitle'),blocked:seen('dailyPushOfferBlocked'),later:seen('dailyPushOfferLater'),
        fits:box.top>=0&&box.bottom<=innerHeight&&card.scrollHeight<=card.clientHeight+1&&card.scrollWidth<=card.clientWidth+1,asks:window.__asks}})()`);
  const inviteShot = async (name) => {
    if (!process.env.LUMEN_MORNING_SHOT) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(process.env.LUMEN_MORNING_SHOT + '-' + name + '.png', Buffer.from(data, 'base64'));
  };
  const androidUA =
    'Mozilla/5.0 (Linux; Android 15; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
  const { userAgent: ownUA } = await send('Browser.getVersion').catch(() => ({}));
  await send('Emulation.setUserAgentOverride', { userAgent: androidUA });
  // The library itself too: the journey's page stands for the whole backend.
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  if (wired) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: wired });
  wired = null;
  for (const [width, height] of [
    [360, 640],
    [390, 844],
  ]) {
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: android(false) });
    await officialDailyJourney({ send, evaluate }, BASE, { day: '2026-12-26', width, height });
    assert.equal(await until(inviteShown), true, 'proposed over the result of the daily at ' + width);
    let seen = await invite();
    assert.deepEqual(
      seen,
      {
        title: 'Veux-tu être prévenu du prochain défi ?',
        ask: 'Activer',
        question: false,
        blocked: false,
        later: true,
        fits: true,
        asks: 0,
      },
      'nothing asked before the tap',
    );
    await inviteShot('invite-daily-' + width);
    await tap('dailyPushOfferEnable');
    seen = await invite();
    assert.deepEqual([seen.asks, seen.ask, seen.blocked, seen.later, seen.fits], [1, false, true, true, true]);
    await tap('dailyPushOfferLater');
    assert.equal(await evaluate(inviteShown), false, '« Plus tard » closes it');
    assert.equal(
      await evaluate("document.getElementById('v2Competition').hidden"),
      false,
      'and gives the result back',
    );
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  results.push({ reminderAfterDaily: true });

  for (const [consented, shown] of [
    [true, true],
    [false, false],
  ]) {
    // The recap of the day was already seen: this moment has no other place.
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: android(consented, 'lumenDailyMorningV1:synthetic-frontier'),
    });
    await openWired('done', { push: reminder(consented) }, 390, 844);
    assert.equal(await until("window.__dailyReads.includes('lumen_daily_push_v1')"), true, 'read once Mon ciel is free');
    assert.equal(await until(inviteShown, shown ? 8000 : 2500), shown, 'reminder on: ' + consented);
    if (shown) {
      const seen = await invite();
      assert.deepEqual(
        [seen.title, seen.ask, seen.fits, seen.asks],
        ['Remets ton rappel sur ce téléphone', 'Autoriser les notifications', true, 0],
      );
      await inviteShot('invite-phone');
      await tap('dailyPushOfferLater');
      await evaluate("document.dispatchEvent(new Event('visibilitychange'))");
      assert.equal(await until(inviteShown, 1500), false, 'once');
    }
    assert.equal(
      await evaluate("window.__dailyReads.filter(name=>name==='lumen_daily_push_v1').length"),
      1,
      'one read a day',
    );
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  if (ownUA) await send('Emulation.setUserAgentOverride', { userAgent: ownUA });
  results.push({ reminderPhoneLost: true });

  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
