import { attachSwipe } from './v2-swipe.js';
import { rankingAdventure } from './v2-rankings.js';
import { createCompetitionRanking } from './competition-ranking.js';
import { formatPoints } from './podium.js';
import { addDays } from '../campaign/daily-challenge.js';
import { weekMonday, weekNavigation } from '../campaign/daily-week.js';
import { formatWeekRange } from './daily-view.js';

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
  loadToday,
  loadWeek,
  header: headerTarget = () => null,
  onBack = () => {},
  loadDaily,
  loadPage,
  questsOf,
  completed,
  questName,
  questTime,
  formatDuration,
  locale,
  onPlay,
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
  const closeControl = button('visually-hidden', t('app.close'), close);
  closeControl.id = 'v2CompetitionClose';
  closeControl.hidden = true;
  root.append(closeControl);
  document.body.append(root);
  let state = {
    mode: 'challenges',
    view: 'board',
    pack: null,
    constellation: null,
    scope: 'general',
    quest: null,
    scroll: 0,
    day: null,
    monday: null,
    weekly: false,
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
          args.p_kind === 'adventure' || args.p_kind === 'week'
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
    const target = headerTarget() || sheet;
    if (state.mode === 'challenges') return;
    const back = button('v2-competition-back', '\u2039 ' + t('sky.title'), () => {
      close();
      onBack();
    });
    target.replaceChildren(back);
    const title = el('h2', 'visually-hidden', t('v2.compRankings'));
    title.id = 'v2CompetitionTitle';
    sheet.append(title);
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
    const request = generation,
      captured = account;
    const current = () => request === generation && context().owner === captured && !root.hidden;
    const status = el('p', 'v2-competition-status', t('daily.load'));
    sheet.append(status);
    try {
      const today = getToday() || (await loadToday());
      if (!current()) return;
      if (!today?.enabled) {
        status.textContent = t('daily.errorUnavailable');
        return;
      }
      state.day ??= today.day;
      state.monday ??= weekMonday(state.day);
      const period = el('div', 'v2-period');
      const nav = weekNavigation(state.monday, today.day);
      for (const [delta, day, label] of [
        [-1, nav.previous, 'daily.prevWeek'],
        [1, nav.next, 'daily.nextWeek'],
      ]) {
        const step = button('v2-sky-step', delta < 0 ? '\u2039' : '\u203a', () => {
          state.monday = day;
          state.day = day;
          render();
        });
        step.disabled = !day;
        step.setAttribute('aria-label', t(label));
        if (delta < 0)
          period.append(
            step,
            el(
              'strong',
              '',
              formatWeekRange(state.monday, addDays(state.monday, 6), { t, locale: locale() }),
            ),
          );
        else period.append(step);
      }
      (headerTarget() || sheet).replaceChildren(period);
      const reusable = dailyCache?.monday === state.monday && Date.now() - dailyCache.at < 30000;
      const week = reusable ? dailyCache.week : await loadWeek(state.monday);
      if (!current()) return;
      if (!reusable) dailyCache = { monday: state.monday, week, days: new Map(), at: Date.now() };
      const cache = dailyCache;
      const data = state.weekly
        ? null
        : cache.days.has(state.day)
          ? cache.days.get(state.day)
          : await loadDaily(state.day);
      if (!current()) return;
      if (!state.weekly) cache.days.set(state.day, data);
      status.remove();
      const title = el('h2', 'visually-hidden', t('v2.compChallenges'));
      title.id = 'v2CompetitionTitle';
      sheet.append(title);
      const run = data?.my_run;
      const done = ['completed', 'abandoned'].includes(run?.status);
      if (!state.weekly && state.day === today.day && !done) {
        const hero = el('section', 'v2-competition-daily');
        hero.append(el('h3', '', t('daily.title')), el('p', '', t('v2.homeDailyRule')));
        const play = button(
          'v2-competition-primary',
          t(run?.status === 'started' ? 'v2.homeDailyResume' : 'v2.homeDailyPlay'),
          () => {
            conceal();
            onPlay(false, state.day);
          },
        );
        play.dataset.competitionPlay = 'true';
        hero.append(play);
        sheet.append(hero);
      }
      const selector = el('div', 'v2-dates');
      const weekly = button('v2-week-select', t('daily.weekRanking'), () => {
        state.weekly = true;
        render();
      });
      weekly.dataset.competitionWeek = 'true';
      weekly.setAttribute('aria-pressed', String(state.weekly));
      selector.append(weekly);
      const dates = el('div', 'v2-date-days');
      for (let i = 0; i < 7; i++) {
        const day = addDays(state.monday, i);
        const date = button(
          '',
          new Intl.DateTimeFormat(locale(), {
            weekday: 'short',
            day: 'numeric',
            timeZone: 'UTC',
          }).format(new Date(day + 'T12:00:00Z')),
          () => {
            state.day = day;
            state.weekly = false;
            render();
          },
        );
        date.dataset.dailyDay = day;
        date.setAttribute('aria-pressed', String(!state.weekly && state.day === day));
        dates.append(date);
      }
      selector.append(dates);
      sheet.append(selector);
      sheet.append(
        el(
          'h3',
          '',
          state.weekly
            ? t('daily.weekRanking')
            : new Intl.DateTimeFormat(locale(), { dateStyle: 'full', timeZone: 'UTC' }).format(
                new Date(state.day + 'T12:00:00Z'),
              ),
        ),
      );
      if (state.day > today.day && !state.weekly) {
        sheet.append(el('p', '', t('v2.compFutureCopy')));
        return;
      }
      const own = el('section', 'v2-daily-personal');
      const dayResult = week?.days?.find((d) => d.day === state.day);
      const score =
        run?.status === 'completed'
          ? run.score
          : !state.weekly && state.day < today.day && dayResult?.state === 'completed'
            ? dayResult.run?.score
            : null;
      const rank = data?.[state.scope]?.me?.rank;
      if (Number.isFinite(score))
        own.append(el('strong', '', t('v2.compOfficialTime', { time: formatDuration(score) })));
      if (rank)
        own.append(
          el(
            'span',
            '',
            t('daily.overallRank', {
              rank: t('daily.ordinal', { count: rank }, { type: 'ordinal' }),
            }),
          ),
        );
      if (!state.weekly && state.day <= today.day && run?.status === 'completed') {
        const training = button('v2-training-link', t('daily.training'), () => {
          conceal();
          onPlay(true, state.day);
        });
        training.dataset.competitionTraining = 'true';
        own.append(training);
      }
      sheet.append(own, el('h3', '', t('v2.compRankings')), scopeButtons(render));
      if (state.weekly)
        sheet.append(
          el(
            'p',
            '',
            t(week?.days?.every((d) => d.final) ? 'daily.weekFrozen' : 'daily.weekPending'),
          ),
        );
      sheet.append(
        board({
          p_kind: state.weekly ? 'week' : 'daily',
          p_day: state.weekly ? state.monday : state.day,
          p_scope: state.scope,
        }),
      );
    } catch {
      if (!current()) return;
      status.textContent = t('ranking.unavailable');
      sheet.append(button('v2-retry', t('app.retry'), render));
    }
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
      state.day = null;
      state.monday = null;
      state.weekly = false;
      if (adventureId) state.pack = adventureId;
    }
    document.body.dataset.v2CompetitionContext = 'true';
    root.hidden = false;
    render();
    onChange();
    sheet.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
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
    conceal,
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
