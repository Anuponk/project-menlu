// #748: a new visitor arriving from the presentation page with ?install=1, in a real browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {connectBrowser,closeBrowser,navigateAndWait} from './cdp-client.mjs';

const {send,evaluate,errors}=await connectBrowser();
const base=new URL(process.env.LUMEN_TEST_URL||'http://127.0.0.1:8000/');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(expr,label,tries=120)=>{let last;for(let i=0;i<tries;i++){try{if(await evaluate(expr))return}catch(e){last=e}await sleep(100)}throw Error('Timed out: '+label+(last?' ('+last.message+')':''))};
const shown='!document.getElementById("installOptin").hidden';
async function click(selector){
 const p=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...p});
}
const results=[];
try{
 await send('Page.enable');await send('Runtime.enable');
 const discovery=new URL('/decouvrir.html',base);
 async function openDiscovery(path=discovery){
  const previous=await evaluate('performance.timeOrigin');
  await send('Page.navigate',{url:path.href});
  await until(`performance.timeOrigin !== ${previous} && document.readyState === 'complete'`,'discovery page');
 }
 const links='[...document.querySelectorAll(".hero .play-callout a, .hero .install a, .hero .cta a")].filter(a=>a.getClientRects().length).map(a=>[a.querySelector("img")?.alt ?? a.textContent,a.getAttribute("href")])';
 await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await openDiscovery();
 assert.deepEqual(await evaluate(links),[
  ['Jouer maintenant','/'],['Installer sur mon téléphone','/?install=1'],
 ]);
 assert.equal(
  await evaluate('getComputedStyle(document.querySelector(".install-qr")).display'),
  await evaluate('matchMedia("(min-width:900px) and (hover:hover) and (pointer:fine)").matches ? "flex" : "none"'),
  'The QR code follows the existing pointer and viewport rules even on a headless runner',
 );
 results.push('desktop keeps the web link and QR code');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'});
 const playUrl='https://play.google.com/store/apps/details?id=com.nopuna.lumen';
 for(const [path,install] of [
  ['/decouvrir.html','Installer depuis Google Play'],
  ['/discover.html','Install from Google Play'],
  ['/descubrir.html','Instalar desde Google Play'],
 ]){
  const landing=new URL(path,base);
  await openDiscovery(landing);
  assert.equal(await evaluate('location.href'),landing.href,'No automatic navigation');
  // #1507: Google Play is the only way to play shown on Android.
  assert.deepEqual(await evaluate(links),[[install,playUrl]]);
  const badge=await evaluate('({src:document.querySelector(".google-play-badge img")?.getAttribute("src"),width:document.querySelector(".google-play-badge img")?.naturalWidth})');
  const language=await evaluate('document.documentElement.lang');
  assert.deepEqual(badge,{src:`/src/landing/google-play-${language}.png`,width:646});
 }
 const network={latency:0,downloadThroughput:-1,uploadThroughput:-1};
 await send('Network.emulateNetworkConditions',{...network,offline:true});
 const blocked=await send('Page.navigate',{url:playUrl});
 assert.match(blocked.errorText,/ERR_INTERNET_DISCONNECTED/);
 await send('Network.emulateNetworkConditions',{...network,offline:false});
 // The game's own address still works in an Android browser (existing sessions, Play blocked).
 await navigateAndWait({send,evaluate},'Page.navigate',{url:new URL('/',base).href});
 await until('location.pathname === "/" && !!document.querySelector(".first-welcome:not([hidden])")','Android can reach guest game with Play blocked');
 results.push('Android public link without native prompt; guest fallback with Play blocked');
 const androidRequest=new URL('/?install=1',base);
 const accountDuringInstall=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  document.addEventListener('DOMContentLoaded',()=>{
   document.getElementById('accountInvite').hidden=false;
  },{once:true});
 `});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:androidRequest.href});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:accountDuringInstall.identifier});
 await evaluate(`document.querySelector('.first-welcome:not([hidden]) .intro-play')?.click()`);
 await sleep(1800);
 assert.equal(await evaluate('document.getElementById("accountInvite").hidden'),false);
 assert.equal(await evaluate(shown),false,'The explicit request waits while the account invitation is visible');
 await evaluate('document.getElementById("accountInvite").hidden=true');
 await until(shown,'Android explicit installation opens once the invitation closes');
 assert.deepEqual(await evaluate(`[
  document.getElementById('installEnable').href,document.getElementById('installLater').textContent
 ]`),[playUrl,'Jouer sur le web']);
 assert.equal(await evaluate(`!window.dispatchEvent(new Event('beforeinstallprompt',{cancelable:true}))`),true);
 assert.equal(await evaluate(`document.getElementById('installEnable').href`),playUrl,'A native PWA offer cannot replace the Play link');
 await evaluate('document.getElementById("mobileAuthAction").click()');
 await until('!document.getElementById("accountOptin").hidden','account screen takes priority');
 assert.equal(await evaluate(shown),false,'The account screen closes the install offer');
 await evaluate('document.getElementById("accountOptinClose").click()');
 results.push('Android QR/direct request uses the Play link and never stacks with account invitation or sign-in');
 const androidPwa=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  const originalMatchMedia=window.matchMedia.bind(window);
  window.matchMedia=query=>query==='(display-mode: standalone)'?{matches:true}:originalMatchMedia(query);
 `});
 await openDiscovery();
 assert.deepEqual(await evaluate(links),[['Jouer sur le web','/'],['Installer depuis Google Play',playUrl]]);
 assert.equal(await evaluate('document.querySelector(".hero .cta a").classList.contains("play")'),true,'Playing remains primary in the Android PWA');
 assert.equal(await evaluate('document.querySelector(".google-play-badge img").naturalWidth'),646,'The badge loads inside the Android PWA');
 await evaluate('localStorage.setItem("fixturePwaData","preserved")');
 await navigateAndWait({send,evaluate},'Page.navigate',{url:androidRequest.href});
 await sleep(1500);
 assert.equal(await evaluate(shown),false,'The Android standalone shell gets no install offer from a QR link');
 assert.equal(await evaluate('localStorage.getItem("fixturePwaData")'),'preserved');
 await evaluate('localStorage.removeItem("fixturePwaData")');
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:androidPwa.identifier});
 const androidApp=await send('Page.addScriptToEvaluateOnNewDocument',{source:"Object.defineProperty(document,'referrer',{get:()=> 'android-app://com.nopuna.lumen/'});"});
 await openDiscovery();
 assert.equal(await evaluate('document.querySelector(".hero .install").hidden'),true,'The Play app does not promote its own installation');
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:androidApp.identifier});
 await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'});
 await openDiscovery();
 assert.equal(await evaluate('document.querySelector(".hero .install a").getAttribute("href")'),'/?install=1');
 await send('Emulation.setUserAgentOverride',{userAgent:''});
 results.push('Android PWA keeps Web primary and loads the Play badge; the Play app hides installation; iPhone keeps the manual entry');
 const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.clear();localStorage.setItem('lumenSound','off')`});
 const url=new URL(base);url.searchParams.set('install','1');
 await navigateAndWait({send,evaluate},'Page.navigate',{url:url.href});
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
 await until('document.querySelectorAll("#board .cell").length>0','game ready');
 assert.equal(await evaluate('new URL(location.href).searchParams.has("install")'),false,'The request is removed from the address bar');
 // A brand-new visitor first sees the welcome: the install sheet waits, never hidden under it.
 const welcome=await evaluate('!!document.querySelector(".first-welcome:not([hidden])")');
 assert.equal(welcome,true,'A new visitor from the page still gets the first-visit welcome');
 {
  await sleep(1800);assert.equal(await evaluate(shown),false,'No install sheet under the first-visit welcome');
  await evaluate('document.querySelector(".intro-play").click()');
  results.push('waits for the first-visit welcome');
 }
 await until(shown,'install sheet after the welcome',80);
 // Native prompt when the browser offers one, otherwise the manual steps; never a dead button.
 const sheet=await evaluate('({button:document.getElementById("installEnable").textContent,copy:document.getElementById("installOptinCopy").textContent})');
 if(sheet.button==='Installer LUMEN')assert.match(sheet.copy,/écran d’accueil/);
 else{assert.equal(sheet.button,'J’ai compris');assert.match(sheet.copy,/menu ⋮/)}
 results.push('sheet: '+sheet.button);
 // During the scripted tutorial, a real tap still closes the sheet (#722 lesson).
 const learning=await evaluate('document.getElementById("board").dataset.learningStage||""');
 await click('#installLater');
 await until('document.getElementById("installOptin").hidden','sheet closes on a real tap',30);
 results.push('real tap closes the sheet'+(learning?' during learning stage '+learning:''));
 // A reload never asks again.
 await navigateAndWait({send,evaluate},'Page.reload');
 await until('document.querySelectorAll("#board .cell").length>0','reloaded');await sleep(2000);
 assert.equal(await evaluate(shown),false,'No repeat after reload');
 results.push('no repeat after reload');
 // Without the request, a new visitor is not offered installation (quest-12 rule unchanged).
 await evaluate('localStorage.clear()');await navigateAndWait({send,evaluate},'Page.navigate',{url:base.href});
 await until('document.querySelectorAll("#board .cell").length>0','plain visit');await sleep(2000);
 assert.equal(await evaluate(shown),false,'Plain visit unchanged');
 results.push('plain visit unchanged');
 const iphone=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
  Object.defineProperty(navigator,'userAgent',{get:()=> 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'});
  Object.defineProperty(navigator,'standalone',{get:()=> localStorage.getItem('fixtureInstalled')==='1'||sessionStorage.getItem('fixtureInstalled')==='1'});
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();event.stopImmediatePropagation()},true);
  delete Object.getPrototypeOf(navigator).serviceWorker;
 `});
 await navigateAndWait({send,evaluate},'Page.navigate',{url:url.href});
 await evaluate("document.querySelector('.first-welcome:not([hidden]) .intro-play')?.click()");
 await until(shown,'iPhone opens the manual Safari steps');
 assert.match(await evaluate("document.getElementById('installOptinCopy').textContent"),/Ouvrir dans Safari.*Partager.*Sur l’écran d’accueil.*Ajouter/);
 // #832: an iPhone guest is told to save the sky in an account first, never blocked.
 assert.equal(await evaluate("document.getElementById('installOptinWarning').hidden"),false);
 assert.match(await evaluate("document.getElementById('installOptinWarning').textContent"),/crée un compte et synchronise ton ciel avant de l’ajouter à ton écran d’accueil/);
 assert.equal(await evaluate("document.getElementById('installCreateAccount').hidden||document.getElementById('installEnable').hidden"),false,'Both choices stay available');
 results.push('iPhone guest warned before installing');
 await click('#installEnable');
 assert.equal(await evaluate(shown),false,'Acknowledging the Safari directions closes the sheet');
 await evaluate("localStorage.setItem('fixtureInstalled','1')");
 await navigateAndWait({send,evaluate},'Page.navigate',{url:url.href});
 await sleep(1800);
 assert.equal(await evaluate(shown),false,'Installed iPhone shell suppresses an explicit install request');
 // #832: the installed app opens on its own empty storage (Safari's is not shared).
 const openInstalledApp=async()=>{
  await evaluate("localStorage.clear();sessionStorage.setItem('fixtureInstalled','1')");
  await navigateAndWait({send,evaluate},'Page.navigate',{url:base.href});
  await until('!document.getElementById("pwaWelcome").hidden','installed app first opening');
 };
 await openInstalledApp();
 assert.equal(await evaluate('!!document.querySelector(".first-welcome:not([hidden])")'),false,'No silent quest 1 or story behind the choice');
 assert.equal(await evaluate('document.activeElement?.id'),'pwaWelcomeRecover','“J’ai déjà joué” is the primary action');
 await click('#pwaWelcomeNew');
 assert.equal(await evaluate('document.getElementById("pwaWelcomeConfirm").hidden'),false,'A new adventure asks for confirmation');
 await click('#pwaWelcomeNew');
 await until('!!document.querySelector(".first-welcome:not([hidden])")','new adventure continues to the welcome');
 assert.equal(await evaluate('document.getElementById("pwaWelcome").hidden'),true);
 results.push('installed app: confirmed new adventure');
 await openInstalledApp();
 await click('#pwaWelcomeRecover');
 await until('!document.getElementById("accountOptin").hidden','sign-in opens');
 assert.equal(await evaluate('document.getElementById("accountOptinTitle").textContent'),'Retrouve ton aventure');
 assert.equal(await evaluate('document.getElementById("accountAuthSwitch").getAttribute("aria-pressed")'),'true','Sign-in mode, not sign-up');
 results.push('installed app: recover progress opens sign-in');
 // Existing data on this storage: no needless repeat of the choice.
 await navigateAndWait({send,evaluate},'Page.reload');
 await until('document.querySelectorAll("#board .cell").length>0','installed app reload');await sleep(1200);
 assert.equal(await evaluate('document.getElementById("pwaWelcome").hidden'),true,'Shown once per storage');
 await evaluate("sessionStorage.removeItem('fixtureInstalled')");
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:iphone.identifier});
 results.push('iPhone Safari instructions and installed state');
 assert.deepEqual(errors,[]);
 const report={results,uncaughtErrors:errors};
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(report,null,2));
 console.log(JSON.stringify(report));
}finally{await closeBrowser(send)}
