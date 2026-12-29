// The card of a constellation of chapters II (#1500) and III to X in the V2 sky (#1266): its Latin name,
// principal star, region, legend, « did you know? » and little story. What is real is
// labelled as such and names its source; everything else is labelled imaginary. The text
// is fetched on the first tap (src/campaign/expansion-card-store.js).
import { expansionCards } from '../campaign/expansion-card-store.js';
import { createTranslator, publishedLocale } from './i18n.js';

export function createExpansionCardDialog(
  document,
  {
    t = createTranslator().t,
    locale = () => 'fr',
    cards = expansionCards,
    displayName = (entry) => entry.name,
  } = {},
) {
  let dialog = null;
  let opener = null;
  let asked = 0;

  function build() {
    dialog = document.createElement('dialog');
    dialog.classList.add('constellation-fact', 'expansion-card');
    dialog.id = 'expansionCard';
    dialog.setAttribute('aria-labelledby', 'expansionCardTitle');
    dialog.innerHTML = `
      <header class="constellation-fact-heading">
        <h2 id="expansionCardTitle"></h2>
        <button type="button" data-card-close></button>
      </header>
      <p class="constellation-fact-note" data-card-status role="status"></p>
      <div data-card-body hidden>
        <p class="expansion-card-latin" lang="la" data-card-latin></p>
        <p class="expansion-card-summary" data-card-summary></p>
        <dl>
          <div><dt data-card-text="card.star"></dt><dd data-card-star></dd></div>
          <div><dt data-card-text="card.region"></dt><dd data-card-region></dd></div>
        </dl>
        <section>
          <h3><span data-card-text="card.legend"></span> <span class="expansion-card-kind" data-card-text="card.kindFiction"></span></h3>
          <p data-card-legend></p>
        </section>
        <section>
          <h3><span data-card-text="fact.anecdote"></span> <span class="expansion-card-kind" data-card-kind="trivia"></span></h3>
          <p data-card-trivia></p>
          <p class="constellation-fact-note" data-card-sources hidden></p>
        </section>
        <section>
          <h3><span data-card-text="card.anecdote"></span> <span class="expansion-card-kind" data-card-kind="anecdote"></span></h3>
          <p data-card-anecdote></p>
        </section>
      </div>
    `;
    const close = dialog.querySelector('[data-card-close]');
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', (event) => {
      // Mon ciel handles Escape itself when there is no native modal.
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dialog.close();
    });
    dialog.addEventListener('close', () => {
      asked++;
      const id = opener?.dataset.cardId;
      const back = opener?.isConnected
        ? opener
        : [...document.querySelectorAll('.expansion-card-button')].find(
            (button) => button.dataset.cardId === id && button.getClientRects().length,
          );
      opener = null;
      back?.focus({ preventScroll: true });
    });
    document.body.append(dialog);
  }

  const part = (name) => dialog.querySelector('[data-card-' + name + ']');
  const write = (name, text) => {
    const node = part(name);
    node.textContent = text;
  };

  function kind(node, type) {
    node.dataset.kindValue = type;
    node.textContent = t(type === 'fact' ? 'card.kindFact' : 'card.kindFiction');
  }

  function fill(card) {
    const body = part('body');
    // A card read in another language than the player's is announced in its own.
    if (card.language === locale()) body.removeAttribute('lang');
    else body.lang = card.language;
    write('latin', card.latin);
    write('summary', card.summary);
    write('star', card.star);
    write('region', card.region);
    write('legend', card.legend);
    write('trivia', card.trivia);
    write('anecdote', card.anecdote);
    kind(dialog.querySelector('[data-card-kind="trivia"]'), card.triviaType);
    kind(dialog.querySelector('[data-card-kind="anecdote"]'), card.anecdoteType);
    const sources = part('sources');
    sources.hidden = card.sources.length === 0;
    sources.textContent = sources.hidden
      ? ''
      : t('card.source', { count: card.sources.length, titles: card.sources.join(' ; ') });
    const status = part('status');
    status.textContent = '';
    status.hidden = true;
    body.hidden = false;
  }

  async function show(entry, button) {
    if (!dialog) build();
    if (dialog.open) return;
    opener = button;
    const request = ++asked;
    for (const node of dialog.querySelectorAll('[data-card-text]'))
      node.textContent = t(node.dataset.cardText);
    const close = part('close');
    close.textContent = t('fact.close');
    dialog.querySelector('h2').textContent = displayName(entry);
    part('body').hidden = true;
    const status = part('status');
    status.hidden = false;
    status.textContent = t('card.loading');
    dialog.showModal();
    close.focus({ preventScroll: true });
    dialog.scrollTop = 0;
    const card = await cards.card(entry.id, publishedLocale(locale()));
    // Closed, or opened on another constellation, while the card was on its way.
    if (request !== asked || !dialog.open) return;
    if (card) fill(card);
    else status.textContent = t('card.unavailable');
  }

  return function makeButton(entry) {
    if (!cards.has(entry.id)) return null;
    const button = document.createElement('button');
    button.type = 'button';
    button.classList.add('constellation-fact-button', 'expansion-card-button');
    button.dataset.cardId = entry.id;
    button.dataset.sheet = 'story';
    button.setAttribute('aria-label', t('card.open', { name: displayName(entry) }));
    button.setAttribute('aria-haspopup', 'dialog');
    button.textContent = 'ⓘ';
    button.addEventListener('click', () => void show(entry, button));
    return button;
  };
}
