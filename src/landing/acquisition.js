// #1507: every public page notes the first arrival, and on an Android phone its first « play »
// button becomes the Google Play badge, the others lead there too, never to the web game.
import { pageRoute } from '../acquisition/smart-link.js';
import { playCallout } from './play-callout.js';

const LOCALES = ['fr', 'en', 'es'];

export function mountPublicPage(doc, win, entry, { label = '', title = '' } = {}) {
  const locale = LOCALES.includes(doc.documentElement.lang) ? doc.documentElement.lang : 'fr';
  const route = pageRoute({ win, entry, locale });
  if (route.device !== 'android') return route;
  let badge = !title;
  for (const link of doc.querySelectorAll('a.play')) {
    const target = new URL(link.href, win.location.href);
    if (target.origin !== win.location.origin || target.pathname !== '/') continue;
    link.href = route.store;
    if (label) link.textContent = label;
    if (badge) continue;
    badge = true;
    (link.closest('.cta') ?? link).replaceWith(playCallout(doc, { title, label, locale, href: route.store }));
  }
  for (const link of doc.querySelectorAll('a[href^="https://play.google.com/store/apps/details?id=com.nopuna.lumen"]')) link.href = route.store;
  return route;
}

if (typeof document !== 'undefined') {
  const page = document.querySelector('script[data-acquisition]')?.dataset;
  if (page) mountPublicPage(document, window, page.acquisition, { label: page.play, title: page.playTitle });
}
