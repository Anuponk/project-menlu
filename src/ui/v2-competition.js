import { attachSwipe } from './v2-swipe.js';
import { rankingAdventure } from './v2-rankings.js';
import { createCompetitionRanking } from './competition-ranking.js';
import { formatPoints } from './podium.js';

// Navigation over the existing catalogue, official daily result and shared podium.
// Reading this surface never begins a daily run or changes an attempt.
export function createV2Competition({
  document,
  t,
  getContext,
  getPacks,
  getPackId,
  adventureName,
  getToday,
  loadDaily,
  loadPage,
  questsOf,
  completed,
  questName,
  questTime,
  formatDuration,
  locale,
  onPlay,
  onWeek,
  onResult,
  onQuest,
  onChange = () => {},
  onClose = () => {},
}) {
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
  const root = el('div', 'beta-modal v2-only v2-competition');
  root.id = 'v2Competition';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'v2CompetitionTitle');
  const sheet = el('section', 'group-ranking-card v2-competition-sheet');
  root.append(sheet);
  document.body.append(root);
  let state = {
    mode: 'challenges',
    view: 'board',
    pack: null,
    constellation: null,
    scope: 'general',
    quest: null,
    scroll: 0,
  };
  let opener = null;
  let account = null,
    connection = null,
    generation = 0,
    dailyCache = null;
  const boards = new Map();
  const context = () => getContext() ?? {};
  function close() {
    generation++;
    root.hidden = true;
    delete document.body.dataset.v2CompetitionContext;
    onClose();
    onChange();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
  function conceal() {
    root.hidden = true;
    onChange();
  }
  function scopeButtons(change) {
    const group = el('div', 'v2-ranking-tabs');
    group.classList.add('is-scope');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t('v2.rankingScope'));
    for (const [key, label] of [
      ['general', 'daily.general'],
      ['friends', 'daily.friends'],
    ]) {
      const b = button('', t(label), () => {
        state.scope = key;
        change();
      });
      b.setAttribute('aria-pressed', String(state.scope === key));
      group.append(b);
    }
    return group;
  }
  function board(args) {
    const key = JSON.stringify([account, args]);
    if (!boards.has(key)) {
      const captured = account;
      const view = createCompetitionRanking({
        document,
        t,
        owner: () => context().owner,
        value: (row) =>
          args.p_kind === 'adventure'
            ? formatPoints(row.points, locale())
            : formatDuration(row.score),
        loadPage: (offset, limit) => {
          if (context().owner !== captured) throw Error('account_changed');
          return loadPage({ ...args, p_offset: offset, p_limit: limit });
        },
      });
      boards.set(key, view);
      void view.load();
    }
    return boards.get(key).root;
  }
  function selectedPack() {
    return (
      getPacks().find((p) => p.id === state.pack && p.accessible) ??
      getPacks().find((p) => p.id === getPackId() && p.accessible) ??
      getPacks().find((p) => p.accessible)
    );
  }
  function header() {
    const head = el('div', 'beta-head');
    const title = el('h2', '', t('v2.compTitle'));
    title.id = 'v2CompetitionTitle';
    const closeButton = button('head-icon', '×', close);
    closeButton.id = 'v2CompetitionClose';
    closeButton.setAttribute('aria-label', t('app.close'));
    head.append(title, closeButton);
    const tabs = el('div', 'v2-ranking-tabs v2-competition-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', t('v2.rankingMode'));
    for (const [key, label] of [
      ['challenges', 'v2.compChallenges'],
      ['rankings', 'v2.compRankings'],
    ]) {
      const b = button('', t(label), () => {
        state.mode = key;
        state.view = 'board';
        state.scope = 'general';
        render();
      });
      b.dataset.competitionTab = key;
      b.setAttribute('aria-pressed', String(state.mode === key));
      tabs.append(b);
    }
    sheet.append(head, tabs);
  }
  function adventure() {
    const pack = selectedPack();
    if (!pack) {
      sheet.append(el('p', '', t('groupRanking.signIn')));
      return;
    }
    state.pack = pack.id;
    const head = el('div', 'v2-competition-adventure');
    for (const delta of [-1, 1]) {
      const next = rankingAdventure(getPacks(), pack.id, delta);
      const b = button('v2-sky-step', delta < 0 ? '‹' : '›', () => {
        if (next) {
          state.pack = next.id;
          state.constellation = null;
          render();
        }
      });
      b.disabled = !next;
      b.dataset.competitionStep = String(delta);
      b.setAttribute('aria-label', t(delta < 0 ? 'v2.previousAdventure' : 'v2.nextAdventure'));
      if (delta < 0) head.append(b, el('h3', '', adventureName(pack)));
      else head.append(b);
    }
    sheet.append(
      head,
      button('v2-competition-pick', t('v2.compQuests') + ' ›', () => {
        state.view = 'picker';
        state.scroll = 0;
        render();
      }),
      scopeButtons(render),
      board({ p_kind: 'adventure', p_id: pack.id, p_scope: state.scope }),
    );
  }
  function picker() {
    const pack = selectedPack();
    if (!pack) return;
    sheet.append(
      button('v2-competition-back', '‹ ' + t('v2.compBackAdventure'), () => {
        state.view = 'board';
        render();
      }),
      el('h3', '', t('v2.compQuestList')),
      el('p', 'v2-competition-status', adventureName(pack)),
    );
    const select = el('select', 'v2-competition-constellation');
    select.setAttribute('aria-label', t('v2.compConstellation'));
    for (const entry of pack.constellations ?? []) {
      const option = el('option', '', questName(entry));
      option.value = entry.id;
      select.append(option);
    }
    if (!pack.constellations.some((c) => c.id === state.constellation))
      state.constellation = pack.constellations[0]?.id;
    select.value = state.constellation;
    select.onchange = () => {
      state.constellation = select.value;
      state.scroll = 0;
      render();
    };
    sheet.append(select, el('p', 'v2-competition-status', t('v2.compSelectQuest')));
    const list = el('ol', 'v2-competition-quests');
    let found = 0;
    const entry = pack.constellations.find((c) => c.id === state.constellation);
    for (const [index, q] of (questsOf(entry) ?? []).entries()) {
      if (!completed(q)) continue;
      found++;
      const item = el('li', '');
      item.value = index + 1;
      const b = button('v2-competition-quest', '', () => {
        state.quest = q.id;
        state.scroll = sheet.scrollTop;
        conceal();
        onQuest(q, () => {
          state.view = 'picker';
          root.hidden = false;
          render();
          sheet.scrollTop = state.scroll;
          sheet.querySelector(`[data-competition-quest="${q.id}"]`)?.focus({ preventScroll: true });
          onChange();
        });
      });
      b.dataset.competitionQuest = q.id;
      b.append(
        el('strong', '', t('v2.compQuest', { number: index + 1 })),
        el('span', '', t('v2.stateComplete')),
      );
      const time = questTime(q);
      if (time) b.append(el('span', '', time));
      b.append(el('span', '', '›'));
      item.append(b);
      list.append(item);
    }
    if (!found) sheet.append(el('p', '', t('v2.compNoQuest')));
    else sheet.append(list);
  }
  async function challenges() {
    const today = getToday();
    if (!today?.enabled) {
      sheet.append(el('p', 'v2-competition-status', t('daily.errorUnavailable')));
      return;
    }
    const hero = el('section', 'v2-competition-daily');
    hero.append(el('h3', '', t('daily.title')), el('p', '', t('v2.homeDailyRule')));
    const actions = el('div', 'v2-competition-actions');
    const play = button('v2-competition-primary', t('v2.homeDailyPlay'), () => {
      close();
      onPlay();
    });
    play.dataset.competitionPlay = 'true';
    const week = button('', t('daily.myWeek'), () => {
      conceal();
      onWeek(today.day, () => {
        root.hidden = false;
        onChange();
        week.focus({ preventScroll: true });
      });
    });
    week.dataset.competitionWeek = 'true';
    actions.append(play, week);
    hero.append(actions);
    const own = el('p', 'v2-competition-status', t('ranking.loading'));
    hero.append(own);
    sheet.append(hero, scopeButtons(render));
    const request = generation,
      captured = account;
    try {
      const data =
        dailyCache?.day === today.day &&
        dailyCache.owner === captured &&
        Date.now() - dailyCache.at < 30000
          ? dailyCache.data
          : await loadDaily(today.day);
      if (request !== generation || context().owner !== captured || state.mode !== 'challenges')
        return;
      dailyCache = { day: today.day, owner: captured, at: Date.now(), data };
      const run = data?.my_run,
        done = ['completed', 'abandoned'].includes(run?.status);
      play.textContent = t(
        done
          ? 'v2.homeDailyResult'
          : run?.status === 'started'
            ? 'v2.homeDailyResume'
            : 'v2.homeDailyPlay',
      );
      play.onclick = () => {
        if (done) {
          conceal();
          onResult(data, () => open({ mode: 'challenges', preserve: true }));
        } else {
          close();
          onPlay();
        }
      };
      const rank = data?.[state.scope]?.me?.rank;
      const rankLabel = rank
        ? t('daily.overallRank', { rank: t('daily.ordinal', { count: rank }, { type: 'ordinal' }) })
        : null;
      own.textContent =
        run?.status === 'completed' && Number.isFinite(run.score)
          ? [rankLabel, t('v2.compOfficialTime', { time: formatDuration(run.score) })]
              .filter(Boolean)
              .join(' · ')
          : run?.status === 'started'
            ? t('daily.resumeNote')
            : '';
    } catch {
      if (request === generation) own.textContent = t('groupRanking.signIn');
    }
    if (request !== generation || context().owner !== captured) return;
    sheet.append(board({ p_kind: 'daily', p_day: today.day, p_scope: state.scope }));
  }
  function syncContext() {
    if (context().owner !== account || context().client !== connection) {
      account = context().owner;
      connection = context().client;
      for (const b of boards.values()) b.clear();
      boards.clear();
      dailyCache = null;
      state = {
        mode: state.mode,
        view: 'board',
        pack: null,
        constellation: null,
        scope: 'general',
        quest: null,
        scroll: 0,
      };
    }
  }
  function render() {
    generation++;
    syncContext();
    sheet.replaceChildren();
    header();
    if (state.mode === 'challenges') void challenges();
    else if (state.view === 'picker') picker();
    else adventure();
  }
  function open({ mode = 'challenges', adventureId = null, preserve = false, origin = null } = {}) {
    syncContext();
    if (!preserve) opener = origin ?? document.activeElement;
    if (!preserve) {
      for (const view of boards.values()) view.clear();
      boards.clear();
      dailyCache = null;
      state.mode = mode;
      state.view = 'board';
      state.scope = 'general';
      if (adventureId) state.pack = adventureId;
    }
    document.body.dataset.v2CompetitionContext = 'true';
    root.hidden = false;
    render();
    onChange();
    sheet.querySelector('[data-competition-tab]')?.focus({ preventScroll: true });
    return true;
  }
  root.addEventListener('click', (event) => {
    if (event.target === root) close();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
    }
  });
  attachSwipe(sheet, (delta) => {
    if (state.mode !== 'rankings' || state.view !== 'board') return false;
    const next = rankingAdventure(getPacks(), selectedPack()?.id, delta);
    if (!next) return true;
    state.pack = next.id;
    state.constellation = null;
    render();
    return true;
  });
  return {
    open,
    close,
    root,
    refresh() {
      if (!root.hidden) render();
    },
    invalidate() {
      dailyCache = null;
      for (const b of boards.values()) b.clear();
      boards.clear();
    },
    state: () => ({ ...state }),
  };
}
