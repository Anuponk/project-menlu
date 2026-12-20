import {installationChannel,PLAY_STORE_URL} from '../ui/install-request.js';

const channel=installationChannel(window);
const install=document.querySelector('.hero .install');
const installLink=install.querySelector('.install-mobile');
const webLink=document.querySelector('.hero .cta .play');

if(channel==='installed'){
 install.hidden=true;
}else if(channel==='play'||channel==='android-pwa'){
 installLink.href=PLAY_STORE_URL;
 const badge=document.createElement('img');
 badge.src=`/src/landing/google-play-${document.documentElement.lang}.png`;
 badge.alt=installLink.dataset.playLabel;
 badge.width=194;
 badge.height=75;
 installLink.replaceChildren(badge);
 installLink.classList.replace('install-mobile','google-play-badge');
 webLink.textContent=webLink.dataset.webLabel;
 if(channel==='play'){
  webLink.classList.replace('play','install-mobile');
  webLink.parentElement.before(install);
 }
 document.documentElement.classList.add('play-install');
}
