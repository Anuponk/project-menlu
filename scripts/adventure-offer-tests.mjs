import {gameScreenSource} from './game-screen-source.mjs';
import {createTranslator,locales} from '../src/ui/i18n.js';
// #731: locked Adventure offer model and copy, against the real catalogue.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CONTENT_PACKS} from '../src/campaign/content.js';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {PERFORMANCE_BADGES} from '../src/campaign/performance.js';
import {ADVENTURE_PRICE_CENTS,SKY_PRICE_CENTS,formatEuros} from '../src/campaign/store-catalogue.js';
import {playUnavailableKey,mountPremiumOffer,adventureOfferModel,mainSkyOffer,masteryLine,purchaseProgressMessage,SUPPORT_LINE,SUPPORT_TEXT} from '../src/ui/adventure-offer.js';
import {SKY_PRODUCT_ID,SKY_UPGRADE_PRODUCT_IDS} from '../src/campaign/store-catalogue.js';
import {toPlayProductId} from '../src/persistence/play-billing.js';
import {purchaseThanksModel} from '../src/ui/purchase-thanks.js';
import {storeSeed} from './adventure-store-seed.mjs';

const quests=canonicalQuestList(),packs=[...CONTENT_PACKS].sort((a,b)=>a.order-b.order).map((p,i)=>({...p,accessible:i===0}));
const [first,second,third]=packs,firstQuests=quests.filter(q=>q.packId===first.id);
const all=Object.fromEntries(PERFORMANCE_BADGES.map(k=>[k,true]));
function progressFor(list,{badges=all}={}){const p={solved:{},performances:{},canonicalQuestState:{}};
 for(const q of list){if(q.legacyIndex!==null){p.solved[q.legacyIndex]=1;p.performances[q.legacyIndex]={version:3,badges}}else p.canonicalQuestState[q.id]={solved:true,badges}}return p}
const offer=(pack,progress,extra={})=>adventureOfferModel({pack,packs,quests,progress,...extra});

assert.equal(formatEuros(100),'1 €');assert.equal(formatEuros(500),'5 €');assert.equal(formatEuros(250),'2,50 €');
for(const pack of CONTENT_PACKS){
 const key='adventure.'+pack.id;
 assert.equal(locales.fr.messages[key],pack.displayName,'French title matches the catalogue: '+pack.id);
 assert.equal(typeof locales.en.messages[key],'string','English title exists for '+pack.id);
}
const englishOffer=offer(second,{}, {t:createTranslator({locale:'en'}).t});
assert.equal(englishOffer.title,'Distant Horizons');
assert.equal(englishOffer.mastery.previousName,'First Light');
assert.equal(englishOffer.unitProduct,second.id);
const empty=offer(second,{});
assert.equal(empty.unitPrice,formatEuros(ADVENTURE_PRICE_CENTS));assert.equal(empty.skyPrice,formatEuros(SKY_PRICE_CENTS));
const play=offer(second,{}, {pricesRequired:true,prices:{[second.id]:'¥180','real-sky-all':'¥910'}});
assert.equal(play.unitPrice,'¥180'); assert.equal(play.skyPrice,'¥910');
assert.equal(purchaseProgressMessage(null),'','An unverified purchase count remains hidden');
assert.match(purchaseProgressMessage({remaining:5,unlocked:false}),/Achète 5 aventures/);
for(const remaining of [4,3,2])assert.match(purchaseProgressMessage({remaining,unlocked:false}),new RegExp('Encore '+remaining+' aventures'));
assert.match(purchaseProgressMessage({remaining:1,unlocked:false}),/Plus qu’une aventure/);
assert.match(purchaseProgressMessage({remaining:0,unlocked:true}),/Tout le ciel principal est débloqué/);
assert.match(purchaseProgressMessage({remaining:4,unlocked:true}),/Tout le ciel principal est débloqué/,'The bundle unlocks directly');
assert.equal(purchaseProgressMessage({remaining:0,unlocked:false}),'','Reject an inconsistent response');
assert.equal(empty.purchasesAvailable,false,'Purchases are disabled by default');
assert.equal(empty.mastery.missingQuests,firstQuests.length,'Missing quests are derived from the catalogue');
assert.equal(empty.mastery.missingBadges,firstQuests.length*PERFORMANCE_BADGES.length);
assert.equal(masteryLine(empty),
 'Il te reste '+firstQuests.length+' quêtes et '+firstQuests.length*PERFORMANCE_BADGES.length+' badges à acquérir pour la débloquer gratuitement.');
const loading=offer(second,progressFor(firstQuests),{signedIn:true,masteryStatus:'loading'});
assert.equal(loading.mastery.missingQuests,null,'An unverified session must not show the previous account’s counts');
assert.equal(loading.mastery.mastered,false,'A provisional profile must not give a claim action');
assert.match(masteryLine(loading),/Chargement de ta progression/);

const almost=offer(second,progressFor(firstQuests.slice(0,-1)));
assert.equal(almost.mastery.missingQuests,1);assert.match(masteryLine(almost),/Il te reste 1 quête et 4 badges/,'Singular forms');
const noBadges=offer(second,progressFor(firstQuests,{badges:{}}));
assert.equal(noBadges.mastery.missingQuests,0);assert.match(masteryLine(noBadges),/^Il te reste \d+ badges à acquérir/,'Only badges left');

const mastered=offer(second,progressFor(firstQuests),{signedIn:true});
assert.equal(mastered.mastery.mastered,true);assert.match(masteryLine(mastered),/100 %.*vérifier ton déblocage gratuit/);
assert.match(masteryLine(offer(second,progressFor(firstQuests))),/Connecte-toi pour débloquer/,'Guests are told to sign in');
assert.equal(offer(third,{}).mastery.previousName,second.displayName,'The previous Adventure follows catalogue order');
const firstOnly=firstQuests[0];
const questsOnly=progressFor(firstQuests);
delete questsOnly.solved[firstOnly.legacyIndex];
assert.equal(masteryLine(offer(second,questsOnly)),'Il te reste 1 quête à terminer pour la débloquer gratuitement.');
const unavailable=offer(second,questsOnly,{signedIn:true,masteryStatus:'unavailable'});
assert.equal(unavailable.mastery.missingBadges,null);
assert.match(masteryLine(unavailable),/indisponible/);
assert.match(masteryLine(offer(second,progressFor(firstQuests),{signedIn:true,masteryConfirmed:true})),/Déblocage gratuit confirmé/);
const oldQuest={id:'historical-run-only',legacyIndex:null,packId:first.id};
const historical={canonicalQuestState:{[oldQuest.id]:{runPerformance:{},badges:{...all}}}};
const historicalOffer=adventureOfferModel({pack:second,packs,quests:[oldQuest],progress:historical});
assert.equal(historicalOffer.mastery.mastered,true,'Historical wins and all server-counted badges complete the predecessor');
historical.canonicalQuestState[oldQuest.id].badges.speed=1;
assert.equal(adventureOfferModel({pack:second,packs,quests:[oldQuest],progress:historical}).mastery.missingBadges,1,'Badge values use the server’s strict boolean rule');
assert.equal(adventureOfferModel({pack:first,packs,quests,progress:{}}).mastery,null,'The first Adventure has no previous one');

assert.match(SUPPORT_LINE,/Sans pub/);
assert.match(SUPPORT_TEXT,/petit studio indépendant/);assert.match(SUPPORT_TEXT,/financer/);
assert.doesNotMatch(SUPPORT_TEXT,/pas (pour|à) gagner|aucun bénéfice|sans but lucratif/i,'Intention wording only, never a no-profit promise (#732)');

// The server seed and the display read the same prices.
assert(storeSeed().includes(`'adventure','${second.id}',${ADVENTURE_PRICE_CENTS},'EUR'`));
assert(storeSeed().includes(`'sky',null,${SKY_PRICE_CENTS},'EUR'`));
const nav=fs.readFileSync(new URL('../src/ui/sky-navigation.js',import.meta.url),'utf8');
assert.doesNotMatch(nav,/sera annoncé plus tard/,'The placeholder lock text is gone');
// #823: Play-only manual recovery alongside the original hydration path.
const offerSource=fs.readFileSync(new URL('../src/ui/adventure-offer.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
// #863: restoring stays available, as a secondary footer action.
const french=createTranslator().t,english=createTranslator({locale:'en'}).t;
assert.equal(french('store.restore'),'Restaurer mes achats');
assert.equal(english('store.restore'),'Restore my purchases');
assert.match(offerSource,/restoreButton=el\('button',\{type:'button',className:'adventure-offer-restore'\},t\('store\.restore'\)\)/);
const screen=gameScreenSource().replace(/\r\n/g,'\n');
assert.match(screen,/onRestorePlay:offer\.pricesRequired&&offer\.signedIn/);
assert.match(screen,/function afterVerifiedHydration\(\)\{refreshAdventureOffer\?\.\('mastery'\);void maybeClaimMasteryUnlocks\(\);void maybeRestorePlayPurchases\(\);void preparePlayPurchaseAccount\(\);void refreshPaymentChannel\(\)\.finally\(\(\)=>handleStripeReturn\(\)\)\.finally\(\(\)=>void maybeRestoreStripePurchases\(\)\)\.finally\(\(\)=>resumePremiumAfterAccount\(\)\)\}/,'Automatic restore and checkout preparation after verified hydration, then the purchase started before the account (#1240)');
assert.match(screen,/async function maybeRestoreStripePurchases\(\)\{\n if\(!lumenUser\|\|qaActive\|\|!cloudProfileReady\|\|!stripeAvailable\(\)\)return;/);
assert.match(screen,/results\.some\(r=>r\.status==='paid'\)\)\{await loadEntitlements\(\)/,'Rights reloaded only after a server-confirmed purchase');
console.log('adventure-offer-tests: prices, mastery path, wording and seed parity OK');

// #786: incremental delivered content, not advertised pack sizes or future slots.
const syntheticPacks=[
 {id:'free',order:0,skyId:'real-sky',access:'included',accessible:true},
 {id:'paid',order:1,skyId:'real-sky',access:'locked',accessible:false},
 {id:'owned',order:2,skyId:'real-sky',access:'locked',accessible:true},
 {id:'future',order:3,skyId:'real-sky',access:'locked',accessible:false},
 {id:'other-sky',order:4,skyId:'future-sky',access:'locked',accessible:false}
];
const grid=(id,packId)=>({id,packId,constellationId:id==='new-b'?'second-constellation':'shared-constellation',ordinal:1,legacyIndex:null,reg:[[0]],sol:[0]});
const delivered=[grid('free-q','free'),grid('new-a','paid'),grid('new-b','paid'),grid('old','owned'),{id:'future-q',packId:'future'},grid('elsewhere','other-sky')];
const options={pack:syntheticPacks[1],packs:syntheticPacks,quests:delivered,progress:{}};
const saved=structuredClone(options);
assert.equal(adventureOfferModel(options).unitCount,2);
assert.equal(adventureOfferModel(options).skyCount,2,'Owned/free/future/other-sky content excluded');
assert.equal(adventureOfferModel(options).skyConstellationCount,2,'Only distinct newly accessible constellations count');
assert.equal(adventureOfferModel(options).skyAdventureCount,1,'Only newly accessible Adventures with delivered grids count');
assert.equal(adventureOfferModel({...options,quests:[...delivered,delivered[1]]}).skyCount,2,'Stable IDs count once');
const acquired=syntheticPacks.map(p=>({...p,accessible:true}));
assert.equal(adventureOfferModel({...options,pack:acquired[1],packs:acquired}).unitCount,0);
assert.equal(adventureOfferModel({...options,packs:acquired}).skyCount,0);
assert.equal(adventureOfferModel({...options,quests:[...delivered,grid('new-c','paid')]}).unitCount,3,'Catalogue growth');
assert.equal(adventureOfferModel({...options,packs:syntheticPacks.map(p=>({...p,accessStatus:'loading'}))}).skyCount,null,'Unknown rights show no invented count');
assert.equal(adventureOfferModel({...options,prices:{paid:'1,49 €','real-sky-all':'6,49 €'}}).unitPrice,'1,49 €','Provider-localised price wins');
assert.equal(adventureOfferModel({...options,boughtSingle:true}).showSky,false,'Existing single-purchase policy retained');
assert.deepEqual(options,saved,'Offer projection never modifies access/progress/catalogue');
console.log('adventure-offer-tests #786: incremental delivered counts and changing rights OK');
const unknownPlay=adventureOfferModel({...options,pricesRequired:true,purchasesAvailable:true});
assert.equal(unknownPlay.unitPrice,'Prix indisponible');assert.equal(unknownPlay.unitPriceKnown,false,'Play prices must be confirmed, not replaced by EUR assumptions');

// #865: the five commercial states. The server picks one offer; the client never lists tiers.
{
 const state=(purchased,extra={})=>({purchased,remaining:Math.max(0,5-purchased),unlocked:purchased>=5,sky_offer:null,sky_offer_price_cents:null,sky_offer_currency:null,...extra});
 const zero=offer(second,{},{skyProgress:state(0,{sky_offer:SKY_PRODUCT_ID,sky_offer_price_cents:500,sky_offer_currency:'EUR'})});
 assert.equal(zero.showSky,true);assert.equal(zero.skyProduct,SKY_PRODUCT_ID);assert.equal(zero.skyUpgrade,false);assert.equal(zero.skyPrice,'5 €');
 for(const n of [1,2,3,4]){
  const id='real-sky-upgrade-'+n;
  const m=offer(second,{},{boughtSingle:true,skyProgress:state(n,{sky_offer:id,sky_offer_price_cents:100*(5-n),sky_offer_currency:'EUR'})});
  assert.equal(m.showSky,true,'Tout débloquer stays available after '+n+' unit purchase(s)');
  assert.equal(m.skyProduct,id);assert.equal(m.skyUpgrade,true);assert.equal(m.skyPurchased,n);
  assert.equal(m.skyPrice,formatEuros(100*(5-n)),'web price = server catalogue price of this tier');
  assert.equal(toPlayProductId(id),'real_sky_upgrade_'+n);
  // #1030: the Premium SKU reaches Google Play with its underscore identifier.
  assert.equal(toPlayProductId('lumen-premium'),'lumen_premium');
  // In the Play app only Google's price for that exact SKU is shown.
  const play=offer(second,{},{skyProgress:state(n,{sky_offer:id,sky_offer_price_cents:100,sky_offer_currency:'EUR'}),pricesRequired:true,prices:{[id]:'2,49 €',[SKY_PRODUCT_ID]:'5,99 €'}});
  assert.equal(play.skyPrice,'2,49 €');assert.equal(play.skyPriceKnown,true);
  const missing=offer(second,{},{skyProgress:state(n,{sky_offer:id}),pricesRequired:true,prices:{[SKY_PRODUCT_ID]:'5,99 €'}});
  assert.equal(missing.skyPriceKnown,false,'Never fall back to the full-sky price for an upgrade');
  assert.equal(purchaseThanksModel({productId:id,packs:CONTENT_PACKS}).sky,true,'An upgrade thanks for the whole sky');
 }
 // Upgrade product inactive (before owner activation): no whole-sky option after a unit purchase.
 assert.equal(offer(second,{},{skyProgress:state(2)}).showSky,false);
 // N>=5 or main sky owned: no paid option, even if a stale offer id came back.
 assert.equal(offer(second,{},{skyProgress:state(5,{sky_offer:SKY_PRODUCT_ID})}).showSky,false);
 assert.equal(offer(second,{},{skyProgress:{...state(2),unlocked:true}}).showSky,false);
 // Unknown progress keeps the previous behaviour (signed out, loading).
 assert.equal(offer(second,{}).skyProduct,SKY_PRODUCT_ID);assert.equal(offer(second,{},{boughtSingle:true}).showSky,false);
 assert.equal(mainSkyOffer({purchased:1,unlocked:false,sky_offer:'real-sky-upgrade-9'}).product,null,'Only known products');
 assert.equal(mainSkyOffer({purchased:1,unlocked:false,sky_offer:'real-sky-upgrade-1',sky_offer_price_cents:100,sky_offer_currency:'USD'}).priceCents,null,'Web catalogue is EUR only');
 assert.deepEqual(SKY_UPGRADE_PRODUCT_IDS,['real-sky-upgrade-1','real-sky-upgrade-2','real-sky-upgrade-3','real-sky-upgrade-4']);
 // Migration seeds them inactive, with tiers 1..4, and never overwrites owner prices.
 const sql=fs.readFileSync('supabase/migrations/20261120120000_sky_upgrade_offers_865.sql','utf8');
 for(const n of [1,2,3,4])assert(new RegExp("'real-sky-upgrade-"+n+"','sky_upgrade',null,[0-9]+,'EUR',false,"+n+"[)]").test(sql),'tier '+n+' seeded inactive');
 assert(sql.includes('on conflict (product_id) do nothing;'),'owner prices are never overwritten');
 // Edge and Android wrapper accept exactly the same SKUs.
 const edge=fs.readFileSync('supabase/functions/lumen-play-purchase/index.ts','utf8');
 assert(edge.includes('const playSkuPattern = /^(real_adventure_0[2-9]|real_sky_all|real_sky_upgrade_[1-4]|lumen_premium)$/;'));
 assert.match(edge,/lumen_sky_upgrade_eligible/);
 assert(fs.readFileSync('android/billing/src/main/java/PaymentActivity.java','utf8').includes('"real_adventure_0[2-9]|real_sky_all|real_sky_upgrade_[1-4]|lumen_premium"'));
 console.log('adventure-offer-tests #865: five commercial states, single personalised offer, SKU parity OK');
}

assert.equal(masteryLine({mastery:{status:'ready',missingQuests:1,missingBadges:2}},english),'Complete 1 quest and earn 2 badges to unlock this adventure for free.');

// #962: Chrome lost the app's billing service: tell the player to close and reopen.
assert.equal(playUnavailableKey([{reason:'details_request_failed'},{reason:'client_app_unavailable'}]),'store.playClientUnavailable');
assert.equal(playUnavailableKey([{reason:'details_request_failed'}]),'store.playUnavailable');
assert.equal(playUnavailableKey(undefined),'store.playUnavailable');
for(const locale of ['fr','en','es'])assert.match(createTranslator({locale}).t('store.playClientUnavailable'),/Lumen.*Chrome|Chrome.*Lumen/);
console.log('Adventure offer: clientAppUnavailable guidance localized');

// #1240: share of the game open to the player (whole percents adding up to 100, never
// 100 % while something is locked), real badge progress towards the free path, and the
// whole-game Premium copy (no « ciel réel » restriction).
{
 const {gameAccessShare,GAME_PLANNED_QUESTS,PREMIUM_BENEFITS}=await import('../src/ui/adventure-offer.js');
 assert.equal(GAME_PLANNED_QUESTS,10000,'owner basis: ten chapters of 1,000 quests');
 const share=gameAccessShare(packs,quests);
 const delivered=new Set(quests.filter(q=>q.reg?.length&&q.sol?.length).map(q=>q.id));
 const open=quests.filter(q=>delivered.has(q.id)&&q.packId===first.id).length;
 assert.equal(share.percent,Math.max(1,Math.floor(open*100/10000)),'first adventure ≈ 1 % of the planned game');
 assert.equal(share.percent+share.rest,100);
 const everyPublished=gameAccessShare(packs.map(p=>({...p,accessible:true})),quests);
 assert.equal(everyPublished.percent,Math.floor(delivered.size*100/10000),'all published chapters: their share of the planned 10,000');
 assert.ok(everyPublished.percent<100);
 assert.deepEqual(gameAccessShare(packs.map(p=>({...p,accessible:true})),quests,delivered.size),{percent:100,rest:0},'100 % only once everything is open');
 assert.ok(gameAccessShare(packs.map((p,i)=>({...p,accessible:i!==packs.length-1})),quests,delivered.size).percent<=99,'never 100 % before the last adventure');
 assert.equal(gameAccessShare(packs.map(p=>({...p,accessible:false})),quests).percent,0);
 assert.equal(gameAccessShare(packs,[]),null);
 const premium={product:'lumen_premium',priceCents:499};
 const withPremium=offer(second,progressFor(firstQuests,{badges:{}}),{premium});
 assert.deepEqual(withPremium.access,share);
 assert.equal(offer(second,{}).access,null,'no share without the Premium offer');
 assert.equal(withPremium.mastery.requiredBadges,firstQuests.length*PERFORMANCE_BADGES.length);
 assert.equal(withPremium.mastery.missingBadges,withPremium.mastery.requiredBadges);
 const partial=offer(second,progressFor(firstQuests.slice(1)),{premium});
 assert.ok(partial.mastery.missingBadges>0&&partial.mastery.missingBadges<partial.mastery.requiredBadges,'all badges but one quest: not complete');
 for(const locale of ['fr','en','es']){
  const {t}=createTranslator({locale});
  for(const key of [...PREMIUM_BENEFITS,'premiumShop.subtitle','premiumShop.access','premiumShop.freeBadges','premiumShop.badgeProgress','premium.buy','premium.offerCopy','premiumShop.accountFirst']){
   const text=t(key,{percent:12,rest:88,earned:3,required:40,price:'4,99 €'});
   assert.ok(text&&text!==key,locale+' '+key);
   assert.doesNotMatch(text,/ciel principal|main sky|cielo principal|ciel réel|real sky|cielo real/i,'whole-game copy: '+locale+' '+key);
   assert.doesNotMatch(text,/\d+[.,]\d+\s?%/,'no decimal percentage');
  }
 }
 assert.match(createTranslator({locale:'fr'}).t('premium.buy',{price:'4,99 €'}),/^Tout débloquer/);
 console.log('Premium whole-game offer, access share and badge progress (#1240) passed');
}

// #1240 (owner's test, 9 December 2026): a visitor on the web could not buy, the shop said
// « Le paiement n'est pas disponible ». Sales open: the button stays, says why an account
// comes first, and asks for it; the payment step is never shown before.
{
 const made=[];
 const node=tag=>{const n={tag,children:[],dataset:{},attrs:{},hidden:false,textContent:'',className:'',
  append(...c){this.children.push(...c)},setAttribute(k,v){this.attrs[k]=v},replaceChildren(...c){this.children=c},focus(){}};made.push(n);return n};
 globalThis.document={createElement:node,createTextNode:text=>({tag:'#text',textContent:text})};
 const {t}=createTranslator({locale:'fr'});
 const base={title:'LUMEN Premium',access:null,premium:{product:'lumen_premium',price:'4,99 €',priceKnown:true},purchasesAvailable:true,mastery:null};
 let asked=0,bought=0;
 mountPremiumOffer(node('div'),{...base,signedIn:false},{t,onSignIn:()=>asked++,onBuy:async()=>bought++});
 const cta=made.find(n=>n.dataset.offer==='premium-start');
 assert.ok(cta,'a visitor keeps the purchase button');
 assert.ok(!made.some(n=>n.className==='premium-shop-unavailable'),'never « paiement indisponible » for a visitor while sales are open');
 const why=made.find(n=>n.dataset.offerAccount==='');
 assert.equal(why?.textContent,t('premiumShop.accountFirst'),'why an account comes first');
 cta.onclick();
 assert.equal(asked,1,'the button asks for an account');
 assert.equal(bought,0,'no payment before the account');
 assert.equal(made.find(n=>n.dataset.offerConsent==='').hidden,true,'the waiver waits for the account');
 made.length=0;
 mountPremiumOffer(node('div'),{...base,signedIn:true},{t});
 assert.ok(!made.some(n=>n.dataset.offerAccount===''),'a signed-in player is not told about accounts');
 made.length=0;
 mountPremiumOffer(node('div'),{...base,signedIn:false,purchasesAvailable:false},{t});
 assert.ok(made.some(n=>n.className==='premium-shop-unavailable'),'sales closed: still said honestly');
 delete globalThis.document;
 console.log('Premium offer for a visitor: account first, then purchase (#1240) passed');
}
