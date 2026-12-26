// #1507: the official Google Play badge under its title, between two decorative gold arrows
// (play-callout.css). The badge is Google's picture, untouched, and always leads to the
// Google Play page. The static pages (go/, jeu-de-logique/) carry the same markup.
const arrow = (doc, side) => {
  const node = doc.createElement('span');
  node.classList.add('play-arrow', 'play-arrow-' + side);
  node.setAttribute('aria-hidden', 'true');
  return node;
};
export function playCallout(doc, { title, label, locale, href }) {
  const box = doc.createElement('div');
  box.className = 'play-callout';
  const text = doc.createElement('p');
  text.className = 'play-callout-title';
  text.textContent = title;
  const row = doc.createElement('div');
  row.className = 'play-callout-row';
  const link = doc.createElement('a');
  link.className = 'google-play-badge';
  link.href = href;
  const badge = doc.createElement('img');
  badge.src = `/src/landing/google-play-${locale}.png`;
  badge.alt = label;
  badge.width = 194;
  badge.height = 75;
  link.append(badge);
  row.append(arrow(doc, 'start'), link, arrow(doc, 'end'));
  box.append(text, row);
  return box;
}
