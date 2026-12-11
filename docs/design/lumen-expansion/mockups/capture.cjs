const { chromium }=require('playwright');
const { mkdirSync,writeFileSync }=require('node:fs');
const { join }=require('node:path');
const assert=require('node:assert/strict');
const { pathToFileURL }=require('node:url');
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined,args:['--no-sandbox']});
 try{
 const context=await browser.newContext({hasTouch:true,viewport:{width:393,height:852},deviceScaleFactor:1,locale:'fr-FR',reducedMotion:'reduce'});
 await context.route('**/*',r=>new URL(r.request().url()).protocol==='file:'?r.continue():r.abort());
 const p=await context.newPage(), history=[], errors=[];
 p.on('pageerror',err=>errors.push(err.message));
 const base=pathToFileURL(join(__dirname,'Lumen-Maquettes-Mobiles.html'));
 function route(params){ const u=new URL(base); for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u.href; }
 async function go(screen,params={}){await p.goto(route({screen,...params}));await p.locator('#app[data-screen="'+screen+'"]').waitFor();}
 const out=join(__dirname,'screens');
 const tmp=process.env.STORY_FRAMES_DIR||'/tmp/lumen-story-frames';
 mkdirSync(out,{recursive:true});mkdirSync(tmp,{recursive:true});
 async function shot(folder,name,screen,params={}){
 await go(screen,params);await p.evaluate(()=>document.fonts.ready);
 const pageHeight=await p.evaluate(()=>document.documentElement.scrollHeight);
 history.push({name,screen,params,pageHeight,viewport:852});
 await p.screenshot({path:join(folder,name+'.png'),animations:'disabled',fullPage:true});
 }
 await shot(out,'01-choix-chapitre','selection');
 await shot(out,'02-presentation','chapitre');
 await shot(out,'03-aventures','aventures');
 await shot(out,'04-constellations','constellations');
 await shot(out,'05-quetes','quetes');
 await shot(out,'06-fiche','fiche');
 await shot(out,'07-revelation','revelation',{stage:6});
 await shot(out,'08-fin-constellation','fin-constellation',{stage:10});
 await shot(out,'09-fin-aventure','fin-aventure',{stage:10,master:true});
 await shot(out,'10-fin-chapitre','fin-chapitre',{stage:10});
 await shot(out,'11-finale-lumen','finale',{chapter:10,stage:10});
 await shot(out,'12-aventure-verrouillee','aventures',{chapter:4,locked:true,stage:0,adventure:3});
 await shot(out,'13-avant-premiere-victoire','revelation',{stage:0});
 for(let c=3;c<=10;c++){
  await shot(tmp,'C'+c+'-01','chapitre',{chapter:c,phase:0,unlocked:10,stage:0});
  await shot(tmp,'C'+c+'-02','chapitre',{chapter:c,phase:3,unlocked:10,stage:0});
  await shot(tmp,'C'+c+'-03','fin-chapitre',{chapter:c,phase:1,unlocked:10,stage:10});
  await shot(tmp,'C'+c+'-04',c===10?'finale':'fin-chapitre',{chapter:c,phase:3,unlocked:10,stage:10});
 }
 await go('quetes');assert.equal(await p.locator('.quest-line .quest').count(),10);
 assert((await p.locator('.quest-line').boundingBox()).y + (await p.locator('.quest-line').boundingBox()).height <= 760,"10 quests below practical viewport");
 await p.getByRole('button',{name:'Quête 5 à jouer'}).click();await p.locator('#app[data-screen="revelation"][data-stage="5"]').waitFor();
 const step5=await p.locator('.large-figure line').count();await p.getByRole('button',{name:'Étape suivante'}).click();
 const step6=await p.locator('.large-figure line').count();assert(step5>0&&step6>step5);
 await go('revelation',{stage:0});assert.equal(await p.locator('.large-figure line').count(),0);
 await p.locator('#stage').evaluate(el=>{el.value='10';el.dispatchEvent(new Event('change',{bubbles:true}));});
 await p.locator('#app[data-stage="10"]').waitFor();await p.getByRole('button',{name:'Voir la fin de la constellation'}).click();
 await p.getByRole('button',{name:'Revoir la célébration'}).click();await p.locator('#app[data-screen="fin-constellation"]').waitFor();
 await go('aventures',{locked:true,adventure:3,stage:0});
 await p.getByRole('button',{name:'Voir les options Premium'}).click();assert.equal(await p.locator('dialog[open]').count(),1);
 await p.getByRole('button',{name:'Fermer'}).click();await p.getByRole('button',{name:'Aperçu des constellations'}).click();
 await p.locator('#app[data-screen="constellations"]').waitFor();assert.equal(await p.locator('.tile-figure line').count(),0);
 await go('aventures');
 await p.getByRole('button',{name:'Aventure suivante'}).click();assert.match(await p.locator('.hero .label').textContent(),/2 \/ 10/);
 await p.locator('[data-swipe="a"]').evaluate(el=>{
  const start=new Touch({identifier:1,target:el,clientX:240,clientY:120});
  const end=new Touch({identifier:1,target:el,clientX:100,clientY:129});
  el.dispatchEvent(new TouchEvent('touchstart',{touches:[start],bubbles:true}));
  el.dispatchEvent(new TouchEvent('touchend',{changedTouches:[end],bubbles:true}));
 });assert.match(await p.locator('.hero .label').textContent(),/3 \/ 10/);
 assert.equal(errors.length,0,errors.join('; '));
 writeFileSync(join(out,'mesures.json'),JSON.stringify({history:history.filter(x=>!x.name.startsWith('C')),viewport:{width:393,height:852},checks:{offline:true,quêtes10:true,quest5:true,reveal6:true,reveal0:true,reveal10:true,replay:true,previewPremium:true,swipeAdventure:true,errors}},null,2)+'\n');
 console.log('Captured',history.length,'visual screens; overflow',history.filter(x=>x.pageHeight>852));
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exit(1);});
