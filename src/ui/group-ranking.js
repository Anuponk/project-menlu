import { createCompetitionRanking } from './competition-ranking.js';
// #974: V1 opens on the podium and personal position, with optional bounded pages.
// #1081: V2 Classements opens on the podium and the first page in one bounded read.
import {
  createPodium,
  createRankRow,
  createMyPosition,
  createEmptyRanking,
  rankWindow,
  formatPoints,
} from './podium.js';

export const RANKING_PAGE = 10;
const PODIUM_SIZE = 3;
export function rankingPoints(place, participants, { autonomy = false, noError = false } = {}) {
  if (
    !Number.isSafeInteger(place) ||
    !Number.isSafeInteger(participants) ||
    place < 1 ||
    participants < place
  )
    return 0;
  return (
    20 +
    (participants === 1 ? 50 : Math.round((50 * (participants - place)) / (participants - 1))) +
    (autonomy ? 15 : 0) +
    (noError ? 15 : 0)
  );
}
export function createGroupRanking({
  document,
  t,
  rpc,
  signedIn,
  nickname = () => '',
  locale = () => 'fr',
  onOpen = () => {},
  onClose = () => {},
  pageReader = null,
  pageOwner = () => null,
  // #1569: the general ranking of one quest (times, pages, companions), read like an
  // account's by a guest; never a friends board, never a write.
  questReader = null,
  questCompanions = () => [],
  duration = String,
}) {
  const $ = (id) => document.getElementById(id),
    modal = $('groupRankingModal');
  if (!modal) return { open() {}, close() {} };
  const body = $('groupRankingBody'),
    status = $('groupRankingStatus'),
    name = $('groupRankingName'),
    title = $('groupRankingTitle');
  // #1315: the same dialog shows the ranking of one constellation (#974 totals). Its
  // friends board and its paged V2 reader exist for adventures only.
  let kind = 'adventure',
    adventure = null,
    questRevision = 0,
    scope = 'general',
    expandedByDefault = false,
    generation = 0,
    opener = null,
    pageView = null;
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const value = (r) => t('groupRanking.points', { points: formatPoints(r.points, locale()) });
  const button = (className, label, chevron) => {
    const b = el('button', ['lumen-rank-button', className].join(' '));
    b.type = 'button';
    const text = el('span', 'lumen-rank-button-label', label);
    b.append(text);
    if (chevron) b.append(el('span', ['lumen-chevron', 'lumen-chevron-' + chevron].join(' ')));
    b.label = text;
    return b;
  };
  function render(data, expandedByDefault) {
    body.replaceChildren();
    const initialRows = expandedByDefault ? (data.rows || []).slice(PODIUM_SIZE) : [];
    const top = expandedByDefault ? (data.rows || []).slice(0, PODIUM_SIZE) : data.top || [];
    if (!top.length) {
      body.append(createEmptyRanking(document, t('groupRanking.empty')));
      return;
    }
    body.append(createPodium(document, top, { value, t }));
    const onPodium = top.some((r) => r.mine);
    let personal = null;
    function showPosition(entry) {
      if (onPodium) return;
      if (entry) {
        personal = createMyPosition(
          document,
          { ...entry, nickname: nickname() || t('ranking.you'), mine: true },
          { value, t },
        );
        body.append(personal);
      } else {
        body.append(
          el(
            'p',
            'lumen-rank-note',
            data.participating
              ? t('groupRanking.notRanked', { total: data.questTotal })
              : t('ranking.account'),
          ),
        );
      }
    }
    if (!expandedByDefault) showPosition(data.personal);
    // #1081 D21: the friends board is bounded server-side and arrives whole.
    if (data.scope === 'friends') {
      const rest = (data.rows || []).filter((r) => !top.some((p) => p.nickname === r.nickname));
      if (rest.length) {
        const list = el('ol', ['lumen-rank-list', 'group-ranking-list'].join(' '));
        list.append(...rest.map((r) => createRankRow(document, r, { value, t })));
        body.append(list);
      }
      return;
    }
    if (data.participants <= PODIUM_SIZE) {
      if (expandedByDefault) showPosition(null);
      return;
    }
    const toggle = button(
      'group-ranking-more',
      t(personal ? 'groupRanking.around' : 'groupRanking.rest'),
      'down',
    );
    const before = button('group-ranking-before', t('groupRanking.before'), 'up');
    const list = el('ol', ['lumen-rank-list', 'group-ranking-list'].join(' '));
    const after = button('group-ranking-next', t('groupRanking.after'), 'down');
    const fold = el('button', 'lumen-rank-fold', t('groupRanking.less'));
    fold.type = 'button';
    list.id = 'groupRankingRemainder';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', list.id);
    const win = expandedByDefault
      ? { offset: PODIUM_SIZE, limit: RANKING_PAGE }
      : rankWindow({
          place: personal ? data.personal.place : null,
          total: data.participants,
        });
    let lo = win.offset,
      hi = expandedByDefault && !data.more ? data.participants : win.offset + initialRows.length,
      expanded = expandedByDefault,
      loaded = expandedByDefault,
      loading = false,
      failed = false,
      listHasMine = initialRows.some((row) => row.mine);
    const seen = new Set([...top, ...initialRows].map((r) => r.nickname));
    list.append(...initialRows.map((r) => createRankRow(document, r, { value, t })));
    const scroller = () => modal.querySelector?.('.group-ranking-card') || null;
    function sync() {
      for (const n of [before, list, after]) n.hidden = !expanded;
      if (expanded) {
        before.hidden = !loaded || lo <= PODIUM_SIZE;
        after.hidden = !failed && (!loaded || hi >= data.participants);
      }
      toggle.hidden = expanded;
      fold.hidden = expandedByDefault || !expanded;
      if (personal) personal.hidden = expanded && listHasMine;
      toggle.setAttribute('aria-expanded', String(expanded));
      after.label.textContent = t(failed ? 'groupRanking.retry' : 'groupRanking.after');
    }
    async function load(offset, limit, where) {
      if (loading || limit <= 0) return;
      loading = true;
      before.disabled = after.disabled = true;
      const token = generation,
        id = adventure;
      try {
        const { data: page, error } = await rpc('lumen_group_ranking', {
          p_kind: kind,
          p_id: id,
          p_offset: offset,
          p_limit: limit,
        });
        if (token !== generation) return;
        if (error || page?.scoringVersion !== 2) throw Error();
        const fetched = page.rows || [];
        // Names are unique: never show a podium player or a row twice.
        const rows = fetched.filter((r) => !seen.has(r.nickname));
        for (const r of rows) {
          seen.add(r.nickname);
          if (r.mine) listHasMine = true;
        }
        const nodes = rows.map((r) => createRankRow(document, r, { value, t }));
        if (where === 'before') {
          // Keep the reading anchor: rows added above do not move what is on screen.
          const box = scroller(),
            height = box?.scrollHeight ?? 0;
          if (list.prepend) list.prepend(...nodes);
          else list.children.unshift(...nodes);
          if (box) box.scrollTop += (box.scrollHeight ?? 0) - height;
          lo = offset;
        } else {
          list.append(...nodes);
          if (!loaded) lo = offset;
          hi = page.more ? offset + fetched.length : data.participants;
        }
        loaded = true;
        failed = false;
      } catch {
        if (token === generation) failed = true;
      } finally {
        loading = false;
        before.disabled = after.disabled = false;
        if (token === generation) sync();
      }
    }
    toggle.onclick = async () => {
      expanded = true;
      sync();
      if (!loaded) await load(win.offset, win.limit, 'after');
      list.querySelector?.('.is-mine')?.scrollIntoView?.({ block: 'center' });
    };
    fold.onclick = () => {
      expanded = false;
      sync();
      toggle.focus?.();
    };
    before.onclick = () => {
      const start = Math.max(PODIUM_SIZE, lo - RANKING_PAGE);
      return load(start, lo - start, 'before');
    };
    after.onclick = () =>
      load(loaded ? hi : win.offset, loaded ? RANKING_PAGE : win.limit, 'after');
    sync();
    body.append(toggle, before, list, after, fold);
    if (expandedByDefault && !onPodium && !listHasMine) {
      if (data.more && data.participating) {
        return (entry) => {
          if (!listHasMine) showPosition(entry);
        };
      }
      showPosition(null);
    }
  }
  async function load() {
    pageView?.clear();
    pageView = null;
    const token = ++generation,
      id = adventure;
    const expanded = expandedByDefault && scope === 'general';
    const params = { p_kind: kind, p_id: id };
    body.replaceChildren();
    if (!signedIn()) {
      status.textContent = t('groupRanking.signIn');
      return;
    }
    if (document.defaultView?.navigator?.onLine === false) {
      status.textContent = t('ranking.offline');
      return;
    }
    if (kind === 'quest' && questReader) {
      status.textContent = '';
      const quest = { id, gridRevision: questRevision };
      pageView = createCompetitionRanking({
        document,
        t,
        owner: pageOwner,
        quest,
        loadPage: questReader(quest),
        loadCompanions: () => questCompanions(quest),
        value: (row) => duration(row.score),
      });
      body.append(pageView.root);
      void pageView.load();
      return;
    }
    const readPage = kind === 'adventure' ? pageReader?.(id, scope) : null;
    if (readPage) {
      status.textContent = '';
      const tabs = el('div', 'v2-ranking-tabs');
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', t('v2.rankingScope'));
      for (const [key, label] of [
        ['general', 'daily.general'],
        ['friends', 'daily.friends'],
      ]) {
        const button = el('button', '', t(label));
        button.type = 'button';
        button.dataset.competitionScope = key;
        button.setAttribute('aria-pressed', String(scope === key));
        button.onclick = () => {
          scope = key;
          void load();
        };
        tabs.append(button);
      }
      pageView = createCompetitionRanking({
        document,
        t,
        owner: pageOwner,
        loadPage: readPage,
        value: (row) => formatPoints(row.points, locale()),
      });
      body.append(tabs, pageView.root);
      void pageView.load();
      return;
    }
    status.textContent = t('ranking.loading');
    try {
      const { data, error } =
        scope === 'friends'
          ? await rpc('lumen_group_ranking_friends', { p_id: id })
          : await rpc(
              'lumen_group_ranking',
              expanded ? { ...params, p_offset: 0, p_limit: PODIUM_SIZE + RANKING_PAGE } : params,
            );
      if (token !== generation) return;
      if (error || data?.scoringVersion !== 2) throw Error();
      status.textContent = '';
      const updatePosition = render(data, expanded);
      if (updatePosition) {
        // The paged response shows whether the caller is already in the visible rows.
        const result = await rpc('lumen_group_ranking', params).catch(() => null);
        if (token === generation && !result?.error && result?.data?.scoringVersion === 2)
          updatePosition(result.data.personal);
      }
    } catch {
      if (token === generation) status.textContent = t('ranking.unavailable');
    }
  }
  function open({
    adventureId,
    adventureName,
    constellationId,
    constellationName,
    chapterId,
    chapterName,
    questId,
    questName,
    gridRevision = 0,
    origin,
    scope: wanted = 'general',
    expandedByDefault: expand = false,
  } = {}) {
    if (!adventureId && !constellationId && !chapterId && !questId) return;
    if (modal.hidden) opener = origin || document.activeElement;
    // An adventure asked for stays an adventure ranking, as before #1315: the
    // constellation perimeter is read only when it is the one perimeter named.
    // #1417: a chapter ranking is read like a constellation one: general board only.
    kind = questId
      ? 'quest'
      : adventureId
        ? 'adventure'
        : chapterId && !constellationId
          ? 'chapter'
          : 'constellation';
    adventure =
      kind === 'quest'
        ? questId
        : adventureId || (kind === 'chapter' ? chapterId : constellationId);
    questRevision = kind === 'quest' && Number.isSafeInteger(gridRevision) ? gridRevision : 0;
    scope = kind === 'adventure' && wanted === 'friends' ? 'friends' : 'general';
    expandedByDefault = expand;
    if (title)
      title.textContent = t(
        kind === 'quest'
          ? 'groupRanking.questTitle'
          : kind === 'constellation'
            ? 'groupRanking.constellationTitle'
            : kind === 'chapter'
              ? 'groupRanking.chapterTitle'
              : 'groupRanking.title',
      );
    name.textContent =
      kind === 'quest'
        ? questName || ''
        : kind === 'constellation'
          ? constellationName || t('groupRanking.constellation')
          : kind === 'chapter'
            ? chapterName || t('groupRanking.chapter')
            : adventureName || t('groupRanking.adventure');
    // The points scale explains the cumulated rankings, not the times of one quest.
    const tip = modal.querySelector?.('.beta-head .tip');
    if (tip) tip.hidden = kind === 'quest';
    modal.hidden = false;
    onOpen();
    void load();
    $('groupRankingClose')?.focus();
  }
  function close() {
    if (modal.hidden) return;
    modal.hidden = true;
    generation++;
    pageView?.clear();
    pageView = null;
    onClose(kind, adventure);
    if (opener?.isConnected) opener.focus?.();
  }
  $('groupRankingClose')?.addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  });
  return { open, close };
}
