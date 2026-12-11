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
// #1175: chapter transition. Deep and aquatic, never a beep: every sound goes through one
// bus (a low-pass filter and a long generated reverberation, as heard under water), has a
// slow attack and a bending pitch. Each constellation is a drop falling in the water, the
// complete sky a deep wave with a warm chord, the abyss a slow descent with rising bubbles.
// Triangle waves keep the low notes audible on a phone speaker.
let chapterBus=null,chapterNoise=null;
function chapterOut(a){if(chapterBus&&chapterBus.context===a)return chapterBus.input;const input=a.createBiquadFilter(),dry=a.createGain(),wet=a.createGain(),room=a.createConvolver(),n=Math.floor(a.sampleRate*2.6),ir=a.createBuffer(2,n,a.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let low=0;for(let k=0;k<n;k++){low+=(Math.random()*2-1-low)*.18;d[k]=low*Math.pow(1-k/n,2.4)}}input.type="lowpass";input.frequency.value=2400;input.Q.value=.3;room.buffer=ir;dry.gain.value=.75;wet.gain.value=.9;input.connect(dry);input.connect(room);room.connect(wet);dry.connect(a.destination);wet.connect(a.destination);chapterBus={context:a,input};return input}
function deep(from,to,dur,vol,delay=0,attack=.05,type="sine"){const a=audioContext();if(!a)return;try{const t=a.currentTime+delay,o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+Math.min(dur,Math.max(.05,attack*2.5)));g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(chapterOut(a));o.start(t);o.stop(t+dur+.05)}catch(e){}}
function wash(dur,vol,delay=0,from=300,peak=900,q=.7){const a=audioContext();if(!a)return;try{if(!chapterNoise||chapterNoise.sampleRate!==a.sampleRate){chapterNoise=a.createBuffer(1,a.sampleRate*2,a.sampleRate);const d=chapterNoise.getChannelData(0);for(let k=0;k<d.length;k++)d[k]=Math.random()*2-1}const t=a.currentTime+delay,src=a.createBufferSource(),flt=a.createBiquadFilter(),g=a.createGain();src.buffer=chapterNoise;src.loop=true;flt.type="lowpass";flt.Q.value=q;flt.frequency.setValueAtTime(from,t);flt.frequency.exponentialRampToValueAtTime(peak,t+dur*.4);flt.frequency.exponentialRampToValueAtTime(from,t+dur);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+dur*.4);g.gain.exponentialRampToValueAtTime(.0001,t+dur);src.connect(flt);flt.connect(g);g.connect(chapterOut(a));src.start(t,Math.random());src.stop(t+dur+.05)}catch(e){}}
// A drop: the pitch falls into the note, then rings in the room.
function drop(note,vol,delay=0){deep(note*1.9,note,.9,vol,delay,.012,"sine");deep(note*.5,note*.5,1.1,vol*.8,delay+.01,.03,"triangle")}
// A bubble: a short rising blip, very soft.
function bubble(freq,vol,delay=0){deep(freq,freq*2.1,.16,vol,delay,.02,"sine")}
const CHAPTER_NOTES=[196,220,262,294,330,392,440];
// #1265: chapters III to X keep the same room and the same cues, each with a voice of
// its own. A voice is a scale, a wave, an attack and a ring; `gain` evens out the
// loudness of the richer waves, `bend` makes the note slide into place, `partial` adds
// the overtone of a bell, `air` replaces the note with a breath. An unknown voice or
// none plays the sounds of #1175, unchanged.
const CHAPTER_VOICES={
 kazoo:{type:"sawtooth",gain:.42,bend:1.14,attack:.02,ring:.42,notes:[262,294,330,392,440,523,587]},
 strings:{type:"triangle",gain:1,bend:1,attack:.16,ring:1.7,notes:[196,247,294,330,392,494,587]},
 bronze:{type:"sine",gain:1.1,bend:1,attack:.008,ring:2.6,partial:2.76,notes:[131,165,196,247,262,330,392]},
 projector:{type:"square",gain:.3,bend:1,attack:.004,ring:.13,notes:[220,262,330,349,392,440,523]},
 wind:{type:"sine",gain:.8,bend:.94,attack:.3,ring:1.5,air:true,notes:[294,330,392,440,494,587,659]},
 clock:{type:"sine",gain:.9,bend:1,attack:.003,ring:.1,notes:[880,1175,880,1175,880,1175,1319]},
 musicbox:{type:"sine",gain:.8,bend:1,attack:.004,ring:1.2,partial:4,notes:[523,659,784,880,1047,1319,1568]},
 choir:{type:"triangle",gain:.9,bend:1,attack:.4,ring:3,fifth:true,notes:[196,262,330,392,494,523,659]}};
function voiced(v,note,vol,delay=0){const level=vol*v.gain;
 if(v.air)wash(v.ring,level*1.4,delay,note,note*2.4,9);
 deep(note*v.bend,note,v.ring,v.air?level*.45:level,delay,v.attack,v.type);
 if(v.partial)deep(note*v.partial,note*v.partial,v.ring*.5,level*.28,delay,v.attack,"sine");
 if(v.fifth)deep(note*1.5,note*1.5,v.ring,level*.5,delay+.04,v.attack*1.2,"sine")}
function chapterOpeningSound(stars=6,voice){const v=CHAPTER_VOICES[voice];if(v){deep(98,98,3.4,.05,0,1.2,"triangle");const n=Math.max(2,Math.min(6,Math.round(stars/2)));for(let i=0;i<n;i++)voiced(v,v.notes[(i*3)%v.notes.length],.05,.35+i*(2/n));return}deep(98,98,3.4,.07,0,1.2,"triangle");deep(147,147,3.2,.045,.2,1.4,"triangle");wash(3,.03,0,180,520);const n=Math.max(2,Math.min(6,Math.round(stars/2)));for(let i=0;i<n;i++)drop(CHAPTER_NOTES[(i*3)%CHAPTER_NOTES.length],.045,.35+i*(2/n))}
function chapterPopSound(rank=0,count=1,voice){const lift=count>1?rank/(count-1):0;const v=CHAPTER_VOICES[voice];if(v){voiced(v,v.notes[(rank*5+(rank>>3))%v.notes.length],.03+.02*lift);return}if(rank%2)bubble(300+((rank*131)%260),.014+.008*lift);else drop(CHAPTER_NOTES[(rank*5+(rank>>3))%CHAPTER_NOTES.length],.034+.02*lift)}
function chapterCompleteSound(voice){const v=CHAPTER_VOICES[voice];if(v){wash(4.2,.05,0,160,1100);deep(82,41,2.6,.1,.05,.12,"triangle");[0,2,4,6].forEach((k,i)=>voiced(v,v.notes[k],.05,.15+i*.14));for(let i=0;i<5;i++)voiced(v,v.notes[(i*2)%v.notes.length]*2,.02,1+i*.3);return}wash(4.2,.085,0,160,1100);deep(82,41,2.6,.12,.05,.12,"triangle");[131,196,262,330,392].forEach((f,i)=>deep(f,f,4.2,.05,.15+i*.12,.55,"triangle"));for(let i=0;i<7;i++)drop(CHAPTER_NOTES[(i*2)%CHAPTER_NOTES.length]*2,.022,1+i*.23)}
function chapterAbyssSound(voice){const v=CHAPTER_VOICES[voice];if(v){deep(131,65,4,.08,0,.9,"triangle");wash(4,.04,0,120,420,1.1);[0,3,5].forEach((k,i)=>voiced(v,v.notes[k]/2,.04,.7+i*.8));return}deep(131,49,4,.1,0,.9,"triangle");deep(196,98,3.6,.05,.3,1.1,"sine");wash(4,.06,0,120,420,1.1);for(let i=0;i<9;i++)bubble(240+((i*173)%330),.02,.9+i*.27+((i*37)%7)*.02)}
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
