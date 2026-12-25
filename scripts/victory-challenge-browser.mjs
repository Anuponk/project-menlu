import {revealVictoryResults} from './cdp-client.mjs';
import assert from 'node:assert/strict';
import {navigateAndWait,acknowledgeLearningMilestones,openV2Quest} from './cdp-client.mjs';
import {canonicalQuestList} from '../src/campaign/canonical-quests.js';
import {CONTENT_PACKS} from '../src/campaign/content.js';

// Real victory DOM and click handlers, synthetic QA campaign and RPC transport.
export async function verifyVictoryChallenge({send,evaluate},url){
 const results=[];
 await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*supabase*']});
 for(const width of [390,1440])for(const mode of ['mastery','assisted','replay-without-performance','replay-cooldown','adventure-final','stable','first-constellation','friends-share','play-rating']){
  // #1402: one width is enough for the friends window (same dialog as #1380).
  if(['friends-share','play-rating'].includes(mode)&&width!==390)continue;
  // #1496: an Android browser, outside the application, at its fifth quest of a second session.
  const rating=mode==='play-rating',agent=await evaluate('navigator.userAgent');
  if(rating)await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36'});
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,mobile:width<700,deviceScaleFactor:1});
  const packQuests=canonicalQuestList().filter(q=>q.packId===CONTENT_PACKS[0].id);
  const questIndex=mode==='adventure-final'?packQuests.filter(q=>q.legacyIndex!==null).at(-1).legacyIndex:38;
  const progress={solved:Object.fromEntries(Array.from({length:questIndex+(mode.startsWith('replay')?1:0)},(_,i)=>[i,1])),performances:{},xp:123,shards:7,badges:{}};
  // #889: a replay 5 minutes after a qualifying run is inside the shared 15-minute cooldown.
  if(mode==='replay-cooldown')progress.performances[questIndex]={version:3,questIndex,attempts:1,badges:{},lastQualifiedAt:new Date(Date.now()-5*60000).toISOString()};
  if(mode==='adventure-final'){
   progress.solved=Object.fromEntries(packQuests.filter(q=>q.legacyIndex!==null&&q.legacyIndex!==questIndex).map(q=>[q.legacyIndex,1]));
   progress.canonicalQuestState=Object.fromEntries(packQuests.filter(q=>q.legacyIndex===null).map(q=>[q.id,{solved:true,badges:{}}]));
  }
  const stable=mode==='stable'?canonicalQuestList().find(q=>q.legacyIndex===null):null;
  if(stable){progress.solved=Object.fromEntries(canonicalQuestList().filter(q=>q.legacyIndex!==null).map(q=>[q.legacyIndex,1]));progress.canonicalQuestState={}}
  // #1380: the first constellation of the catalogue, complete (mastery) or missing only its
  // last quest (first-constellation, played below); no other constellation is complete.
  const firstConstellation=canonicalQuestList().filter(q=>q.constellationId===canonicalQuestList()[0].constellationId);
  const closing=mode==='first-constellation'?firstConstellation.at(-1):null;
  if(mode==='mastery'||closing){
   progress.solved=Object.fromEntries(Array.from({length:closing?firstConstellation.filter(q=>q.legacyIndex!==null).length:questIndex},(_,i)=>[i,1]));
   progress.canonicalQuestState=Object.fromEntries(firstConstellation.filter(q=>q.legacyIndex===null&&q!==closing).map(q=>[q.id,{solved:true,badges:{}}]));
   // The quest-11 autonomy lesson was already seen, as by a player who reached this point.
   progress.autonomySeen=true;
  }
  // #1402: two constellations already complete, played again in a later session.
  const friends=mode==='friends-share';
  if(friends){
   const ids=[...new Set(canonicalQuestList().map(q=>q.constellationId))].slice(0,2);
   progress.canonicalQuestState=Object.fromEntries(canonicalQuestList().filter(q=>ids.includes(q.constellationId)&&q.legacyIndex===null).map(q=>[q.id,{solved:true,badges:{}}]));
   progress.autonomySeen=true;
  }
  const fixture=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
   localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});
   localStorage.removeItem('lumenQaActiveAttemptV1');localStorage.removeItem('lumenActiveAttemptV1');localStorage.removeItem('lumenQualifyingStartsV1');
   localStorage.setItem('lumenGuestName','Fixture');localStorage.setItem('lumenPushChoice','off');
   // #1380: every run starts as a device that was never invited to challenge a friend.
   localStorage.removeItem('lumenQalumenChallengeInviteV1');localStorage.removeItem('lumenChallengeInviteV1');
   // #1402: never shown on this device; the friends run comes back after a first visit.
   localStorage.removeItem('lumenQalumenFriendsShareV1');
   ${friends?`localStorage.setItem('lumenQalumenFriendsShareV1',JSON.stringify({v:1,firstSession:'an-earlier-visit',shownAt:null,shownSession:null}));`:''}
   localStorage.removeItem('lumenQalumenStoreReviewV1');
   ${rating?`localStorage.setItem('lumenQalumenStoreReviewV1',JSON.stringify({v:1,quests:4,sessions:1,lastSession:'an-earlier-visit',lastAttempt:'earlier',askedAt:null}));`:''}
   for(const k of ['lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');
   window.__challengeCalls=[];
   window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange(){}},rpc:async(name,args)=>{
    // #692: a revised stable quest (quest 7, revision 1) uses the versioned v2 command.
    if(name==='lumen_create_qualifying_challenge'){window.__challengeCalls.push({...args,rpc:name});await new Promise(r=>setTimeout(r,150));return {data:[{challenge_id:'00000000-0000-4000-8000-000000000511'}],error:null}}
    return {data:[],error:null};
   }})};`});
  await navigateAndWait({send,evaluate},'Page.navigate',{url:String(url)});await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:fixture.identifier});
  if(stable||closing){const quest=stable??closing;assert.equal(await openV2Quest(evaluate,{constellationId:quest.constellationId,questId:quest.id}),'ok')}else await evaluate(`lumenDiagnostics.setupQuest(${questIndex})`);await acknowledgeLearningMilestones(evaluate);
  await evaluate(`document.getElementById('attemptMask').click()`);
  if(mode==='assisted'||friends||rating)await evaluate(`document.getElementById('hint').click()`);
  await evaluate(`(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(s.puz.sol.map(c=>Array.from({length:s.n},(_,i)=>i===c?2:0)))})()`);
  for(let i=0;i<100;i++){if(await evaluate(`!document.getElementById('skyReveal').hidden`))break;await new Promise(r=>setTimeout(r,100));}
  await revealVictoryResults(evaluate);
  // #1380: a first mastery at the first attempt, with a constellation already complete
  // (mastery, stable), proposes « Défier un ami » once the celebration is over; the other
  // runs (assisted, replays, Adventure final with several constellations) never do.
  const invited=['mastery','stable','first-constellation','adventure-final'].includes(mode);
  for(let i=0;i<60;i++){if(await evaluate(`!document.getElementById('challengeInvite').hidden`))break;await new Promise(r=>setTimeout(r,50));}
  const invite=await evaluate(`(()=>{const d=document.getElementById('challengeInvite');return {shown:!d.hidden,title:document.getElementById('challengeInviteTitle').textContent,copy:document.getElementById('challengeInviteCopy').textContent,accept:document.getElementById('challengeInviteAccept').textContent,decline:document.getElementById('challengeInviteDecline').textContent,focus:document.activeElement?.id,over:document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#challengeInvite')!==null,celebration:document.getElementById('skyReveal').dataset.victoryPhase}})()`);
  assert.equal(invite.shown,invited,mode+': '+JSON.stringify(invite));
  if(rating){
   // Still on the result screen, without ever opening Mon ciel.
   for(let i=0;i<100;i++){if(await evaluate(`!document.getElementById('playRating').hidden`))break;await new Promise(r=>setTimeout(r,50));}
   const prompt=await evaluate(`(()=>{const d=document.getElementById('playRating'),r=d.querySelector('.install-card').getBoundingClientRect();return {shown:!d.hidden,title:document.getElementById('playRatingTitle').textContent,accept:document.getElementById('playRatingAccept').textContent,focus:document.activeElement?.id,over:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#playRating'),inside:r.top>=0&&r.bottom<=innerHeight,result:!document.getElementById('skyReveal').hidden,map:document.getElementById('mapModal').hidden}})()`);
   assert.deepEqual(prompt,{shown:true,title:'Lumen existe aussi en application',accept:'Voir sur Google Play',focus:'playRatingAccept',over:true,inside:true,result:true,map:true});
   if(process.env.LUMEN_SHOT){const {data}=await send('Page.captureScreenshot',{format:'png'});(await import('node:fs')).writeFileSync(process.env.LUMEN_SHOT+'-window.png',Buffer.from(data,'base64'))}
   await evaluate(`window.open=(...args)=>{window.__opened=args;return null}`);
   await evaluate(`document.getElementById('playRatingAccept').click()`);
   assert.deepEqual(await evaluate(`[window.__opened[0],document.getElementById('playRating').hidden,document.getElementById('skyReveal').hidden]`),['https://play.google.com/store/apps/details?id=com.nopuna.lumen',true,false]);
   const kept=await evaluate(`JSON.parse(localStorage.getItem('lumenQalumenStoreReviewV1'))`);
   assert.ok(Number.isFinite(kept.webAskedAt)&&kept.askedAt===null,'the native card keeps its own date');
   // Aide: the link and the choice not to be asked again.
   await evaluate(`document.getElementById('rulesModal').hidden=false`);
   const help=await evaluate(`(()=>{const c=document.querySelector('#rulesModal .help-card'),b=document.getElementById('helpRate');b.scrollIntoView();const box=c.scrollHeight-c.clientHeight;b.hidden=true;const without=c.scrollHeight-c.clientHeight;b.hidden=false;document.getElementById('helpRateMute').click();return {text:document.getElementById('helpRatePlay').textContent,height:b.offsetHeight,overflow:box,without,muted:JSON.parse(localStorage.getItem('lumenQalumenStoreReviewV1')).optOut}})()`);
   assert.equal(help.text,'Lumen sur Google Play');assert.equal(help.muted,true);assert.ok(help.height<=48,'one line, no extra scrolling');
   if(process.env.LUMEN_SHOT){const {data}=await send('Page.captureScreenshot',{format:'png'});(await import('node:fs')).writeFileSync(process.env.LUMEN_SHOT+'-help.png',Buffer.from(data,'base64'));console.log(JSON.stringify(help))}
   await evaluate(`document.getElementById('rulesModal').hidden=true;localStorage.removeItem('lumenQalumenStoreReviewV1')`);
   await send('Emulation.setUserAgentOverride',{userAgent:agent});
   results.push({width,mode,playRating:'opened',simulatedRpc:true});
   continue;
  }
  if(friends){
   // #1402: no « Défier un ami » moment on this victory: the friends window, once the
   // celebration is over, on top of the result screen.
   for(let i=0;i<60;i++){if(await evaluate(`!document.getElementById('friendsShare').hidden`))break;await new Promise(r=>setTimeout(r,50));}
   const prompt=await evaluate(`(()=>{const d=document.getElementById('friendsShare'),r=d.querySelector('.install-card').getBoundingClientRect();return {shown:!d.hidden,title:document.getElementById('friendsShareTitle').textContent,copy:document.getElementById('friendsShareCopy').textContent,accept:document.getElementById('friendsShareAccept').textContent,decline:document.getElementById('friendsShareDecline').textContent,focus:document.activeElement?.id,over:!!document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest('#friendsShare'),result:!document.getElementById('skyReveal').hidden}})()`);
   assert.deepEqual(prompt,{shown:true,title:'Lumen, c’est plus sympa entre amis !',copy:'Fais découvrir Lumen à un ami : il pourra commencer à jouer gratuitement, sans compte.',accept:'Partager Lumen',decline:'Pas maintenant',focus:'friendsShareAccept',over:true,result:true});
   const kept=await evaluate(`JSON.parse(localStorage.getItem('lumenQalumenFriendsShareV1'))`);
   assert.ok(Number.isFinite(kept.shownAt),'counted before it opens: never a second automatic display');
   // « Partager Lumen »: the native sheet, inside the tap, with the playable page in French.
   await evaluate(`Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.__friendsShare=data}})`);
   await evaluate(`document.getElementById('friendsShareAccept').click()`);
   for(let i=0;i<50;i++){if(await evaluate('!!window.__friendsShare'))break;await new Promise(r=>setTimeout(r,50));}
   const shared=await evaluate(`(()=>{const {title,text,url}=window.__friendsShare||{};return {title,text,url}})()`);
   assert.deepEqual(shared,{title:'Découvrir Lumen',text:'✨ J’ai découvert Lumen, un jeu de logique où tu rallumes les constellations. Tu veux essayer ?',url:'https://lumen.nopuna.fr/jeu-de-logique/?utm_source=player_invite&utm_medium=referral'});
   assert.deepEqual(await evaluate(`[document.getElementById('friendsShare').hidden,document.getElementById('skyReveal').hidden,document.getElementById('challengeShareModal').hidden]`),[true,false,true],'back to the result, no challenge created');
   assert.equal(await evaluate('window.__challengeCalls.length'),0,'nothing is created or sent by itself');
   results.push({width,mode,friendsShare:'shared',simulatedRpc:true});
   continue;
  }
  if(invited){
   assert.deepEqual([invite.title,invite.copy,invite.accept,invite.decline],['Et si tu défiais un ami ?','Envoie-lui cette grille et comparez vos résultats.','Défier un ami','Continuer sans partager']);
   assert.equal(invite.focus,'challengeInviteAccept');assert.equal(invite.over,true,'the dialog is on top of the result screen');
   assert.equal(await evaluate('window.__challengeCalls.length'),0,'nothing is created or sent by itself');
   const memory=await evaluate(`JSON.parse(localStorage.getItem('lumenQalumenChallengeInviteV1')||'null')`);
   assert.deepEqual(Object.keys(memory?.moments??{}),[closing?'first_constellation':'first_mastery'],'the moment is kept on the device');
   if(!closing){
    // « Continuer sans partager »: back to the result, unchanged, focus on « Quête suivante ».
    await evaluate(`document.getElementById('challengeInviteDecline').click()`);
    assert.equal(await evaluate(`document.getElementById('challengeInvite').hidden`),true);
    assert.equal(await evaluate(`document.getElementById('skyReveal').hidden`),false);
    assert.equal(await evaluate('document.activeElement?.id'),'skyRevealNext');
   }else{
    // « Défier un ami »: the existing journey on the right grid; cancelling the share gives
    // the result screen back without the invitation.
    await evaluate(`document.getElementById('challengeInviteAccept').click()`);
    for(let i=0;i<100;i++){if(await evaluate(`!document.getElementById('challengeShareModal').hidden`))break;await new Promise(r=>setTimeout(r,50));}
    assert.equal(await evaluate(`document.getElementById('challengeShareModal').hidden`),false,'the share flow opens');
    const calls=await evaluate('window.__challengeCalls');assert.equal(calls.length,1);assert.equal(calls[0].p_quest_id,closing.id,'the grid just solved');
    assert.equal(await evaluate(`document.getElementById('skyReveal').dataset.celestial`),'constellation','after the constellation celebration');
    // The share dialog is visible on top of the celebration, not opened underneath it.
    assert.equal(await evaluate(`!!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#challengeShareModal')`),true,'the share dialog is on top of the celebration');
    await evaluate(`document.getElementById('challengeShareClose').click()`);
    await new Promise(r=>setTimeout(r,900));
    assert.deepEqual(await evaluate(`[document.getElementById('skyReveal').hidden,document.getElementById('challengeInvite').hidden]`),[false,true],'cancelling the share never reopens the invitation');
    results.push({width,mode,invite:'accepted',simulatedRpc:true});
    continue;
   }
  }
  // #1499: the sheet of the constellation, from the result screen while Mon ciel is hidden.
  const sheet=await evaluate(`(()=>{const b=document.querySelector('#skyRevealCanvas .reveal-sheet');if(!b)return null;const r=b.getBoundingClientRect(),c=document.querySelector('#skyReveal .sky-reveal-card'),p=document.querySelector('#skyRevealCanvas .sky-reveal-progress'),before=c.scrollHeight;b.hidden=true;b.style.display='none';const without=c.scrollHeight;b.hidden=false;b.style.display='';const q=p&&!p.hidden?(()=>{const g=document.createRange();g.selectNodeContents(p);return g.getBoundingClientRect()})():null;return {text:b.textContent,top:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b,added:before-without,overlap:!!q&&q.width>0&&q.right>r.left&&q.bottom>r.top&&q.top<r.bottom,map:document.getElementById('mapModal').hidden}})()`);
  if(process.env.LUMEN_SHOT&&width===390){const {data}=await send('Page.captureScreenshot',{format:'png'});(await import('node:fs')).writeFileSync(process.env.LUMEN_SHOT+'-sheet-'+mode+'.png',Buffer.from(data,'base64'))}
  assert.deepEqual(sheet,{text:'Fiche',top:true,added:0,overlap:false,map:true},mode+' '+width);
  await evaluate(`document.querySelector('.reveal-sheet').click()`);
  assert.deepEqual(await evaluate(`(()=>{const d=document.getElementById('constellationFact'),r=d.getBoundingClientRect();return [d.open,r.width>100,document.getElementById('constellationFactTitle').textContent.length>0]})()`),[true,true,true],'the sheet is really displayed');
  await evaluate(`document.querySelector('#constellationFact header button').click()`);
  // The dialog's close event is queued: the focus comes back just after.
  for(let i=0;i<40;i++){if(await evaluate(`!!document.activeElement?.classList.contains('reveal-sheet')`))break;await new Promise(r=>setTimeout(r,50));}
  assert.deepEqual(await evaluate(`[document.getElementById('constellationFact').open,document.getElementById('skyReveal').hidden,document.activeElement?.classList.contains('reveal-sheet')]`),[false,false,true],'back to the same result');
  const button=await evaluate(`(()=>{const b=document.getElementById('skyRevealShare'),r=b.getBoundingClientRect();return {hidden:b.hidden,disabled:b.disabled,remarkable:b.classList.contains('remarkable'),inside:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}})()`);
  if(mode==='replay-cooldown'){
   assert(button.hidden,'#889: a replay inside the qualification cooldown cannot create a challenge');
   const reason=await evaluate(`document.getElementById('skyRevealChallengeReason').textContent`);
   assert.match(reason,/tentative qualifiante/);assert.match(reason,/Réessaie dans \d+ min/);
  }else{
   assert(!button.hidden&&!button.disabled&&button.inside,'Eligible victory has a reachable action: '+JSON.stringify(button));
   assert.equal(button.remarkable,mode!=='assisted','Mastery changes emphasis, not availability');
   const saved=await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)');
   // Dispatch actual pointer clicks twice while the simulated RPC is pending.
   const point=await evaluate(`(()=>{const r=document.getElementById('skyRevealShare').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   for(let i=0;i<2;i++){await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});}
   for(let i=0;i<100;i++){if(await evaluate(`!document.getElementById('challengeShareModal').hidden`))break;await new Promise(r=>setTimeout(r,50));}
   assert.equal(await evaluate(`document.getElementById('challengeShareModal').hidden`),false,'Click opens the challenge share flow');
   const calls=await evaluate('window.__challengeCalls');assert.equal(calls.length,1,'One RPC despite repeated activation');assert.equal(stable?calls[0].p_quest_id:calls[0].p_puzzle_id,stable?stable.id:questIndex+1,'Stable historical identity, never the renumbered ordinal');
   assert.equal(calls[0].rpc,'lumen_create_qualifying_challenge','#889 versioned writer');assert.equal(calls[0].p_qualifying,true);
   if(stable?.gridRevision)assert.equal(calls[0].p_grid_revision,stable.gridRevision,'A revised stable quest pins its revision');
   assert.equal(calls[0].p_mastery,mode!=='assisted');assert.equal(calls[0].p_first_play,mode!=='replay-without-performance','#889: a qualifying replay is never declared as a first play');
   if(mode==='replay-without-performance')assert.match(await evaluate(`document.getElementById('remarkableChallenge')?.textContent||''`),/REJEU QUALIFIANT/,'No first-try claim on a replay');
   await evaluate(`document.getElementById('challengeShareModal').hidden=true;document.getElementById('successShare').click()`);
   await new Promise(r=>setTimeout(r,100));
   assert.equal(await evaluate('window.__challengeCalls.length'),1,'Reopening shares the same challenge');
   assert.equal(await evaluate('JSON.stringify(lumenDiagnostics.snapshot().progress)'),saved,'Challenge creation preserves confirmed victory and all rewards');
   if(mode==='adventure-final'){
    await evaluate(`document.getElementById('challengeShareClose').click()`);
    assert.equal(await evaluate(`document.getElementById('skyReveal').hidden`),false,'Closing share retains the single Adventure scene until explicit navigation');
    assert.equal(await evaluate(`document.getElementById('skyReveal').dataset.celestial`),'adventure');
    assert.match(await evaluate(`document.getElementById('skyRevealTitle').textContent`),/Aventure accomplie/);
    // #881 Lot 1: Partager names the Adventure accomplishment, distinct from Défier.
    await evaluate(`document.getElementById('skyRevealShareResult').click()`);
    for(let i=0;i<50;i++){if(await evaluate(`document.getElementById('lumenShareDialog').open`))break;await new Promise(r=>setTimeout(r,50));}
    assert.equal(await evaluate(`document.getElementById('lumenShareTitle').textContent`),'Aventure accomplie dans Lumen');
    assert.match(await evaluate(`document.getElementById('lumenSharePreview').textContent`),/^✦ Aventure « .+ » accomplie dans Lumen · /);
    assert.doesNotMatch(await evaluate(`document.getElementById('lumenShareSelection').value`),/challenge=/,'A result share never carries a challenge link');
    // #932: the Adventure card is attached to the native share when the channel accepts files.
    await evaluate(`Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.__adventureShare=data}});Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true})`);
    await new Promise(r=>setTimeout(r,400));
    await evaluate(`document.getElementById('lumenShareNative').hidden=false;document.getElementById('lumenShareNative').click()`);
    for(let i=0;i<50;i++){if(await evaluate('!!window.__adventureShare'))break;await new Promise(r=>setTimeout(r,50));}
    const adventureShare=await evaluate(`(()=>{const {title,text,url,files}=window.__adventureShare||{};return {title,text,url,files:files?.map(f=>({type:f.type,size:f.size}))}})()`);
    assert.equal(adventureShare.title,'Aventure accomplie dans Lumen');
    assert.equal(adventureShare.url,'https://lumen.nopuna.fr/decouvrir.html?utm_source=player_share&utm_medium=referral');
    assert.match(adventureShare.text,/constellations? rallumées?/,'the card states the confirmed constellation count');
    if(adventureShare.files){assert.equal(adventureShare.files[0].type,'image/png');assert(adventureShare.files[0].size>0&&adventureShare.files[0].size<100_000)}
    if(await evaluate(`document.getElementById('lumenShareDialog').open`))await evaluate(`document.getElementById('lumenShareDialog').close()`);
    await evaluate(`document.getElementById('skyRevealNext').click()`);
    assert.equal(await evaluate(`document.getElementById('adventureNotice').hidden`),true,'No second Adventure popup after the already presented scene');
    assert.equal(await evaluate(`document.getElementById('mapModal').hidden`),false);
   }
  }
  results.push({width,mode,button,simulatedRpc:true});
 }
 return results;
}
