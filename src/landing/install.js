import {installationChannel,PLAY_STORE_URL} from '../ui/install-request.js';
import {mountPublicPage} from './acquisition.js';
import {playCallout} from './play-callout.js';

// #1507: on Android, Google Play is the only proposed way to play.
const channel=installationChannel(window);
const install=document.querySelector('.hero .install');
const installLink=install.querySelector('.install-mobile');
const webLink=document.querySelector('.hero .cta .play');
const {playLabel:label,playTitle:title}=installLink.dataset;
const route=mountPublicPage(document,window,'discovery',{label});
const callout=href=>playCallout(document,{title,label,href,locale:document.documentElement.lang});

if(channel==='installed'){
 install.hidden=true;
}else if(channel==='play'){
 webLink.parentElement.replaceWith(callout(route.store));
 install.hidden=true;
 document.documentElement.classList.add('play-install');
}else if(channel==='android-pwa'){
 // An installed web version keeps its own game; Google Play stays proposed next to it.
 installLink.replaceWith(callout(PLAY_STORE_URL));
 webLink.href='/';
 webLink.textContent=webLink.dataset.webLabel;
 document.documentElement.classList.add('play-install');
}
