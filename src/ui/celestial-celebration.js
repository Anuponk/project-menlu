// Presentation only: no timers/callbacks may validate a win or grant anything.
export function createCelestialCelebration(document){
 let cleanup=()=>{};
 function clear(){cleanup();cleanup=()=>{};const host=document.getElementById('skyReveal');if(!host)return;delete host.dataset.celestial;delete host.dataset.gesture;delete host.dataset.fresco;host.removeAttribute('aria-describedby');host.classList.remove('celestial-still','mastery-prelude-playing');host.querySelectorAll('[data-celestial-extra]').forEach(e=>e.remove())}
 // #1265: `gesture` (end of a constellation) and `fresco` (end of an adventure) name a
 // variant of the same reveal, played by the style sheet alone. Without them, or with
 // a name the style sheet does not know, the reveal is the one of chapters I and II.
 function show({kind,title,copy,summary,art,primary,secondary,review,share,gesture=null,fresco=null}){
  clear();const host=document.getElementById('skyReveal'),card=host?.querySelector('.sky-reveal-card');
  if(!card)return false;
  const originals=['skyRevealResults','skyRevealContinue','skyRevealTime','skyRevealRewards','skyRevealFeedback','skyRevealChallengeReason','skyRevealNext','skyRevealSky','skyRevealRetry','skyRevealShare'].map(id=>{const e=document.getElementById(id);return {e,hidden:e.hidden,disabled:e.disabled,text:e.tagName==='BUTTON'?e.textContent:null,click:e.onclick}});
  const restore=()=>originals.forEach(({e,hidden,disabled,text,click})=>{e.hidden=hidden;e.disabled=disabled;if(text!==null)e.textContent=text;e.onclick=click});
  cleanup=restore;
  host.dataset.celestial=kind;if(gesture&&kind==='constellation')host.dataset.gesture=gesture;if(fresco&&kind!=='constellation')host.dataset.fresco=fresco;host.setAttribute('aria-labelledby','skyRevealTitle');host.setAttribute('aria-describedby','skyRevealName celestialSummary');
  document.getElementById('skyRevealKicker').textContent=kind==='adventure-mastery'?'UNE AVENTURE MAÎTRISÉE':kind==='constellation'?'UNE CONSTELLATION RÉVEILLÉE':'UN CIEL RALLUMÉ';
  document.getElementById('skyRevealTitle').textContent=title;
  document.getElementById('skyRevealName').textContent=copy;
  const canvas=document.getElementById('skyRevealCanvas');canvas.innerHTML=art;
  // Normalize only the decorative reveal dash, never the source coordinates.
  canvas.querySelectorAll('.sky-line').forEach(line=>line.setAttribute('pathLength','1'));
  const recap=document.createElement('p');recap.id='celestialSummary';recap.dataset.celestialExtra='';recap.className='celestial-summary';recap.textContent=summary;canvas.after(recap);
  document.getElementById('skyRevealResults').hidden=false;document.getElementById('skyRevealContinue').hidden=true;
  document.getElementById('skyRevealFeedback').hidden=true;
  const bind=(id,action)=>{const b=document.getElementById(id);b.hidden=!action;b.disabled=!!action?.disabled;b.classList.toggle('remarkable',!!action?.remarkable);if(action){b.textContent=action.label;b.onclick=action.run}};
  bind('skyRevealNext',primary);bind('skyRevealSky',secondary);bind('skyRevealRetry',review);bind('skyRevealShare',share);
  // #705: explain a challenge only where one is offered; restore() puts it back.
  if(!share)document.getElementById('skyRevealChallengeReason').hidden=true;
  const key=e=>{if(e.key==='Tab'){const buttons=[...card.querySelectorAll('button')].filter(b=>!b.hidden&&!b.disabled&&b.getClientRects().length);const i=buttons.indexOf(document.activeElement);e.preventDefault();buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus()}};
  host.addEventListener('keydown',key);cleanup=()=>{host.removeEventListener('keydown',key);restore()};
  return true;
 }
 return {show,clear};
}
