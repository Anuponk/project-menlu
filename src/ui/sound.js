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
// #1175: chapter transition. A burst of filtered noise is the crackle of a firework; each
// constellation gets a soft one with a bell note, the complete sky a real bouquet (rise,
// low thump, falling sparks), the water a slow deep swell.
let noiseBuffer=null;
function crackle(dur=.12,vol=.03,delay=0,freq=4200,q=1.2){const a=audioContext();if(!a)return;try{if(!noiseBuffer){noiseBuffer=a.createBuffer(1,a.sampleRate,a.sampleRate);const d=noiseBuffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}const t=a.currentTime+delay,s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=noiseBuffer;f.type="bandpass";f.frequency.setValueAtTime(freq,t);f.Q.value=q;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(f);f.connect(g);g.connect(a.destination);s.start(t,Math.random()*.5,dur+.05)}catch(e){}}
function glide(from,to,dur,vol,delay=0,type="sine"){const a=audioContext();if(!a)return;const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+dur);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+Math.min(.06,dur/3));g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+dur+.03)}
const CHAPTER_NOTES=[523,587,659,784,880,1047,1175,1319,1568];
function chapterOpeningSound(stars=6){const n=Math.max(1,Math.min(12,stars));for(let i=0;i<n;i++)tone(CHAPTER_NOTES[(i*2)%CHAPTER_NOTES.length],.3,.04,.15+i*(2.1/n))}
function chapterPopSound(rank=0,count=1){const note=CHAPTER_NOTES[(rank*5+(rank>>2))%CHAPTER_NOTES.length],lift=count>1?rank/(count-1):0;crackle(.09,.016+.01*lift,0,3200+((rank*977)%2600),1.4);tone(note,.34,.022+.012*lift,.03);if(rank%3===0)tone(note*2,.2,.01,.09)}
function chapterCompleteSound(){glide(320,1250,.42,.03);glide(150,42,.75,.11,.42);crackle(.5,.07,.42,900,.5);for(let i=0;i<16;i++)crackle(.07,.03*(1-i/20),.6+i*.085+((i*37)%11)*.006,2600+((i*613)%3400),2);[523,659,784,1047,1319].forEach((f,i)=>tone(f,1.3,.05,.5+i*.07))}
function chapterAbyssSound(){glide(196,65,2.8,.07,0,"triangle");glide(98,49,3.2,.06,.2);crackle(1.6,.012,.1,420,.6);tone(1568,.9,.018,1.2);tone(1175,1.1,.016,1.7)}
// #959: the SVG icon follows the state through CSS; no emoji, same colour as the other header icons.
// #1115 lot 7: the V1 header button is gone; the V2 bar and Mon espace read enabled() and
// call toggle(). onChange lets the shell refresh its own controls.
function updateSoundToggle(){const b=document.getElementById("soundToggle");if(b){b.dataset.sound=soundEnabled?"on":"off";b.setAttribute("aria-pressed",String(soundEnabled));b.setAttribute("aria-label",label(soundEnabled))}onChange(soundEnabled)}
function toggle(){soundEnabled=!soundEnabled;localStorage.setItem("lumenSound",soundEnabled?"on":"off");updateSoundToggle();if(soundEnabled){tone(660,.1,.075);tone(880,.16,.065,.08)}}
const soundToggle=document.getElementById("soundToggle");if(soundToggle){updateSoundToggle();soundToggle.onclick=toggle}
document.addEventListener("pointerdown",()=>{if(soundEnabled)audioContext()},{once:true});

function setSoundEnabled(value){soundEnabled=value}
return {audioContext,tone,guardianSound,errorSound,halfSound,victorySound,starArrivalSound,constellationSound,chapterOpeningSound,chapterPopSound,chapterCompleteSound,chapterAbyssSound,updateSoundToggle,setSoundEnabled,toggle,enabled:()=>soundEnabled};
}
