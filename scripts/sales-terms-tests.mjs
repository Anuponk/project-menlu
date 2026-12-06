// #732: ready-to-sell legal surface. The purchase cannot start without the express
// immediate-access request and withdrawal waiver; the sales terms, legal notice and
// privacy page state the owner decisions; Play publication stays blocked without a mediator.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mountAdventureOffer,WAIVER_TEXT,WAIVER_REQUIRED,SALES_TERMS_URL} from '../src/ui/adventure-offer.js';
import {evaluatePlayReadiness} from './play-readiness.mjs';
const read=p=>fs.readFileSync(p,'utf8').replace(/\r\n/g,'\n');

// Minimal DOM, enough for mountAdventureOffer.
class Node{constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.hidden=false;this.textContent='';this.classList={add:c=>{this.className=((this.className||'')+' '+c).trim()}}}
 get childNodes(){return [...this.children]}
 append(...nodes){for(const n of nodes)this.children.push(typeof n==='string'?{text:n}:n)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attributes[k]=v}
 focus(){globalThis.document.activeElement=this}
 all(){return this.children.flatMap(c=>c instanceof Node?[c,...c.all()]:[])}}
globalThis.document={createElement:tag=>new Node(tag),createTextNode:text=>({text}),activeElement:null};
const model={id:'real-adventure-02',title:'Aventure',unitPrice:'1 €',skyPrice:'5 €',unitProduct:'real-adventure-02',skyProduct:'real-sky-all',
 unitCount:10,skyCount:30,unitPriceKnown:true,skyPriceKnown:true,showSky:true,signedIn:true,accounts:true,purchasesAvailable:true,mastery:null};
const host=new Node('div'),calls=[];
const root=mountAdventureOffer(host,model,{onBuy:async(product,ctx)=>calls.push({product,waiver:ctx.waiver})});
const nodes=root.all(),find=kind=>nodes.find(n=>n.dataset.offer===kind);
const waiver=find('waiver'),unit=find('unit'),status=nodes.find(n=>n.dataset.offerStatus!==undefined);
assert(waiver&&waiver.type==='checkbox'&&waiver.checked===false,'The waiver box exists and is never pre-ticked');
assert(nodes.indexOf(waiver)<nodes.indexOf(unit),'The waiver comes before the purchase buttons');
assert(nodes.some(n=>n.tagName==='label'&&n.children.some(c=>c.text===' '+WAIVER_TEXT)),'The waiver text is shown with the box');
unit.onclick();
// #863: a visible, accessible red message under the box; no payment; focus on the box.
const waiverError=nodes.find(n=>n.dataset.offerWaiverError!==undefined);
assert.equal(calls.length,0,'No payment without the waiver');
assert.equal(WAIVER_REQUIRED,'Cochez cette case pour poursuivre votre achat.');
assert.equal(waiverError.textContent,WAIVER_REQUIRED);assert.equal(waiverError.hidden,false);
assert.equal(waiverError.attributes.role,'alert','announced to assistive technologies');
assert.equal(waiver.attributes['aria-describedby'],waiverError.id);assert.equal(waiver.attributes['aria-invalid'],'true');
assert.match(nodes.find(n=>n.tagName==='label').className,/is-invalid/,'the box is visually identified');
assert.equal(document.activeElement,waiver);
assert(nodes.indexOf(waiverError)<nodes.indexOf(unit),'the message sits under the box, before the buttons');
find('sky').onclick();assert.equal(calls.length,0,'Tout débloquer is guarded too');
waiver.checked=true;waiver.onchange();assert.equal(waiverError.textContent,'','Ticking clears the reminder');
assert.equal(waiverError.hidden,true);assert.equal(waiver.attributes['aria-invalid'],'false');
unit.onclick();
assert.equal(calls.length,1);assert.equal(calls[0].product,'real-adventure-02');
assert.equal(calls[0].waiver.accepted,true);assert.equal(calls[0].waiver.text,WAIVER_TEXT);assert(!Number.isNaN(Date.parse(calls[0].waiver.at)));
assert.equal(unit.disabled,false,'A priced incremental offer is buyable');
assert.equal(unit.attributes['aria-label'],'Débloquer cette aventure · 1 €');
assert.equal(nodes.find(n=>n.dataset.offerCount==='unit').textContent,'+ 10 nouvelles quêtes à explorer');
find('sky').onclick();assert.equal(calls[1].product,'real-sky-all','The whole-sky card keeps its exact checkout product');
// #786: zero delivered additions can mean future/unavailable content, not ownership.
const emptyOffer=mountAdventureOffer(new Node('div'),{...model,unitCount:0,skyCount:0}).all();
assert.equal(emptyOffer.find(n=>n.dataset.offer==='unit').disabled,true);
assert.equal(emptyOffer.find(n=>n.dataset.offerCount==='unit').textContent,'Aucun nouveau contenu disponible');
const terms=find('terms');assert.equal(terms.href,SALES_TERMS_URL);assert.equal(terms.target,'_blank');
const english=mountAdventureOffer(new Node('div'),model,{locale:'en'}).all();
assert.equal(english.find(n=>n.dataset.offer==='terms').href,'/terms-of-sale.html');
// No waiver box where no purchase can start; the terms link stays visible.
for(const variant of [{signedIn:false},{purchasesAvailable:false}]){
 const other=mountAdventureOffer(new Node('div'),{...model,...variant}).all();
 assert(!other.some(n=>n.dataset.offer==='waiver'),'No waiver box: '+JSON.stringify(variant));
 assert(other.some(n=>n.dataset.offer==='terms'),'Terms link: '+JSON.stringify(variant));
}
assert.match(WAIVER_TEXT,/accès immédiat/);assert.match(WAIVER_TEXT,/renonce à mon droit de rétractation/);
const screen=read('src/ui/game-screen.js');
assert.match(screen,/async function purchaseAdventure\(productId,\{setStatus,setBusy,waiver\}\)\{\n if\(!lumenUser\|\|qaActive\)return;\n[^\n]*\n if\(!waiver\?\.accepted\)return;\n if\(!playBilling&&stripeAvailable\(\)\)return purchaseWithStripe/,'The payment entry point refuses a missing waiver before any provider (Play or Stripe, #730)');

// Sales terms page.
const cgv=read('cgv.html');
assert.match(cgv,/<h1>Conditions générales de vente<\/h1>/);
assert.match(cgv,/prix total applicable, taxes comprises.*avant la confirmation/);
assert.match(cgv,/varier selon le pays, la devise/);
assert.match(cgv,/traité via Stripe/);
assert.match(cgv,/Lorsque les achats intégrés sont disponibles, le paiement est traité via Google Play Billing/);
assert.doesNotMatch(cgv,/\d\s*€|plafond/,'Sales terms leave exact pricing to checkout');
assert.match(cgv,/TVA non applicable, art\. 293 B du CGI/);
assert.match(cgv,/L221-28, 13°/);assert.match(cgv,/Sans cette case cochée, le paiement ne s’ouvre pas/);
assert.match(cgv,/Family Link/);assert.match(cgv,/médiateur de la consommation/);
assert.match(cgv,/médiateur de la consommation auquel tu pourras recourir gratuitement est en cours de désignation/,'Honest mediator status');
assert.doesNotMatch(cgv,/<script\b/);
// Legal notice and privacy page.
const mentions=read('mentions-legales.html'),privacy=read('confidentialite.html');
assert.match(mentions,/TVA non applicable, art\. 293 B du CGI/);assert(mentions.includes('href="/cgv.html"'));
assert.match(privacy,/<h2>Achats<\/h2>/);assert.doesNotMatch(privacy,/sans publicité ni achats/);
assert.match(privacy,/sans identifiant de compte, email, pseudo ni progression/);assert.match(privacy,/L123-22/);
// Published versions (owner, 17/11/2026): no candidate banner; Stripe web payments disclosed (#730).
for(const [name,page] of [['cgv',cgv],['mentions',mentions],['privacy',privacy]]){
 assert.doesNotMatch(page,/Version candidate|à valider avant publication|politique de confidentialité candidate/,name+' is published, not a candidate');
 assert.match(page,/Version du \d{1,2}(?:er)? \S+ \d{4}/,name+' is dated');
 assert.match(page,/Stripe/,name+' names the web payment processor');
}
assert.match(cgv,/Web et application installée depuis le site/);assert.doesNotMatch(cgv,/paiement sur la version web n’est pas encore disponible/);
assert.match(cgv,/confirmation de ta commande[^<]*accès immédiat[^<]*renonciation/,'durable confirmation of the waiver (L221-13)');
assert.match(privacy,/Lumen ne reçoit jamais tes données de carte/);assert.match(privacy,/stripe\.com\/fr\/privacy/);
// Published by both release paths.
assert.match(read('scripts/o2switch-cron-publish.sh'),/PUBLIC_PAGES=\([^)]*cgv\.html/);
assert.match(read('scripts/o2switch-safe-release.sh'),/for page in [^;]*cgv\.html/);
assert.match(read('scripts/o2switch-deploy-tests.py'),/PUBLIC_PAGES = \([^)]*"cgv\.html"/);
// The mediator is tracked in its own issue, not a publication blocker (owner decision, 17/11/2026).
const publisher=JSON.parse(read('content/legal/publisher.json'));
assert.equal(publisher.consumerMediatorOwnerDeclaration.plannedProvider,'CM2C');
assert(!evaluatePlayReadiness(publisher).blockers.includes('consumer.mediator'));
assert(!evaluatePlayReadiness(publisher).blockers.includes('monetization.review'),'Paid Adventures without ads is a reviewed model');
// #1029 compact Premium offer: one CTA, sign-in only at purchase, waiver at the
// purchase moment, never a disabled purchase button, discreet terms and restore.
{
 const premiumModel={...model,premium:{product:'lumen-premium',price:'4,99 €',priceKnown:true},mastery:{previousName:'Au-delà de l’horizon',mastered:false,confirmed:false,missingQuests:3,missingBadges:2,status:'ready'}};
 const buys=[];const signIns=[];
 const premium=mountAdventureOffer(new Node('div'),premiumModel,{onBuy:async(product,ctx)=>buys.push({product,ctx}),onSignIn:()=>signIns.push(1),onRestorePlay:()=>'',onRetry:()=>{}});
 const all=premium.all(),by=kind=>all.find(n=>n.dataset.offer===kind);
 assert(premium.dataset.premiumOffer!==undefined,'Premium renderer when the offer is active');
 assert.equal(all.filter(n=>n.dataset.offer==='premium-start').length,1,'one commercial CTA');
 assert.equal(by('premium-start').textContent,'Tout débloquer · 4,99 €');
 assert(!all.some(n=>n.dataset.offer==='unit'||n.dataset.offer==='sky'),'no unit or whole-sky card');
 assert.equal(all.filter(n=>n.textContent==='Achat unique · Sans abonnement · Sans publicité').length,1,'one guarantee line');
 assert.equal(all.find(n=>n.dataset.offerConsent!==undefined).hidden,true,'the waiver waits for the purchase intent');
 by('premium-start').onclick();
 assert.equal(all.find(n=>n.dataset.offerConsent!==undefined).hidden,false);
 by('premium').onclick();assert.equal(buys.length,0,'no payment before the waiver box');
 by('waiver').checked=true;by('premium').onclick();
 assert.equal(buys[0].product,'lumen-premium');assert.equal(buys[0].ctx.waiver.accepted,true);
 assert(by('progress')&&all.find(n=>n.dataset.offerMastery!==undefined).hidden,'mastery details behind « Voir ma progression »');
 assert(by('terms')&&by('restore-play'),'terms and restore stay available, discreetly');
 const guest=mountAdventureOffer(new Node('div'),{...premiumModel,signedIn:false},{onSignIn:()=>signIns.push(1)}).all();
 guest.find(n=>n.dataset.offer==='premium-start').onclick();
 assert.equal(signIns.length,1,'sign-in only once the purchase is triggered');
 assert(!guest.some(n=>n.dataset.offer==='signin'),'no premature account creation button');
 const off=mountAdventureOffer(new Node('div'),{...premiumModel,purchasesAvailable:false}).all();
 assert(!off.some(n=>n.dataset.offer==='premium-start'),'no disabled purchase CTA when payment is unavailable');
 assert(off.some(n=>n.textContent==='Le paiement n’est pas disponible pour le moment.'));
}
// #1240: the compact card inside a locked V2 adventure keeps the same purchase gates:
// one CTA, waiver at the purchase moment, terms and restore on the guarantee line.
{
 const compactModel={...model,premium:{product:'lumen-premium',price:'4,99 €',priceKnown:true},access:{percent:12,rest:88},mastery:{previousName:'A',mastered:false,confirmed:false,missingQuests:0,missingBadges:5,requiredBadges:40,status:'ready'},signedIn:true,purchasesAvailable:true};
 const buys=[];const card=mountAdventureOffer(new Node('div'),compactModel,{compact:true,onBuy:async p=>buys.push(p),onRestorePlay:()=>''});
 const all=card.all(),by=kind=>all.find(n=>n.dataset.offer===kind);
 assert.match(card.className,/premium-shop--compact/);
 assert.equal(all.filter(n=>n.dataset.offer==='premium-start').length,1);
 assert.equal(by('premium-start').textContent,'Tout débloquer · 4,99 €');
 assert.equal(all.find(n=>n.dataset.offerAccess!==undefined).textContent,'Tu as accès à 12 % du jeu. Découvre sans limite les 88 % restants !');
 assert.equal(all.find(n=>n.dataset.offerBadges!==undefined).textContent,'Badges : 35 / 40');
 assert(!all.some(n=>n.className==='premium-shop-benefits'),'compact: one summary line, no list');
 const mentions=all.find(n=>n.className==='premium-shop-mentions');
 assert(mentions.children.some(n=>n.dataset?.offer==='terms')&&mentions.children.some(n=>n.dataset?.offer==='restore-play'),'terms and restore on the guarantee line');
 by('premium-start').onclick();by('premium').onclick();
 assert.deepEqual(buys,[],'no purchase without the waiver');
 by('waiver').checked=true;by('premium').onclick();
 assert.deepEqual(buys,['lumen-premium']);
}
console.log('sales-terms-tests: waiver gate, sales terms, legal notice, privacy, release lists and readiness OK');
