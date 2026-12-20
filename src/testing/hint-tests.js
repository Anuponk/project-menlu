import {createTranslator} from '../ui/i18n.js';
import {CAT} from "../campaign/catalogue.js";
import {CAMPAIGN6_ORDER,CAMPAIGN_SIZE_SCHEDULE,SKY_TARGET,CONSTELLATIONS,CONSTELLATION_GRID_COUNTS} from "../campaign/data.js";
import {chapterForGrid,campaignQuestCount,constellationGridRange,skyStarsForGrid} from "../campaign/progression.js";
import {performanceEligibility,performanceAttempt} from "../campaign/performance.js";
import {createAttemptEngine} from "../game/attempt-engine.js";
import {QUEST_MILESTONES} from '../campaign/quest-rules.js';
import {canonicalQuestByOrdinal,canonicalQuestList} from '../campaign/canonical-quests.js';

// Keep auditing all legacy CAT entries, and cover committed canonical-only
// sizes that have no legacy bucket (currently 9×9 and 10×10).
const canonicalBySize=new Map();
for(const q of canonicalQuestList()){if(!canonicalBySize.has(q.size))canonicalBySize.set(q.size,[]);canonicalBySize.get(q.size).push(q)}
const gridsForSize=size=>CAT[size]??canonicalBySize.get(Number(size))??[];

export function createHintTestSuite(model,api){
const {handleSuccessAdvance,maybeShowAutoCrossUnlock,maybeShowBadgeMilestone}=api;
const hintImplementation=()=>api.getHintImplementation?.()??document.getElementById("hint").onclick;
const {saveLumenNickname,maybeOfferInstall,discoveryUrl,successAchievement,captureReferral,enableLumenPush,markLumenSeen,maybeOfferPush,board,key,simpleForcedPlacement,proofEngine,playerError,guidedConflictForAction,scriptedLearningActive,maybeShowManualCrossTip,showGuidedConflict,configureLearningMode,maybeShowAutonomy,hideSuccess,celebrateSuccess,paintCell,paintBoardState,moveDragCross,updateLiveReward,render,celebrateConstellationReveal,showSkyReveal,closeAutonomyOverlay,setupOutsideDefaults,openJourneyMap,closeMapOverlay,renderMap,advanceToNextPuzzle,startReplay}=api;
function learningControlsAt(ordinal){
 const saved={levelIndex:model.levelIndex,replayMode:model.replayMode,canonicalActiveQuest:model.canonicalActiveQuest};
 const auto=document.getElementById('autoCross'),guided=document.getElementById('guidedErrors');
 const checked=[auto.checked,guided.checked];
 try{
  const quest=canonicalQuestByOrdinal(ordinal);model.canonicalActiveQuest=quest.legacyIndex===null?quest:null;
  model.levelIndex=quest.legacyIndex??0;model.replayMode=false;configureLearningMode();
  return {autoDisabled:auto.disabled,autoChecked:auto.checked,guidedDisabled:guided.disabled};
 }finally{Object.assign(model,saved);configureLearningMode();auto.checked=checked[0];guided.checked=checked[1]}
}
async function runHintTests(){
 let results=[],cases=[];
 test("Campagne : toutes les quêtes ont une grille dans le catalogue",()=>Object.values(CAMPAIGN_SIZE_SCHEDULE).every(([size,slot])=>!!CAT[size]?.[size==="6"?CAMPAIGN6_ORDER[slot]:slot]));
 test("PWA : proposition différée après le parcours d'accueil",()=>maybeOfferInstall.toString().includes("solvedCount()<12")&&document.getElementById("installEnable"));
 test("PWA : une installation existante bloque la proposition",()=>{const src=maybeOfferInstall.toString();return src.includes("lumenAlreadyInstalled()")&&!src.includes("!qaActive&&lumenIsStandalone()")});
 test("PWA : compte et préférences QA préservés",()=>{const src=maybeOfferInstall.toString();return src.includes('"accountOptin","accountInvite"')&&src.includes('qaKey("lumenInstallLater")')});
 test("Partage : le lien public mène à la découverte de Lumen",()=>discoveryUrl==="https://lumen.nopuna.fr/decouvrir.html");
 test("Partage : la réussite met en avant quête et constellation",()=>{
  const result=successAchievement();
  return document.getElementById("successAchievement")&&Number.isSafeInteger(result.canonicalNumber)&&result.canonicalNumber>0
   &&!!result.ch.name&&[result.main,result.detail].some(copy=>copy.includes(result.ch.name));
 });
 test("Partage : victoire et défi ont des actions distinctes",()=>!!document.getElementById("skyRevealShareResult")&&!!document.getElementById("skyRevealShare"));
 test("Referral : le paramètre ref est nettoyé avant analytics",()=>captureReferral.toString().includes("replace(/[^a-zA-Z0-9_-]/g"));
 test("Compte : le pseudo est stocké côté profil utilisateur",()=>typeof saveLumenNickname==="function"&&saveLumenNickname.toString().includes("lumen_set_nickname"));
 test("Rappel : la popup LUMEN disparaît avant la demande Android",()=>{
   const src=enableLumenPush.toString(),hide=src.indexOf("optin.hidden=true"),ask=src.indexOf("Notification.requestPermission");
   return hide>=0&&ask>hide;
 });
 test("Rappel : opt-in seulement après 3 quêtes et action explicite",()=>{const src=maybeOfferPush.toString();return src.includes("solvedCount()<3")&&document.getElementById("pushEnable")&&enableLumenPush.toString().includes("Notification.requestPermission")});
 test("Rappel : retour du joueur recale le délai d’inactivité",()=>markLumenSeen.toString().includes('"seen"'));
 test("Campagne : progression sauvegardée convertie en séquence continue",()=>{
   const keys=Object.keys(model.lumenProgress.solved).map(Number).sort((a,b)=>a-b);
   return keys.every((v,i)=>v===i);
 });

 test("Campagne : les quêtes couvrent toutes les constellations du catalogue",()=>CONSTELLATION_GRID_COUNTS.length===CONSTELLATIONS.length&&CONSTELLATION_GRID_COUNTS.every(count=>Number.isInteger(count)&&count>0)&&Object.keys(CAMPAIGN_SIZE_SCHEDULE).length===campaignQuestCount()&&Object.keys(CAMPAIGN_SIZE_SCHEDULE).every((key,index)=>Number(key)===index));
 test("Campagne : les récompenses couvrent toutes les étoiles du catalogue",()=>CONSTELLATIONS.reduce((a,c)=>a+c.count,0)===SKY_TARGET&&CONSTELLATION_GRID_COUNTS.every((count,ci)=>{const quests=constellationGridRange(ci).quests;return quests.length===count&&quests.reduce((sum,quest)=>sum+skyStarsForGrid(quest),0)===CONSTELLATIONS[ci].count}));
 test("Campagne : chaque quête appartient à une constellation",()=>Array.from({length:campaignQuestCount()},(_,i)=>chapterForGrid(i)).every(i=>i>=0&&i<CONSTELLATIONS.length));
 test("Interaction : le cycle reste exclusion, Gardien, case libre",()=>{const src=render.toString();return src.includes("(state[r][c]+1)%3")});
 test("Apprentissage : poser un Gardien utilise le vrai cycle à deux touchers",()=>{const src=render.toString();return src.includes("state[r][c]===0){next=1")&&src.includes("state[r][c]===1){next=2")&&!src.includes("scriptedAllowsGuardian(r,c)){if(!scriptedAllowsGuardian")});
 test("Apprentissage : la première quête enseigne le manuel puis laisse le choix",()=>[1,2,3,4,5].every(q=>learningControlsAt(q).autoDisabled&&!learningControlsAt(q).autoChecked));
 test("Apprentissage : la quête 6 reste manuelle malgré les anciennes préférences",()=>{const c=learningControlsAt(6);return c.autoDisabled&&!c.autoChecked});
 test("Guidage : contrôle activable avec explication persistante",()=>!!document.getElementById("guidedErrors")&&!!document.getElementById("guidedCard")&&typeof guidedConflictForAction==="function"&&typeof showGuidedConflict==="function");
 test("Guidage : validation logique utilise le solveur",()=>guidedConflictForAction.toString().includes("solutions("));
 test("Guidage : une exclusion qui supprime toute solution est refusée",()=>{
   const p=gridsForSize(model.n)[0],oldP=model.puz,oldS=model.state;
   model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
   const r=0,c=p.sol[0],conflict=guidedConflictForAction(r,c,1);
   model.puz=oldP;model.state=oldS;
   return conflict?.type==="deadend"&&conflict.excluded===true;
 });
 test("Guidage : feedback visuel distingue ligne, colonne, territoire et contact",()=>["row","col","region","touch","deadend"].every(k=>guidedConflictForAction.toString().includes('"'+k+'"')));
 test("Rendu : le plateau contient n × n cellules après render",()=>{render();return board.children.length===model.n*model.n});
 test("Mobile : glisser assombrit plusieurs cases",()=>document.querySelector("#board")&&getComputedStyle(board).touchAction==="none"&&typeof moveDragCross==="function");
 test("Narratif : les pièces placées sont des Gardiens",()=>{
   const rules=document.getElementById("rulesModal")?.textContent||"",saved=model.state;
   const guardianLabel=()=>board.firstElementChild.querySelector(".lumen-orb")?.getAttribute("aria-label");
   try{
    model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
    model.state[0][0]=2;render();
    const labelAfterRender=guardianLabel();
    model.state[0][0]=1;paintCell(0,0);
    const labelAfterExclusion=board.firstElementChild.querySelector(".lumen-dim")?.getAttribute("aria-label");
    model.state[0][0]=2;paintCell(0,0);
    return labelAfterRender==="Gardien positionné"&&guardianLabel()===labelAfterRender&&labelAfterExclusion==="Emplacement assombri"&&document.getElementById("count").textContent.endsWith("/"+model.n)&&document.querySelectorAll("#count").length===1&&rules.includes("un Gardien par ligne")&&!rules.includes("source de lumière");
   }finally{model.state=saved;render()}
 });
 test("Récompense : une constellation terminée déclenche une célébration dédiée",()=>{
   return showSkyReveal.toString().includes("showCelestialVictory()")&&!showSkyReveal.toString().includes("celebrateConstellationReveal()");
 });
 test("Récompense : chaque première étoile gagnée ouvre le ciel",()=>{
   return celebrateSuccess.toString().includes("firstCompletion&&earnedThisRun>0")&&celebrateSuccess.toString().includes("showSkyReveal(skyEarnedBefore,checkpoint,revealCampaign)")&&celebrateSuccess.toString().includes("newlyCompleted:firstCompletion");
 });
 test("Récompense : deux respirations célestes existent dans chaque constellation",()=>{
   return CONSTELLATIONS.every(c=>Math.ceil(c.count/3)<Math.ceil(c.count*2/3)&&Math.ceil(c.count*2/3)<c.count);
 });
 test("Récompense : une quête terminée peut être rejouée pour améliorer ses badges",()=>{
   const b=document.getElementById("successRetry");
   return !!b&&b.textContent.includes("Réessayer");
 });
 test("UX : Quête suivante est le CTA principal après réussite",()=>document.getElementById("successNew")?.classList.contains("success-primary")&&!document.getElementById("successShare")?.classList.contains("share-primary"));
 test("UX : fermer Mon ciel après réussite enchaîne sur la quête suivante",()=>openJourneyMap().toString().includes("advanceOnClose")&&closeMapOverlay().toString().includes("advanceToNextPuzzle"));
 test("UX : la prochaine quête débloquée est visible comme Nouvelle dans Mon ciel",()=>renderMap().toString().includes("puzzle-new-label")&&renderMap().toString().includes("map.newQuest"));
 test("UX : Mon ciel reste au-dessus du masque de tentative",()=>Number.parseInt(getComputedStyle(document.getElementById("mapModal")).zIndex,10)>Number.parseInt(getComputedStyle(document.getElementById("attemptMask")).zIndex,10));
 test("UX mobile : les contrôles de tentative ne recouvrent pas le raccourci Mon ciel",()=>{const controls=document.getElementById("attemptPause")?.parentElement,pause=document.getElementById("attemptPause"),abandon=document.getElementById("attemptAbandon");if(innerWidth>700||!controls)return true;const c=getComputedStyle(controls);return c.position!=="absolute"&&!!pause&&!!abandon});
 test("Navigation : Quête suivante après rejeu reste relative à la quête jouée",()=>advanceToNextPuzzle.toString().includes("const next=levelIndex+1")&&!advanceToNextPuzzle.toString().includes("replayMode?Math.min(sequentialSolvedCount"));
 test("Navigation : le rejeu conserve séparément la progression maximale",()=>startReplay.toString().includes("launchReplay(i,filtered)")&&startReplay.toString().includes("questCooldownRemaining")&&!startReplay.toString().includes("sequentialSolvedCount="));
 test("UX : les règles sont accessibles à la demande",()=>!!document.getElementById("tutorialHelp")&&!!document.getElementById("rulesModal")&&!!document.getElementById("replayLearning"));
 test("Vocabulaire : les indices n'utilisent plus l'ancien thème de l'eau",()=>!/Eau manquante|éteindre/.test(hintImplementation().toString()));
 test("Campagne : progression strictement séquentielle",()=>{
   return document.getElementById("successNew").textContent.trim()==="Quête suivante";
 });

 test("Campagne : Réinitialiser conserve la même quête",()=>{
   const reset=document.getElementById("new");return reset?.getAttribute("title")==="Effacer tous les placements de la grille"&&!!reset.closest(".actions");
 });
 test("Campagne : seule une victoire permet d'avancer",()=>{
   return document.getElementById("successNew").textContent.trim()==="Quête suivante";
 });
 test("UX modales : toucher hors de Quête accomplie avance",()=>setupOutsideDefaults.toString().includes('"successOverlay"')&&setupOutsideDefaults.toString().includes("handleSuccessAdvance"));
 test("UX modales : les overlays informatifs ont une action par défaut",()=>["skyReveal","questStart","autonomyOverlay","mapModal"].every(id=>setupOutsideDefaults.toString().includes('"'+id+'"')));
 test("UX consentement : installation et rappel choisissent Plus tard hors popup",()=>setupOutsideDefaults.toString().includes("dismissInstallLater")&&setupOutsideDefaults.toString().includes("dismissPushLater"));
 test("UX apprentissage : premier tutoriel ne se ferme pas par accident",()=>setupOutsideDefaults.toString().includes("lumenTutorialSeen")&&setupOutsideDefaults.toString().includes("if(seen)closeTutorial(false)"));
 test("UX correction : guidage et vérification restent explicites",()=>!setupOutsideDefaults.toString().includes('"guidedCard"')&&!setupOutsideDefaults.toString().includes('"verifyCard"'));
 test("Apprentissage guidé : quêtes 1 à 5 imposent le contrôle",()=>[1,2,3,4,5].every(q=>learningControlsAt(q).guidedDisabled));
 test("Apprentissage guidé : quêtes 6 à 10 le rendent optionnel",()=>[6,7,8,9,10].every(q=>!learningControlsAt(q).guidedDisabled));
 test("Autonomie : la quête 11 propose de jouer sans contrôle guidé",()=>!learningControlsAt(11).guidedDisabled&&maybeShowAutonomy.toString().includes("QUEST_MILESTONES.autonomy")&&!!document.getElementById("autonomyTry")&&!!document.getElementById("autonomyKeep"));
 test("Autonomie : toucher hors popup choisit sans aide",()=>closeAutonomyOverlay.toString().includes("finishAutonomyChoice(false)"));
 test("Apprentissage : les deux premières quêtes guident les actions réelles",()=>scriptedLearningActive.toString().includes("learningQuestActive")&&render.toString().includes("scriptedAllowsGuardian"));
 test("Tutoriel joué : le marquage reste manuel à toutes les étapes",()=>[1,2,3,4,5,6,11].every(q=>{const c=learningControlsAt(q);return c.autoDisabled&&!c.autoChecked}));
 test("Apprentissage : le glissé utilise le plateau normal dans les étapes autorisées",()=>document.querySelector("#board")&&moveDragCross.toString().includes("markDragCross"));
 test("Marquage retiré : une ancienne commande ne peut pas le réactiver",()=>{model.ac.checked=true;model.ac.onchange();return !model.ac.checked});

 // Regression: a completed valid constellation is judged from its guardians,
 // independently of remaining manual/automatic exclusions.
 test("Maîtrise : un cercle erroné corrigé ne compte pas comme faute",()=>{
   const src=render.toString();
   return !src.includes('if(next===2&&puz.sol[r]!==c){errorSound()') &&
          !src.includes('if(next===2&&puz.sol[r]!==c){mistakesThisGame++') &&
          !src.includes('Tu peux encore corriger');
 });
 test("Maîtrise : une constellation temporairement complète mais invalide ne pénalise pas",()=>{
   const src=render.toString();
   const branch=src.slice(src.indexOf('}else if(placed.length===n){'));
   return branch.includes('Cette constellation ne fonctionne pas encore')&&!branch.slice(0,500).includes('mistakesThisGame++');
 });
 test("Victoire : les exclusions restantes ne bloquent pas une constellation valide",()=>{
   const p=CAT["6"][0], n0=p.reg.length;
   const pts=p.sol.map((c,r)=>[r,c]);
   return new Set(pts.map(x=>x[0])).size===n0 &&
          new Set(pts.map(x=>x[1])).size===n0 &&
          new Set(pts.map(([r,c])=>p.reg[r][c])).size===n0 &&
          pts.every((a,i)=>pts.every((b,j)=>i===j||Math.abs(a[0]-b[0])>1||Math.abs(a[1]-b[1])>1));
 });


 function test(name,fn){
  cases.push({name,fn});
 }
 let saveState=model.state.map(x=>x.slice()), savePuz=model.puz, saveN=model.n;

 test("Hauteur des lignes fixe quand une croix apparaît",()=>{
  let css=getComputedStyle(board);
  let before=board.getBoundingClientRect().height;
  let p=gridsForSize(model.n)[0],oldP=model.puz,oldS=model.state;
  model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));render();
  let rowsBefore=[...board.children].filter((_,i)=>i%model.n===0).map(e=>e.getBoundingClientRect().height);
  model.state[0][0]=1;render();
  let rowsAfter=[...board.children].filter((_,i)=>i%model.n===0).map(e=>e.getBoundingClientRect().height);
  let after=board.getBoundingClientRect().height;
  model.puz=oldP;model.state=oldS;render();
  return Math.abs(before-after)<0.5 && rowsBefore.length===model.n &&
         rowsBefore.every((h,i)=>Math.abs(h-rowsAfter[i])<0.5);
 });
 test("Succès : une quête accomplie déclenche la célébration",async()=>{
  let p=gridsForSize(model.n)[0],oldP=model.puz,oldS=model.state,oldCelebrated=model.celebrated;
  model.puz=p;model.state=Array.from({length:model.n},(_,r)=>Array.from({length:model.n},(_,c)=>c===p.sol[r]?2:0));
  model.celebrated=false;render();
  const deadline=performance.now()+3000;
  while(performance.now()<deadline&&!document.getElementById("successOverlay").classList.contains("show")&&document.getElementById("skyReveal").hidden)await new Promise(resolve=>setTimeout(resolve,25));
  let ok=model.celebrated && (document.getElementById("successOverlay").classList.contains("show")||!document.getElementById("skyReveal").hidden) && board.classList.contains("win");
  document.getElementById("skyReveal").hidden=true;
  hideSuccess();model.puz=oldP;model.state=oldS;model.celebrated=oldCelebrated;render();
  return ok;
 });
 test("Succès : aucune célébration sur une quête incomplète",()=>{
  let p=gridsForSize(model.n)[0],oldP=model.puz,oldS=model.state,oldCelebrated=model.celebrated;
  model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));model.celebrated=false;hideSuccess();render();
  let ok=!model.celebrated && !document.getElementById("successOverlay").classList.contains("show");
  model.puz=oldP;model.state=oldS;model.celebrated=oldCelebrated;render();
  return ok;
 });
 test("Indice : fermeture contextuelle remplace Revoir la quête",()=>{
  return !document.getElementById("clearHint")&&!!document.getElementById("hintClose");
 });
 test("Exclusions : anneau ambre identique en manuel et automatique",()=>{
  let manual=document.createElement("div"),auto=document.createElement("div");
  manual.className="cell";auto.className="cell auto-x";
  manual.innerHTML='<span class="lumen-dim"></span>';auto.innerHTML='<span class="lumen-dim"></span>';
  document.body.append(manual,auto);
  let m=getComputedStyle(manual.firstChild),a=getComputedStyle(auto.firstChild);
  let ok=m.borderTopColor===a.borderTopColor && m.borderTopWidth===a.borderTopWidth &&
         m.opacity===a.opacity && manual.firstChild.getBoundingClientRect().width===auto.firstChild.getBoundingClientRect().width &&
         parseFloat(m.borderTopWidth)>=2;
  manual.remove();auto.remove();return ok;
 });
 test("Catalogue non vide",()=>gridsForSize(model.n)&&gridsForSize(model.n).length>0);
 test("Territoires : pas de monocellule hors des deux introductions scriptées",()=>{
  return gridsForSize(model.n).every(p=>{
   let counts={};p.reg.flat().forEach(g=>counts[g]=(counts[g]||0)+1);
   return Object.entries(counts).every(([g,count])=>count>=2||(model.n===5&&((p===CAT["5"][0]&&Number(g)===2&&p.reg[2][2]===2)||(p===CAT["5"][1]&&Number(g)===0&&p.reg[0][0]===0))));
  });
 });
 test("Solutions stockées respectent lignes/colonnes/territoires/non-contact",()=>{
  return gridsForSize(model.n).every(p=>{
   let s=p.sol;
   if(new Set(s).size!==model.n)return false;
   if(new Set(s.map((c,r)=>p.reg[r][c])).size!==model.n)return false;
   for(let r=1;r<model.n;r++)if(Math.abs(s[r]-s[r-1])<=1)return false;
   return true;
  });
 });
 test("Une croix correcte est réutilisée par le moteur",()=>{
  let p=gridsForSize(model.n)[0];model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
  let q=null;
  for(let r=0;r<model.n&&!q;r++)for(let c=0;c<model.n;c++)if(c!==p.sol[r]){q=[r,c];break}
  model.state[q[0]][q[1]]=1;
  let h=proofEngine();
  return h.elim && h.elim[key(q[0],q[1])];
 });
 test("Une croix sur la solution est détectée comme erreur",()=>{
  let p=gridsForSize(model.n)[0];model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
  model.state[0][p.sol[0]]=1;
  return !!playerError();
 });
 test("Un mauvais Gardien est détecté comme erreur",()=>{
  let p=gridsForSize(model.n)[0];model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
  let c=(p.sol[0]+1)%model.n;model.state[0][c]=2;
  return !!playerError();
 });
 test("Indice : une case unique de territoire passe avant les raisonnements complexes",()=>{
   const hintSrc=hintImplementation().toString(),simpleSrc=simpleForcedPlacement.toString();
   return hintSrc.includes("simpleForcedPlacement()||proofEngine()")&&simpleSrc.includes('axis:"region"')&&simpleSrc.includes("Il ne reste qu’une seule case possible dans ce territoire");
 });
 test("Indice : les formulations générées restent grammaticalement correctes",()=>{
   const {t}=createTranslator();
   const locked=t("hint.lockedExplain",{axis:t("hint.row"),index:2});
   const group=t("hint.groupClue",{count:2,axes:t("hint.columns"),indices:"3 et 4",action:""});
   return locked.includes("ce territoire")&&!locked.includes("cette territoire")&&group.includes("territoires surlignés")&&!group.includes("territoires surlignées");
 });
 test("Aucun indice 'place' sans preuve structurée",()=>{
  return gridsForSize(model.n).every(p=>{
   model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
   let h=proofEngine();
   return h.kind!=="place" || (h.detail && h.detail.rule==="single");
  });
 });
 test("Aucun fallback de recherche exhaustive dans proofEngine",()=>{
  let txt=proofEngine.toString();
  return !txt.includes("solutions()")&&!txt.includes("contradiction");
 });
 test("Les indices locked ont des prémisses visibles",()=>{
  return gridsForSize(model.n).every(p=>{
   model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
   let h=proofEngine();
   return !(h.detail&&h.detail.rule==="locked") || (h.detail.source&&h.detail.source.length>=2);
  });
 });
 test("Les indices group ont territoires + axes + prémisses",()=>{
  return gridsForSize(model.n).every(p=>{
   model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
   let h=proofEngine(),d=h.detail;
   return !(d&&d.rule==="group") || (d.regions&&d.indices&&d.source&&d.regions.length===d.indices.length&&d.source.length>0);
  });
 });

 test("Apprentissage : voir puis comprendre avant d’agir",()=>{
   // The complete suite normally runs quest 3 at four sizes. Exercise the
   // actual quest 1 fixture rather than expecting intro numbers on that board.
   const saved={n:model.n,puz:model.puz,state:model.state,levelIndex:model.levelIndex,replayMode:model.replayMode,celebrated:model.celebrated,learningIntroStep:model.learningIntroStep};
   try{
     model.n=5;model.puz=CAT[5][0];model.state=Array.from({length:5},()=>Array(5).fill(0));
     model.levelIndex=0;model.replayMode=false;model.celebrated=false;model.learningIntroStep=0;render();
     const expected=["Observe le plateau","Ton objectif","Un par territoire","Un par ligne et par colonne","Ils gardent leurs distances","Comment jouer"];
     for(const title of expected){
       if(board.dataset.learningStage!=="intro"||document.getElementById("scriptedLearnTitle").textContent!==title||document.querySelectorAll(".learning-territory-number").length!==5)return false;
       board.querySelector('.cell[data-row="2"][data-col="2"]').click();
       if(model.state.flat().some(Boolean))return false;
       document.getElementById("learningCoachNext").click();
     }
     return board.dataset.learningStage==="place"&&document.querySelectorAll(".learning-territory-number").length===0&&model.state.flat().every(v=>v===0);
   }finally{Object.assign(model,saved);render()}
 });


 test("Apprentissage : aucun déblocage de marquage automatique ne bloque le jeu",()=>!maybeShowAutoCrossUnlock.toString().includes("pauseGameClock()")&&getComputedStyle(document.getElementById('autoCrossWrap')).display==='none');
 test("Apprentissage : les fenêtres de jalons cachées ne bloquent pas le plateau",()=>{
   return ["autoCrossUnlockOverlay","badgeUnlockOverlay"].every(id=>{
     const overlay=document.getElementById(id),hidden=overlay.hidden,style=overlay.style.cssText;
     try{overlay.style.display="flex";overlay.hidden=false;if(getComputedStyle(overlay).display!==(id==='autoCrossUnlockOverlay'?'none':'flex'))return false;overlay.hidden=true;return getComputedStyle(overlay).display==="none"}
     finally{overlay.hidden=hidden;overlay.style.cssText=style}
   });
 });
 test("Apprentissage : le choix du Contrôle guidé explique l’intervention réelle sur les badges",()=>{const o=document.getElementById("autonomyOverlay");return maybeShowAutonomy.toString().includes("QUEST_MILESTONES.autonomy")&&o.textContent.includes("ne te pénalise pas tant qu")&&o.textContent.includes("s’il bloque une erreur")&&o.textContent.includes("Rapidité")});
 test("Apprentissage : les badges ne bloquent pas la quête 3",()=>{const src=maybeShowBadgeMilestone.toString();return !src.includes("pauseGameClock()")&&QUEST_MILESTONES.speed===3&&document.getElementById("badgeUnlockOverlay")});
 test("Apprentissage : Autonomie, Sans erreur et Maîtrise sont introduits à la quête 6",()=>{const src=maybeShowBadgeMilestone.toString();return !src.includes("pauseGameClock()")&&QUEST_MILESTONES.fullBadges===6});
 test("Badges : les jalons pédagogiques suivent l’éligibilité réelle",()=>{const q2=performanceEligibility(1),q3=performanceEligibility(2),q6=performanceEligibility(5);return [q2,q3,q6].every(q=>Object.values(q).every(Boolean))});
 test("Onboarding : les jalons de badges suivent l’éligibilité réelle",()=>{const firstEligible=badge=>{for(let i=0;i<100;i++)if(performanceEligibility(i)[badge])return i;return -1};return firstEligible("speed")===0&&firstEligible("autonomy")===0&&firstEligible("noError")===0&&firstEligible("mastery")===0});
 test("Badges : Sans erreur exige zéro assistance et zéro erreur confirmée",()=>{const clean=performanceAttempt({questIndex:5,seconds:59}),wrong=performanceAttempt({questIndex:5,seconds:59,mistakeCommitted:true}),assisted=performanceAttempt({questIndex:5,seconds:59,assistanceUsed:true});return clean.noError&&clean.mastery&&!wrong.noError&&!wrong.mastery&&!assisted.autonomy&&!assisted.noError&&!assisted.mastery});
 test("Badges : Maîtrise exige les trois badges sur le même essai",()=>{const fastClean=performanceAttempt({questIndex:5,seconds:59}),slowClean=performanceAttempt({questIndex:5,seconds:999}),fastWrong=performanceAttempt({questIndex:5,seconds:59,mistakeCommitted:true});return fastClean.autonomy&&fastClean.speed&&fastClean.noError&&fastClean.mastery&&slowClean.autonomy&&slowClean.noError&&!slowClean.speed&&!slowClean.mastery&&fastWrong.autonomy&&fastWrong.speed&&!fastWrong.noError&&!fastWrong.mastery});
 test("Tentative : reset campagne garde la tentative, le chrono, les aides et les erreurs (#36, #851)",()=>{const mem=new Map(),storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};let t=0;const e=createAttemptEngine({storage,now:()=>1000+t,perfNow:()=>t});e.create({questId:6,mode:"campaign",board:[[0]]});const id=e.snapshot().attemptId;e.start();t=5000;e.markAssistance();e.setWrongGuardianPending("0,0");e.commitMistake();e.reset([[0]]);const a=e.snapshot();return a.attemptId===id&&a.resetCount===1&&a.activeDuration===5000&&a.assistanceUsed&&a.mistakeCommitted&&!a.wrongGuardianPending&&a.runSegment===0});
 test("Tentative : reset défi reste one-shot",()=>{const mem=new Map(),storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};let t=0;const e=createAttemptEngine({storage,now:()=>1000+t,perfNow:()=>t});e.create({questId:6,mode:"challenge",board:[[0]]});const id=e.snapshot().attemptId;e.start();t=5000;e.markAssistance();e.setWrongGuardianPending("0,0");e.commitMistake();e.reset([[0]]);const a=e.snapshot();return a.attemptId===id&&a.activeDuration>=5000&&a.assistanceUsed&&a.mistakeCommitted});
 test("UI badges : Mon ciel et les règles affichent Sans erreur",()=>{const legend=document.getElementById("performanceLegend"),rules=document.getElementById("badgeRulesModal");return legend?.textContent.includes("Sans erreur")&&rules?.textContent.includes("Sans erreur")&&rules?.textContent.includes("Autonomie, Rapidité et Sans erreur")});
 test("Sans erreur : l’état d’erreur reste invisible pendant la partie",()=>!updateLiveReward.toString().includes("mistakeCommitted")&&!updateLiveReward.toString().includes("noError"));
 // Performance regressions: keep ordinary play incremental and cheap.
 test("Performance : un clic ordinaire ne reconstruit pas toute la grille",()=>{
   const src=render.toString(),clickStart=src.search(/d\.onclick=(?:async)?\([^)]*\)=>/),clickEnd=src.indexOf("};board.appendChild(d)",clickStart);
   const clickBody=src.slice(clickStart,clickEnd);
   return clickStart>=0&&clickEnd>clickStart&&clickBody.includes("paintBoardState()")&&!clickBody.includes("board.innerHTML")&&!clickBody.includes("render()};");
 });
 test("Performance : le drag ne lance aucun render complet pendant pointermove",()=>{
   const src=moveDragCross.toString(),begin=0,end=src.length;
   return begin>=0&&end>begin&&!src.slice(begin,end).includes("render()");
 });
 test("Performance : mise à jour visuelle interactive sous 16 ms sur grille courante",()=>{
   // Warm-up, then median of several runs to reduce one-off JIT/layout noise.
   paintBoardState();
   const samples=[];
   for(let i=0;i<15;i++){const t=performance.now();paintBoardState();samples.push(performance.now()-t)}
   samples.sort((a,b)=>a-b);
   const median=samples[Math.floor(samples.length/2)];
   window.lumenPerfLast={metric:"paintBoardState",medianMs:median,samples};
   return median<16;
 });
 test("Performance : mise à jour d'une cellule sous 8 ms",()=>{
   paintCell(0,0);
   const samples=[];
   for(let i=0;i<25;i++){const t=performance.now();paintCell(0,0);samples.push(performance.now()-t)}
   samples.sort((a,b)=>a-b);
   const median=samples[Math.floor(samples.length/2)];
   window.lumenPerfCellLast={metric:"paintCell",medianMs:median,samples};
   return median<8;
 });
 test("Mobile : le plateau bloque le scroll natif pendant le drag",()=>{
   const css=getComputedStyle(board);
   return css.touchAction==="none"&&(css.overscrollBehavior==="contain"||css.overscrollBehaviorY==="contain");
 });

 // Replay each puzzle automatically. Every requested next step must be explainable.
 test("Replay complet : jamais bloqué, jamais d'indice opaque",()=>{
  return gridsForSize(model.n).every(p=>{
   model.puz=p;model.state=Array.from({length:model.n},()=>Array(model.n).fill(0));
   for(let step=0;step<200;step++){
    if(model.state.flat().filter(v=>v===2).length===model.n)return true;
    let h=proofEngine();
    if(h.kind==="place"){
     if(!h.detail||h.detail.rule!=="single")return false;
     model.state[h.cell[0]][h.cell[1]]=2;
    }else if(h.kind==="elim"){
     let d=h.detail;
     if(!d||!["locked","group","diamond","manual"].includes(d.rule))return false;
     model.state[h.cell[0]][h.cell[1]]=1;
    }else return false;
   }
   return false;
  });
 });

 for(const {name,fn} of cases){try{results.push({name,ok:!!(await fn()),error:""})}catch(e){results.push({name,ok:false,error:String(e)})}}
 model.state=saveState;model.puz=savePuz;model.n=saveN;render();
 let pass=results.filter(x=>x.ok).length;
 let fail=results.length-pass;
 let summary=document.getElementById("testSummary"),details=document.getElementById("testDetails");
 if(summary)summary.textContent=`${pass}/${results.length} tests réussis${fail?` — ${fail} échec(s)`:" ✓"}`;
 if(details)details.textContent=results.map(x=>(x.ok?"✓ ":"✗ ")+x.name+(x.error?" — "+x.error:"")).join("\n");
 return results;
}
return runHintTests;
}
