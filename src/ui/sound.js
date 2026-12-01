export function createSound({label=enabled=>enabled?"Couper les sons":"Activer les sons",onChange=()=>{}}={}){
let soundEnabled=localStorage.getItem("lumenSound")!=="off",audioCtx=null;
function audioContext(){if(!soundEnabled)return null;try{if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();return audioCtx}catch(e){return null}}
function tone(freq,dur=.09,vol=.035,delay=0,type="sine"){const a=audioContext();if(!a)return;const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+dur+.03)}
function guardianSound(q){tone(390+q*52,.1,.07);tone(780+q*34,.07,.025,.035)}
function errorSound(){tone(145,.16,.09,0,"triangle")}
function halfSound(){tone(560,.16,.08);tone(740,.22,.085,.11)}
function victorySound(){tone(392,.18,.06);tone(523,.26,.08,.08);tone(659,.32,.085,.18);tone(784,.42,.09,.3);tone(1047,.58,.075,.43)}
function starArrivalSound(){tone(988,.28,.085);tone(1318,.42,.07,.08)}
function constellationSound(){[523,659,784,1047].forEach((f,i)=>tone(f,.62,.105,i*.13))}
// #959: the SVG icon follows the state through CSS; no emoji, same colour as the other header icons.
// #1115 lot 7: the V1 header button is gone; the V2 bar and Mon espace read enabled() and
// call toggle(). onChange lets the shell refresh its own controls.
function updateSoundToggle(){const b=document.getElementById("soundToggle");if(b){b.dataset.sound=soundEnabled?"on":"off";b.setAttribute("aria-pressed",String(soundEnabled));b.setAttribute("aria-label",label(soundEnabled))}onChange(soundEnabled)}
function toggle(){soundEnabled=!soundEnabled;localStorage.setItem("lumenSound",soundEnabled?"on":"off");updateSoundToggle();if(soundEnabled){tone(660,.1,.075);tone(880,.16,.065,.08)}}
const soundToggle=document.getElementById("soundToggle");if(soundToggle){updateSoundToggle();soundToggle.onclick=toggle}
document.addEventListener("pointerdown",()=>{if(soundEnabled)audioContext()},{once:true});

function setSoundEnabled(value){soundEnabled=value}
return {audioContext,tone,guardianSound,errorSound,halfSound,victorySound,starArrivalSound,constellationSound,updateSoundToggle,setSoundEnabled,toggle,enabled:()=>soundEnabled};
}
