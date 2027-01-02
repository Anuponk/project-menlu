import { attachSwipe } from './v2-swipe.js';
import { rankingAdventure } from './v2-rankings.js';
import { createCompetitionRanking, competitionPage } from './competition-ranking.js';
import { formatPoints } from './podium.js';
import { addDays } from '../campaign/daily-challenge.js';
import { weekMonday, weekNavigation, weekBoardState } from '../campaign/daily-week.js';
import { formatWeekRange, formatDailyDate, formatWeekday } from './daily-view.js';
import { dailyPresentation, eventForDay } from '../campaign/seasonal-events.js';
import { dailySkin } from '../campaign/daily-skins.js';
import { applyDailySkinHeading } from './daily-skin.js';
import { publishedLocale } from './i18n.js';

// #1512: the cup of the weekly card, drawn here so that it looks the same on every device.
const TROPHY =
  '<svg viewBox="0 0 48 48" width="44" height="44" focusable="false"><defs><linearGradient id="v2WeekCup" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe39a"/><stop offset="1" stop-color="#e2a02f"/></linearGradient></defs><path d="M13 11H5c0 9 4 14 11 15M35 11h8c0 9-4 14-11 15" fill="none" stroke="#f0b94b" stroke-width="3" stroke-linecap="round"/><path d="M12 6h24v11c0 9-5 15-12 15S12 26 12 17z" fill="url(#v2WeekCup)"/><path d="M22 31h4v6h-4z" fill="#e2a02f"/><path d="M15 41c0-3 3-5 9-5s9 2 9 5v2H15z" fill="url(#v2WeekCup)"/><path d="M17 10v8c0 4 1 7 3 9" fill="none" stroke="#fff4cf" stroke-width="2" stroke-linecap="round" opacity=".7"/></svg>';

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
  loadCompanions = () => [],
  questsOf,
  canReplay,
  formatDuration,
  locale,
  onPlay,
  onCatchup = () => {},
  onPremium = () => {},
  onReplay,
  onChange = () => {},
  onClose = () => {},
  // #1355: for a guest, the day's challenge shows the account invitation (a function
  // filling the sheet) instead of loading a ranking it cannot read; null for an account.
  guestInvite = () => null,
  // #1365: under a ranking read by a guest, « Envie de choisir ton pseudo ? » (or null).
  nicknameInvite = () => null,
  // #1512: whether this device has already opened a weekly ranking from this screen.
  weekSeen = { read: () => true, write: () => {} },
  // #1598 (preview): « Compétition » in three tabs, or null for the screen as it is.
  // { duels: { count, mount(host) }, career: () => false | (scope) => ranking, sky: sky-rankings.js }
  hub: readHub = () => null,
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
    scope: 'general',
    quest: null,
    day: null,
    monday: null,
    weekly: false,
    before: null,
    tab: 'day',
    ranking: 'week',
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
  // #1324: a week ranked from the first finished challenge shows « 6/7 · 9:30 » (how
  // many official challenges count, then their cumulated time).
  function board(args, caption = null, { counted = false } = {}) {
    const key = JSON.stringify([account, args, counted]);
    if (!boards.has(key)) {
      const captured = account;
      const view = createCompetitionRanking({
        document,
        t,
        owner: () => context().owner,
        // #1101: the week is a sum of official times; historical weeks keep points.
        value: (row) =>
          args.p_kind === 'adventure' || (args.p_kind === 'week' && Number.isFinite(row.points))
            ? formatPoints(row.points, locale())
            : counted && Number.isInteger(row.completed) && Number.isInteger(row.required)
              ? t('v2.compWeekValue', {
                  completed: row.completed,
                  required: row.required,
                  time: formatDuration(row.score),
                })
              : formatDuration(row.score),
        caption,
        quest:
          args.p_kind === 'quest' ? { id: args.p_id, gridRevision: args.p_grid_revision } : null,
        loadCompanions: () => (context().owner === captured ? loadCompanions(args) : []),
        loadPage: (offset, limit) => {
          if (context().owner !== captured) throw Error('account_changed');
          // #1512: the week's general ranking was just read for the card; same window.
          if (args.p_kind === 'week' && args.p_scope === 'general' && offset === 0 && limit === 13)
            return weekPage(args.p_day);
          return loadPage({ ...args, p_offset: offset, p_limit: limit });
        },
      });
      boards.set(key, view);
      void view.load();
    }
    return boards.get(key).root;
  }
  // #1512: first page of the general ranking of one week, read once for the card and the
  // ranking it opens; kept with the week (30 s), never across accounts or weeks.
  function weekPage(monday) {
    const cache = dailyCache?.monday === monday ? dailyCache : null;
    if (cache?.page) return cache.page;
    const captured = account;
    const page = Promise.resolve(
      loadPage({
        p_kind: 'week',
        p_day: monday,
        p_scope: 'general',
        p_offset: 0,
        p_limit: 13,
      }),
    ).then((data) => {
      if (context().owner !== captured) throw Error('account_changed');
      return competitionPage(data, 0, 13);
    });
    if (cache) {
      cache.page = page;
      // A failed read is not kept: the next display or « Réessayer » reads again.
      page.catch(() => {
        if (cache.page === page) cache.page = null;
      });
    }
    return page;
  }
  // #1512: the whole card is one button that opens the week's ranking. The rank is the
  // general one of the selected week, shown only once read; never the day's rank.
  function weekCard(monday, current) {
    const card = button('v2-week-select v2-week-card', '', () => {
      state.tab = 'rankings';
      state.ranking = 'week';
      state.weekly = true;
      render();
    });
    card.dataset.competitionWeek = 'true';
    card.setAttribute('aria-pressed', String(state.weekly));
    const cup = el('span', 'v2-week-cup');
    cup.setAttribute('aria-hidden', 'true');
    cup.innerHTML = TROPHY;
    const copy = el('span', 'v2-week-copy');
    const rank = el('span', 'v2-week-rank', t('v2.weekCardLoading'));
    rank.dataset.weekRank = 'loading';
    copy.append(el('strong', 'v2-week-title', t('daily.weekRanking')), rank);
    const see = el('span', 'v2-week-see', t('v2.weekCardSee'));
    if (state.weekly) weekSeen.write();
    else if (!weekSeen.read()) see.classList.add('is-new');
    card.append(cup, copy, see);
    const show = (kind, text) => {
      if (!current()) return;
      rank.dataset.weekRank = kind;
      rank.textContent = text;
    };
    weekPage(monday).then(
      (page) => {
        const place = page.personal?.place;
        if (Number.isSafeInteger(place) && place >= 1 && page.participants >= 1)
          show(
            'ranked',
            t('v2.weekCardRank', {
              rank: t('daily.ordinal', { count: place }, { type: 'ordinal' }),
              count: page.participants,
            }),
          );
        else show('unranked', t('v2.weekCardDiscover'));
      },
      () => show('unavailable', t('v2.weekCardDiscover')),
    );
    return card;
  }
  function selectedPack() {
    return (
      getPacks().find((p) => p.id === state.pack && p.accessible) ??
      getPacks().find((p) => p.id === getPackId() && p.accessible) ??
      getPacks().find((p) => p.accessible)
    );
  }
  // #1617: « Mon ciel » draws its own pages; the boards stay those of this screen.
  const skyUi = () => ({
    sheet,
    render,
    trophy: TROPHY,
    scopes: () => scopeButtons(render),
    board: (id) => board({ p_kind: 'adventure', p_id: id, p_scope: state.scope }),
  });
  const inSky = (hub) =>
    !!hub.sky && state.tab === 'rankings' && state.ranking === 'sky' && hub.sky.detail();
  function header() {
    const target = headerTarget() || sheet;
    if (state.mode === 'challenges') {
      const hub = readHub();
      if (hub && inSky(hub))
        target.replaceChildren(
          button('v2-competition-back', '\u2039 ' + t('sky.title'), () => hub.sky.back(skyUi())),
        );
      else if (hub && target !== sheet)
        target.replaceChildren(el('strong', '', t('nav.competition')));
      return;
    }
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
    const quests = questsOf(pack);
    const quest = state.view === 'quest' ? quests[state.quest] : null;
    const modes = el('div', 'v2-ranking-tabs');
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', t('v2.rankingMode'));
    for (const [view, label] of [
      ['board', 'v2.rankingAdventure'],
      ['quest', 'v2.detailQuestsTitle'],
    ]) {
      const tab = button('', t(label), () => {
        if (state.view === view) return;
        state.view = view;
        state.quest = 0;
        render();
      });
      tab.dataset.competitionView = view;
      tab.disabled = view === 'quest' && !quests.length;
      tab.setAttribute('aria-pressed', String(state.view === view));
      modes.append(tab);
    }
    sheet.append(el('h3', '', adventureName(pack)), modes);
    if (quest) {
      const arrows = el('div', 'v2-competition-adventure');
      for (const delta of [-1, 1]) {
        const next = state.quest + delta;
        const arrow = button('v2-sky-step', delta < 0 ? '‹' : '›', () => step(delta));
        arrow.disabled = !quests[next];
        arrow.setAttribute(
          'aria-label',
          t('v2.compQuest', { number: (quests[next] ? next : state.quest) + 1 }),
        );
        if (delta === 1)
          arrows.append(el('strong', '', t('v2.compQuest', { number: state.quest + 1 })));
        arrows.append(arrow);
      }
      sheet.append(arrows);
    }
    sheet.append(
      scopeButtons(render),
      board(
        quest
          ? {
              p_kind: 'quest',
              p_id: quest.id,
              p_grid_revision: quest.gridRevision ?? 0,
              p_scope: state.scope,
            }
          : { p_kind: 'adventure', p_id: pack.id, p_scope: state.scope },
      ),
    );
    const invite = nicknameInvite();
    if (invite) sheet.append(invite);
    if (quest && canReplay(quest))
      sheet.append(
        button('v2-competition-primary', t('results.replay'), () => {
          if (canReplay(quest)) onReplay(quest);
        }),
      );
  }
  function step(delta) {
    if (state.mode !== 'rankings') return false;
    const pack = selectedPack();
    if (!pack) return false;
    if (state.view === 'quest') {
      const next = state.quest + delta;
      if (!questsOf(pack)[next]) return true;
      state.quest = next;
    } else {
      const next = rankingAdventure(getPacks(), pack.id, delta);
      if (!next) return true;
      state.pack = next.id;
    }
    render();
    return true;
  }
  // #1598: « Défi du jour · Duels · Classements », then « Semaine · Mois · Carrière · Mon ciel » (#1617).
  function tabs(level, label, items, selected, choose) {
    const group = el('div', 'v2-ranking-tabs');
    group.classList.add('is-hub', level);
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t(label));
    for (const [key, text, count, hint] of items) {
      const tab = button('', t(text), () => {
        if (key !== selected) choose(key);
      });
      tab.dataset.competitionTab = key;
      tab.setAttribute('aria-pressed', String(key === selected));
      if (hint) tab.append(el('small', '', t(hint)));
      if (count !== undefined) tab.append(el('span', 'v2-tab-count', count ? String(count) : ''));
      group.append(tab);
    }
    return group;
  }
  function choose(tab, ranking = 'week') {
    // « Défi du jour » always comes back to today, where it can be played.
    if (tab === 'day') state.day = state.monday = null;
    state.tab = tab;
    state.ranking = ranking;
    state.before = null;
    render();
    sheet.querySelector(`[data-competition-tab="${tab}"]`)?.focus({ preventScroll: true });
  }
  // Draws the tabs; true when the tab is not one of the two drawn by challenges().
  function hubPage(hub) {
    const career = hub.career();
    if (!career && state.ranking !== 'sky') state.ranking = 'week';
    if (!hub.sky && state.ranking === 'sky') state.ranking = 'week';
    state.weekly = state.tab === 'rankings' && state.ranking === 'week';
    if (inSky(hub)) {
      const name = el('h2', 'visually-hidden', t('v2.compRankings'));
      name.id = 'v2CompetitionTitle';
      sheet.append(name);
      hub.sky.draw(skyUi());
      return true;
    }
    sheet.append(
      tabs(
        'is-pages',
        'nav.competition',
        [
          ['day', 'daily.title'],
          ['duels', 'nav.duels', hub.duels.count()],
          ['rankings', 'v2.compRankings'],
        ],
        state.tab,
        (tab) => choose(tab),
      ),
    );
    if (state.tab === 'day') return false;
    if (state.tab === 'rankings') {
      if (career || hub.sky)
        sheet.append(
          tabs(
            'is-rankings',
            'v2.compRankings',
            [
              ['week', 'nav.week', undefined, 'nav.hintChallenges'],
              ...(career
                ? [
                    ['month', 'nav.month', undefined, 'nav.hintXp'],
                    ['career', 'nav.career', undefined, 'nav.hintXp'],
                  ]
                : []),
              ...(hub.sky ? [['sky', 'sky.title']] : []),
            ],
            state.ranking,
            (ranking) => {
              choose('rankings', ranking);
              sheet
                .querySelector(`[data-competition-tab="${ranking}"]`)
                ?.focus({ preventScroll: true });
            },
          ),
        );
      if (state.ranking === 'week') return false;
    }
    const title = el('h2', 'visually-hidden', t('nav.competition'));
    title.id = 'v2CompetitionTitle';
    sheet.append(title);
    if (state.tab === 'duels') {
      const host = el('section', 'v2-duels');
      sheet.append(host);
      hub.duels.mount(host);
      return true;
    }
    if (state.ranking === 'sky') {
      hub.sky.draw(skyUi());
      return true;
    }
    const scope = state.ranking,
      key = 'career:' + scope;
    if (!boards.has(key)) {
      const view = career(scope);
      boards.set(key, view);
      void view.load();
    }
    const host = el('div', 'voyager-career');
    host.append(boards.get(key).root);
    sheet.append(
      el('h3', '', t(scope === 'month' ? 'voyager.careerMonth' : 'voyager.career')),
      el('p', 'v2-competition-note', t('voyager.careerNote')),
      host,
    );
    return true;
  }
  function duelsRow(count) {
    const row = button('v2-duels-row', '', () => choose('duels'));
    row.append(el('strong', '', t('nav.duelsWaiting', { count })), el('span', '', '›'));
    row.lastChild.setAttribute('aria-hidden', 'true');
    return row;
  }
  async function challenges() {
    const invite = guestInvite();
    if (invite) {
      invite(sheet);
      return;
    }
    const hub = readHub();
    if (hub && hubPage(hub)) return;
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
          state.before = null;
          render();
        });
        step.disabled = !day;
        step.setAttribute('aria-label', t(label));
        if (delta < 0) period.append(step, weekLabel(state.monday));
        else period.append(step);
      }
      if (!hub) (headerTarget() || sheet).replaceChildren(period);
      const reusable = dailyCache?.monday === state.monday && Date.now() - dailyCache.at < 30000;
      const week = reusable ? dailyCache.week : await loadWeek(state.monday);
      if (!current()) return;
      if (!reusable) dailyCache = { monday: state.monday, week, days: new Map(), at: Date.now() };
      const cache = dailyCache;
      // #1152: a day ahead of the official Paris day is not open; nothing is read for it.
      const future = !state.weekly && state.day > today.day;
      const data =
        state.weekly || future
          ? null
          : cache.days.has(state.day)
            ? cache.days.get(state.day)
            : await loadDaily(state.day);
      if (!current()) return;
      if (!state.weekly && !future) cache.days.set(state.day, data);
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
      const view = weekBoardState(week, today.day);
      const chrono = view.scoring === 'chrono';
      const counted = chrono && view.rule === 'count';
      const dayName = (day, options) =>
        new Intl.DateTimeFormat(locale(), { ...options, timeZone: 'UTC' }).format(
          new Date(day + 'T12:00:00Z'),
        );
      const selector = el('div', 'v2-dates');
      // #1598: always shown, right under the challenge or its result, above the days.
      if (!hub || !state.weekly) selector.append(weekCard(state.monday, current));
      else weekSeen.write();
      if (hub) selector.append(period);
      const dates = el('div', 'v2-date-days');
      for (const item of view.days) {
        const day = item.day;
        const date = button('', '', () => {
          // #1152: « Retour » from a day not open yet restores what was shown before it.
          if (day > today.day && (state.weekly || state.day <= today.day))
            state.before = { day: state.day, weekly: state.weekly };
          state.day = day;
          state.weekly = false;
          render();
        });
        date.append(
          el('small', 'v2-date-name', dayName(day, { weekday: 'short' })),
          el('strong', 'v2-date-number', dayName(day, { day: 'numeric' })),
        );
        // #1101: a green check when done, a red cross when missed, nothing ahead.
        const mark = el(
          'span',
          'v2-date-mark',
          item.mark === 'done' ? '✓' : item.mark === 'missed' ? '✕' : '',
        );
        mark.setAttribute('aria-hidden', 'true');
        date.append(mark);
        date.setAttribute(
          'aria-label',
          formatDailyDate(day, locale()) +
            (item.mark
              ? ' · ' + t(item.mark === 'done' ? 'v2.compDayDone' : 'v2.compDayMissed')
              : ''),
        );
        date.dataset.dailyDay = day;
        if (item.mark) date.dataset.mark = item.mark;
        date.setAttribute('aria-pressed', String(!state.weekly && state.day === day));
        dates.append(date);
      }
      selector.append(dates);
      const isToday = state.day === today.day;
      if (!hub) sheet.append(selector);
      else if (!state.weekly) {
        sheet.append(selector);
        if (isToday && !done && hub.duels.count()) sheet.append(duelsRow(hub.duels.count()));
      }
      const selected = view.days.find((d) => d.day === state.day);
      const heading = el('div', 'v2-competition-heading');
      heading.append(
        el(
          'h3',
          '',
          state.weekly
            ? t(chrono ? 'v2.compWeekGeneral' : 'daily.weekRanking')
            : formatDailyDate(state.day, locale()),
        ),
      );
      if (state.weekly && chrono && !view.closed) {
        const chip = el('span', 'v2-competition-chip', t('v2.compProvisional'));
        chip.dataset.provisional = 'true';
        heading.append(chip);
      }
      if (!state.weekly && selected?.mark === 'missed')
        heading.append(el('span', 'v2-competition-chip', t('v2.compDayMissedChip')));
      // #1057: Advent dressing of the existing heading only (presentation, no data).
      // A day outside the event never gets a case number; the season CSS applies
      // only while the event runs (body[data-seasonal], 1–24 December, Paris).
      // The Advent names exist in French, English and Spanish only (#1571).
      const advent = state.weekly ? null : dailyPresentation(state.day, publishedLocale(locale()));
      if (advent?.event) {
        heading.dataset.advent = 'day';
        if (selected?.mark !== 'missed') {
          // Compact and language-neutral on screen (« ✧ 2/24 »); the label says it in full.
          const index =
            Math.round((Date.parse(state.day) - Date.parse(advent.event.start)) / 864e5) + 1;
          const chip = el('span', 'v2-competition-chip v2-advent-chip', '✧ ' + index + '/24');
          chip.setAttribute('aria-label', advent.title + ', ' + advent.dayLabel);
          heading.append(chip);
        }
      } else if (state.weekly && view.days.some((d) => eventForDay(d.day))) {
        heading.dataset.advent = 'week';
      }
      if (heading.dataset.advent) sheet.dataset.advent = heading.dataset.advent;
      else delete sheet.dataset.advent;
      // #1353: the decor of that official day (weekly theme or day edition), as a chip of
      // the same heading. Presentation only; the Advent keeps its own dressing.
      if (!state.weekly && !advent?.event && selected?.mark !== 'missed') {
        const skin = dailySkin(state.day);
        applyDailySkinHeading(heading, skin && { ...skin, name: t(skin.nameKey) }, { document });
      }
      sheet.append(heading);
      if (hub && state.weekly) sheet.append(period);
      if (future) {
        // #1152: not an error to retry. No ranking, no attempt; same week and filters.
        const notice = el('section', 'v2-competition-future');
        notice.dataset.competitionFuture = state.day;
        const back = button('v2-competition-primary', t('v2.compFutureBack'), () => {
          const before = state.before;
          const known = !!before && weekMonday(before.day) === state.monday;
          state.before = null;
          state.weekly = known ? before.weekly : weekMonday(today.day) !== state.monday;
          state.day = known ? before.day : state.weekly ? state.monday : today.day;
          render();
        });
        back.dataset.competitionFutureBack = 'true';
        notice.append(el('p', '', t('v2.compFutureCopy')), back);
        sheet.append(notice);
        back.focus({ preventScroll: true });
        return;
      }
      if (state.weekly && chrono) {
        sheet.append(
          el(
            'p',
            'v2-competition-note',
            t(
              counted
                ? view.closed
                  ? 'v2.compWeekCountFinalNote'
                  : 'v2.compWeekCountLiveNote'
                : view.closed
                  ? 'v2.compWeekFinalNote'
                  : 'v2.compWeekLiveNote',
            ),
          ),
        );
        if (!view.ranked) {
          const progress = el('section', 'v2-week-progress');
          const count = el('p', 'v2-week-count');
          count.append(
            el('strong', '', view.completed + ' / ' + view.required),
            ' ' + t('v2.compWeekDone', { count: view.completed }),
          );
          const status = el('div', 'v2-week-status');
          status.append(
            el('strong', '', t(view.closed ? 'v2.compWeekUnranked' : 'v2.compWeekNotYet')),
          );
          // #1324: without any official result, say what gives a rank; the missing
          // days are no longer a condition.
          if (counted)
            status.append(
              el('small', '', t(view.closed ? 'v2.compWeekNoneDone' : 'v2.compWeekNeedOne')),
            );
          else if (view.missing.length)
            status.append(
              el(
                'small',
                '',
                t(view.closed ? 'v2.compWeekMissed' : 'v2.compWeekMissing', {
                  days: new Intl.ListFormat(locale(), { type: 'conjunction' }).format(
                    view.missing.map((d) => formatWeekday(d, locale())),
                  ),
                }),
              ),
            );
          progress.append(count, status);
          sheet.append(progress);
        }
      }
      if (!state.weekly && selected?.catchup) {
        // #1101: a missed day of this week, never started: Premium catches it up.
        const offer = el('section', 'v2-catchup');
        offer.dataset.catchup = selected.catchup;
        offer.append(
          el('h4', '', t(selected.catchup === 'offer' ? 'v2.catchupOffer' : 'v2.catchupTitle')),
        );
        const action =
          selected.catchup === 'offer'
            ? button('v2-catchup-premium', t('premium.discover'), () => {
                conceal();
                onPremium();
              })
            : button(
                'v2-competition-primary',
                t(selected.catchup === 'resume' ? 'v2.catchupResume' : 'v2.catchupPlay'),
                () => {
                  conceal();
                  onCatchup(state.day);
                },
              );
        action.dataset.competitionCatchup = selected.catchup;
        offer.append(action, el('small', '', t('v2.catchupDeadline')));
        sheet.append(offer);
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
      if (!state.weekly && Number.isFinite(score))
        own.append(el('strong', '', t('v2.compOfficialTime', { time: formatDuration(score) })));
      if (!state.weekly && rank)
        own.append(
          el(
            'span',
            '',
            t('daily.overallRank', {
              rank: t('daily.ordinal', { count: rank }, { type: 'ordinal' }),
            }),
          ),
        );
      if (!state.weekly && state.day <= today.day && run?.status === 'completed' && !run.catchup) {
        const training = button('v2-training-link', t('daily.training'), () => {
          conceal();
          onPlay(true, state.day);
        });
        training.dataset.competitionTraining = 'true';
        own.append(training);
      }
      if (own.childElementCount) sheet.append(own);
      if (hub && own.childElementCount && isToday && !state.weekly && run?.status === 'completed') {
        own.classList.add('is-done');
        own.prepend(el('h3', '', t('nav.dayDone')));
        selector.before(own);
      }
      sheet.append(scopeButtons(render));
      if (state.weekly && !chrono)
        sheet.append(
          el(
            'p',
            '',
            t(week?.days?.every((d) => d.final) ? 'daily.weekFrozen' : 'daily.weekPending'),
          ),
        );
      sheet.append(
        board(
          {
            p_kind: state.weekly ? 'week' : 'daily',
            p_day: state.weekly ? state.monday : state.day,
            p_scope: state.scope,
          },
          (page) =>
            page.participants > 0
              ? t(
                  state.weekly && counted
                    ? 'v2.compWeekCountCaption'
                    : state.weekly && chrono
                      ? 'v2.compWeekCaption'
                      : state.weekly
                        ? 'v2.compPointsCaption'
                        : 'v2.compDayCaption',
                  { count: page.participants },
                )
              : null,
          { counted: state.weekly && counted },
        ),
      );
    } catch {
      if (!current()) return;
      status.textContent = t('ranking.unavailable');
      sheet.append(button('v2-retry', t('app.retry'), render));
    }
  }
  // #1101: « 7–13 déc. » in the header; the full range stays the accessible name.
  function weekLabel(monday) {
    const full = formatWeekRange(monday, addDays(monday, 6), { t, locale: locale() });
    const label = el('strong', 'v2-period-label', full);
    try {
      const at = (day) => new Date(day + 'T12:00:00Z');
      const range = new Intl.DateTimeFormat(locale(), {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      });
      label.textContent = range.formatRange(at(monday), at(addDays(monday, 6)));
      label.setAttribute('aria-label', full);
    } catch {
      // Older engines keep the full range.
    }
    return label;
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
        scope: 'general',
        quest: null,
        tab: state.tab,
        ranking: state.ranking,
      };
      readHub()?.sky?.reset();
    }
  }
  function render() {
    generation++;
    syncContext();
    sheet.replaceChildren();
    header();
    if (state.mode === 'challenges') void challenges();
    else adventure();
  }
  function open({
    mode = 'challenges',
    adventureId = null,
    preserve = false,
    origin = null,
    day = null,
    week = null,
    tab = null,
    ranking = null,
  } = {}) {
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
      // Défis opens on today's challenge (or the given day), where it can be played;
      // the week's ranking only when a week is asked for (« Ma semaine », #1151).
      state.weekly = !!week && !day;
      state.tab = tab ?? (state.weekly ? 'rankings' : 'day');
      state.ranking = ranking ?? 'week';
      readHub()?.sky?.reset();
      if (day) {
        state.day = day;
        state.monday = weekMonday(day);
      }
      // #1151: a given week (« Ma semaine » from a result) opens on that week.
      if (week && !day) {
        state.day = week;
        state.monday = weekMonday(week);
      }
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
  attachSwipe(sheet, step);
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
    // #1598: the number of duels to play, once it is known or has changed.
    refreshCount() {
      const hub = root.hidden || state.mode !== 'challenges' ? null : readHub();
      const badge = hub && sheet.querySelector('.v2-tab-count');
      if (badge) badge.textContent = hub.duels.count() ? String(hub.duels.count()) : '';
    },
  };
}
