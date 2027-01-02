// #1617: « Mon ciel » in « Compétition » › « Classements »: my place in a chapter and in each of its
// adventures, then, inside one adventure, its ranking and its constellations. Rankings are the
// existing ones; only the places are read here, in one grouped answer. Nothing is computed.
// `places()`: { id: [my place or null, players ranked] }, or null when they cannot be read.
export function createSkyRankings({ document, t, chapters, currentPackId, packName, constellationName, places, onChapter, onConstellation }) {
  let chapterId = null,
    packId = null,
    part = 'adventure',
    top = 0;
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const button = (cls, text, fn) => {
    const n = el('button', cls, text);
    n.type = 'button';
    n.onclick = fn;
    return n;
  };
  const ordinal = (place) => t('daily.ordinal', { count: place }, { type: 'ordinal' });
  function chapter(list) {
    return (
      list.find((item) => item.chapter.id === chapterId) ??
      list.find((item) => item.packs.some((pack) => pack.id === currentPackId())) ??
      list[0]
    );
  }
  const opened = () => {
    for (const item of chapters()) {
      const pack = item.packs.find((entry) => entry.id === packId && entry.accessible);
      if (pack) return { item, pack };
    }
    return null;
  };
  // « ‹ title › », as for the months: an arrow without a target stays in place, disabled.
  function steps(title, note, [previous, next], [previousLabel, nextLabel], go) {
    const bar = el('div', 'v2-sky-rank-steps');
    const name = el('div', 'v2-sky-rank-name');
    name.append(el('h3', '', title));
    if (note) name.append(el('small', '', note));
    const arrow = (text, target, label) => {
      const step = button('v2-sky-step', text, () => go(target));
      step.disabled = !target;
      step.setAttribute('aria-label', t(label));
      return step;
    };
    bar.append(arrow('‹', previous, previousLabel), name, arrow('›', next, nextLabel));
    return bar;
  }
  // One line per adventure or constellation. Its place arrives with the grouped answer.
  function list(rows) {
    const box = el('ul', 'v2-sky-rank-list');
    const show = [];
    for (const { id, name, locked, open } of rows) {
      const row = locked ? el('div', 'v2-sky-rank-row') : button('v2-sky-rank-row', undefined, (event) => open(event.currentTarget));
      row.dataset.skyRank = id;
      const badge = el('span', 'v2-sky-rank-place', '–');
      const note = el('small', '', locked ? t('sky.locked') : '');
      row.append(badge, el('strong', '', name), note);
      if (locked) row.dataset.locked = 'true';
      else {
        const more = el('span', 'v2-sky-rank-more', '›');
        more.setAttribute('aria-hidden', 'true');
        row.append(more);
        show.push((all) => {
          const [place, count] = all?.[id] ?? [null, 0];
          if (place) {
            badge.textContent = ordinal(place);
            badge.dataset.place = String(place);
            note.textContent = t('nav.skyOf', { count });
          } else note.textContent = count ? t('nav.skyRanked', { count }) : '';
        });
      }
      const item = el('li', '');
      item.append(row);
      box.append(item);
    }
    return { box, show };
  }
  function fill(show) {
    void Promise.resolve(places())
      .catch(() => null)
      .then((all) => {
        for (const line of show) line(all);
      });
  }
  // `ui`: { sheet, render, tabs, scopes, board } of v2-competition.js.
  function draw(ui) {
    const chosen = opened();
    if (chosen) return adventure(ui, chosen);
    const all = chapters(),
      current = chapter(all);
    if (!current) return;
    const at = all.indexOf(current);
    const go = (target) => {
      chapterId = target.chapter.id;
      ui.render();
    };
    ui.sheet.append(steps(current.name, '', [all[at - 1], all[at + 1]], ['nav.prevChapter', 'nav.nextChapter'], go));
    const card = button('v2-week-select v2-week-card v2-sky-rank-chapter', undefined, () => onChapter({ id: current.chapter.id, name: current.name }, card));
    const cup = el('span', 'v2-week-cup');
    cup.setAttribute('aria-hidden', 'true');
    cup.innerHTML = ui.trophy;
    const copy = el('span', 'v2-week-copy'),
      rank = el('span', 'v2-week-rank', t('v2.weekCardLoading'));
    copy.append(el('strong', 'v2-week-title', t('nav.skyWhole')), rank);
    card.append(cup, copy, el('span', 'v2-week-see', t('v2.weekCardSee')));
    const { box, show } = list(
      current.packs.map((pack) => ({
        id: pack.id,
        name: packName(pack),
        locked: !pack.accessible,
        open: () => {
          top = ui.sheet.scrollTop;
          packId = pack.id;
          part = 'adventure';
          ui.render();
          ui.sheet.scrollTop = 0;
        },
      })),
    );
    show.push((places) => {
      const [place, count] = places?.[current.chapter.id] ?? [null, 0];
      rank.textContent = place ? t('v2.weekCardRank', { rank: ordinal(place), count }) : t(places ? 'nav.skyJoin' : 'v2.weekCardDiscover');
    });
    ui.sheet.append(card, box);
    fill(show);
  }
  function adventure(ui, { item, pack }) {
    const open = item.packs.filter((entry) => entry.accessible),
      at = open.indexOf(pack);
    const go = (target) => {
      packId = target.id;
      ui.render();
    };
    ui.sheet.append(steps(packName(pack), t(item.chapter.shortKey), [open[at - 1], open[at + 1]], ['nav.prevAdventure', 'nav.nextAdventure'], go));
    const parts = el('div', 'v2-ranking-tabs');
    parts.setAttribute('role', 'group');
    parts.setAttribute('aria-label', packName(pack));
    for (const [key, label] of [['adventure', 'v2.rankingAdventure'], ['constellations', 'v2.constellations']]) {
      const tab = button('', t(label), () => {
        if (part === key) return;
        part = key;
        ui.render();
        ui.sheet.querySelector(`[data-sky-part="${key}"]`)?.focus({ preventScroll: true });
      });
      tab.dataset.skyPart = key;
      tab.setAttribute('aria-pressed', String(part === key));
      parts.append(tab);
    }
    ui.sheet.append(parts);
    if (part === 'adventure') {
      ui.sheet.append(ui.scopes(), ui.board(pack.id));
      return;
    }
    const { box, show } = list(
      pack.constellations.map((entry) => ({ id: entry.id, name: constellationName(entry), locked: false, open: (from) => onConstellation(entry, from) })),
    );
    ui.sheet.append(box);
    fill(show);
  }
  return {
    draw,
    // An adventure is open: « ‹ Mon ciel » takes the place of the tabs.
    detail: () => !!opened(),
    back(ui) {
      const from = packId;
      packId = null;
      ui.render();
      ui.sheet.scrollTop = top;
      ui.sheet.querySelector(`[data-sky-rank="${from}"]`)?.focus({ preventScroll: true });
    },
    reset() {
      chapterId = packId = null;
      part = 'adventure';
      top = 0;
    },
  };
}

// The grouped answer, kept one minute for one account. A server without it, or a failure: null,
// and every ranking still opens.
export function createSkyPlaces({ rpc, owner, online = () => true, now = Date.now }) {
  let kept = null;
  return () => {
    const user = owner();
    if (!user || !online()) return Promise.resolve(null);
    if (kept?.user === user && now() < kept.until) return kept.promise;
    const entry = { user, until: now() + 60000 };
    entry.promise = Promise.resolve()
      .then(() => rpc('lumen_my_sky_places', {}))
      .then(({ data, error } = {}) => {
        if (error || data?.v !== 1 || !data.places || typeof data.places !== 'object') {
          // Absent from this server: not asked again during this visit.
          if (error?.code === 'PGRST202') entry.until = Infinity;
          else if (kept === entry) kept = null;
          return null;
        }
        return owner() === user ? data.places : null;
      })
      .catch(() => {
        if (kept === entry) kept = null;
        return null;
      });
    kept = entry;
    return entry.promise;
  };
}
