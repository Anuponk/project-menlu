import {
  createPodium,
  createRankRow,
  createCompanionRow,
  createMyPosition,
  createEmptyRanking,
} from './podium.js';
import { comparisonLines, comparisonPodium, mergeCompanions } from './companions.js';

// A page is an authoritative server window, never an inferred list of opponents.
// The position (not a tied rank) separates the three podium entries from the list.
export function competitionPage(data, offset, limit) {
  if (
    data?.scoringVersion !== 2 ||
    !Array.isArray(data.rows) ||
    !Array.isArray(data.top) ||
    typeof data.more !== 'boolean'
  )
    throw Error('ranking_page_unavailable');
  const seen = new Set();
  for (const row of data.rows) {
    if (
      !Number.isSafeInteger(row.position) ||
      row.position <= offset ||
      row.position > offset + limit ||
      seen.has(row.position) ||
      !Number.isSafeInteger(row.place) ||
      row.place < 1 ||
      typeof row.nickname !== 'string'
    )
      throw Error('invalid_ranking_page');
    seen.add(row.position);
  }
  if (
    !Number.isSafeInteger(data.participants) ||
    data.participants < 0 ||
    data.rows.length !== Math.max(0, Math.min(limit, data.participants - offset)) ||
    data.more !== offset + data.rows.length < data.participants
  )
    throw Error('incomplete_ranking_page');
  return data;
}
export function createCompetitionRanking({
  document,
  t,
  loadPage,
  // #1545: the virtual companions of this list, read once and apart; [] when there are none.
  loadCompanions = null,
  // #1547: the grid of this ranking, when it has one: a challenge starts from it.
  quest = null,
  owner,
  value,
  listOnly = false,
  caption = null,
  onPage = () => {},
}) {
  const root = document.createElement('section');
  root.className = 'v2-competition-board';
  if (quest?.id) {
    root.dataset.rankingQuest = quest.id;
    root.dataset.rankingRevision = String(quest.gridRevision ?? 0);
  }
  let token = 0,
    offset = listOnly ? 3 : 0,
    last = null,
    companions = null,
    busy = false;
  const starts = [offset],
    cache = new Map();
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  async function load(next = offset) {
    if (busy) return;
    const request = ++token,
      account = owner();
    offset = next;
    busy = true;
    root.setAttribute('aria-busy', 'true');
    const status = el('p', 'v2-competition-status', t('ranking.loading'));
    status.setAttribute('role', 'status');
    root.replaceChildren(status);
    try {
      const limit = next === 0 ? 13 : 10;
      companions ??= Promise.resolve(loadCompanions?.() ?? []).catch(() => []);
      const [page, marks] = await Promise.all([
        cache.get(next) ?? loadPage(next, limit),
        companions,
      ]);
      const data = competitionPage(page, next, limit);
      if (request !== token || owner() !== account) return;
      cache.set(next, data);
      last = data;
      root.replaceChildren();
      // Simulated times listed before me shift my line: my official place is written apart.
      const shifted =
        data.personal?.position > 3 && marks.some((c) => c.score < data.personal.score);
      const podium = listOnly ? { top: data.top, rest: marks } : comparisonPodium(data.top, marks);
      if (!listOnly) {
        // #1580: with fewer than three players, simulated times complete the podium.
        if (!podium.top.length) root.append(createEmptyRanking(document, t('groupRanking.empty')));
        else root.append(createPodium(document, podium.top, { value, t }));
        if (
          data.personal &&
          !shifted &&
          !data.top.some((r) => r.mine) &&
          !data.rows.some((r) => r.mine)
        )
          root.append(createMyPosition(document, data.personal, { value, t }));
        // #1101: « 12 joueurs classés · cumul des chronos officiels ».
        const line = caption?.(data);
        if (line) root.append(el('p', 'v2-competition-caption', line));
      }
      if (shifted)
        root.append(
          createMyPosition(document, data.personal, {
            value,
            t,
            label: t('ranking.officialPlace'),
          }),
        );
      const previousPage = starts.length > 1 ? cache.get(starts.at(-2)) : null;
      const rows = marks.length
        ? comparisonLines(
            mergeCompanions(data.rows, podium.rest, {
              after: previousPage?.rows.filter((r) => r.position > 3).at(-1)?.score ?? null,
              more: data.more,
            }),
            marks,
            data.participants,
          )
        : data.rows.filter((r) => r.position > 3);
      if (rows.length) {
        const list = el('ol', 'lumen-rank-list v2-competition-list');
        for (const row of rows) {
          if (row.companion) {
            const mark = createCompanionRow(document, row, { value, t });
            mark.dataset.companion = String(row.id);
            list.append(mark);
            continue;
          }
          const item = createRankRow(document, row, { value, t });
          item.dataset.position = String(row.position);
          if (row.virtual) item.append(el('small', 'ranking-virtual', t('ranking.echo')));
          list.append(item);
        }
        root.append(list);
      }
      // One notice for the whole list (#1580): no row is singled out.
      if (marks.length) root.append(el('p', 'v2-competition-caption', t('ranking.virtualNote')));
      if (starts.length > 1 || data.more) {
        const nav = el('div', 'v2-competition-pages');
        const previous = el('button', '', t('v2.compPreviousPage')),
          after = el('button', '', t('v2.compNextPage'));
        previous.type = after.type = 'button';
        previous.disabled = starts.length < 2;
        after.disabled = !data.more;
        previous.onclick = () => {
          starts.pop();
          void load(starts.at(-1));
        };
        after.onclick = () => {
          const next = offset + data.rows.length;
          starts.push(next);
          void load(next);
        };
        nav.append(previous, after);
        root.append(nav);
      }
      onPage(data);
    } catch {
      if (request === token && owner() === account) {
        root.replaceChildren(el('p', 'v2-competition-status', t('v2.compUnavailableList')));
        root.dataset.unavailable = 'true';
      }
    } finally {
      if (request === token) {
        busy = false;
        root.setAttribute('aria-busy', 'false');
      }
    }
  }
  return {
    root,
    load,
    clear() {
      token++;
      cache.clear();
      companions = null;
      root.replaceChildren();
      busy = false;
    },
    data: () => last,
  };
}
