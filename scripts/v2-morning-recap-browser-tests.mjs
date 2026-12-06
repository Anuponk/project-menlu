// V2 morning recap · Real page and stylesheet on a phone. The fixture backend does not
// hydrate a cloud profile (see v2-week-chrono-browser-tests.mjs, closure), so the
// scheduler is driven in the page with the shipped module: yesterday's own result,
// podium, the real reminder band (#dailyPushOffer) and « Jouer le défi du jour » fit on
// one screen at 360 × 640 and 390 × 844. « Plus tard » hides the band for today only;
// « Jouer » closes the recap, puts the band back and is not shown again that day.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones } from './cdp-client.mjs';
import { BASE, fixture } from './v2-browser-fixture.mjs';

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
    assert.match(shown.text, /Le défi d’hier/);
    assert.match(shown.text, /Tu as fini en 1:35 : 5e sur 42/);
    assert.equal(shown.podium, 3, 'podium of yesterday');
    assert.equal(shown.band, true, 'reminder band inside the recap');
    assert.equal(shown.fits, true, 'one screen without scrolling at ' + width + '×' + height);
    assert.equal(shown.focus, true);
    assert.deepEqual(shown.reads, ['2026-12-06', '2026-12-05'], 'today, then yesterday');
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
  assert.deepEqual(errors, []);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
