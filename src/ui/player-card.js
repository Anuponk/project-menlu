// #1547: the short card opened from a name in a ranking, « Défier » from a result, and
// the training duel against a virtual companion. Nothing is sent by the first tap: each
// action is its own button, and a challenge is confirmed with the grid and the time kept.
import { duelErrorKey } from '../campaign/player-duels.js';

export function createPlayerCard({
  document,
  t,
  duels,
  virtual,
  signedIn,
  onSignIn,
  resolveQuest,
  questLabel,
  // Quests open to a companion duel when the ranking has no grid of its own.
  playableQuests = () => [],
  formatDuration,
  onVirtualDuel,
  onShare,
}) {
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = [].concat(cls).join(' ');
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const root = el('div', ['social-overlay', 'player-card-overlay']);
  root.id = 'playerCard';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'playerCardTitle');
  const card = el('div', ['social-card', 'player-card']);
  root.append(card);
  document.body.append(root);
  let token = 0,
    origin = null,
    busy = false;

  function close() {
    token++;
    busy = false;
    if (root.hidden) return;
    root.hidden = true;
    card.replaceChildren();
    if (origin?.isConnected) origin.focus({ preventScroll: true });
    origin = null;
  }
  root.addEventListener('click', (event) => {
    if (event.target === root) close();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...card.querySelectorAll('button:not(:disabled),select')].filter((n) => !n.hidden);
    const edge = event.shiftKey ? items[0] : items.at(-1);
    if (items.length && document.activeElement === edge) {
      event.preventDefault();
      (event.shiftKey ? items.at(-1) : items[0]).focus();
    }
  });

  const button = (cls, text, action) => {
    const n = el('button', cls, text);
    n.type = 'button';
    n.onclick = action;
    return n;
  };
  // One screen of the card: title, optional lines, actions, then « Fermer ».
  function show({ title, lines = [], extra = [], actions = [], closeKey = 'app.close' }) {
    const heading = el('h2', '', title);
    heading.id = 'playerCardTitle';
    heading.tabIndex = -1;
    const status = el('p', 'player-card-status');
    status.setAttribute('role', 'status');
    const row = el('div', 'player-card-actions');
    row.append(...actions, button('player-card-close', t(closeKey), close));
    card.replaceChildren(
      heading,
      ...lines.filter(Boolean).map((line) => el('p', 'player-card-line', line)),
      ...extra,
      status,
      row,
    );
    root.hidden = false;
    heading.focus({ preventScroll: true });
  }
  const say = (text) => {
    const status = card.querySelector('.player-card-status');
    if (status) status.textContent = text;
  };
  const lock = (value) => {
    busy = value;
    for (const n of card.querySelectorAll('.player-card-actions button:not(.player-card-close),select')) n.disabled = value;
  };
  // One request at a time: a double tap never sends twice.
  async function run(task) {
    if (busy) return;
    const current = token;
    lock(true);
    say(t('playerCard.working'));
    try {
      const done = await task();
      if (current === token) done?.();
    } catch (error) {
      if (current === token) {
        lock(false);
        say(t(duelErrorKey(error)));
      }
      return;
    }
    if (current === token) lock(false);
  }
  function begin(from) {
    token++;
    busy = false;
    origin = from ?? document.activeElement;
    return token;
  }
  const timeLine = (best) =>
    t(best.assisted ? 'playerCard.keptAssisted' : 'playerCard.kept', { time: formatDuration(best.seconds) });

  // --- the grid of the duel ------------------------------------------------------
  function chooser(rows, onPick) {
    const label = el('label', 'player-card-choice', t('playerCard.chooseQuest'));
    const select = el('select');
    rows.forEach((row, index) => {
      const option = el('option', '', row.label);
      option.value = String(index);
      select.append(option);
    });
    select.onchange = () => onPick(rows[Number(select.value)]);
    label.append(select);
    return label;
  }

  // --- a player ------------------------------------------------------------------
  const FRIEND = { none: 'friends.add', incoming: 'friends.accept' };
  function playerView(target, data, notice = '') {
    const actions = [];
    const reachable = data.duel === 'open';
    if (data.ref && !data.blocked && data.duel !== 'closed') {
      if (FRIEND[data.friend])
        actions.push(
          button('player-card-friend', t(data.friend === 'incoming' ? FRIEND.incoming : 'playerCard.addFriend'), () =>
            run(async () => {
              const next = await duels.act(data.ref, 'friend', target.quest);
              return () =>
                playerView(target, next, t(next.friend === 'friends' ? 'friends.nowFriends' : 'friends.requestSent'));
            }),
          ),
        );
      if (reachable)
        actions.push(button(['primary', 'player-card-duel'], t('playerCard.challenge'), () => void prepare(target, data)));
    }
    if (data.ref)
      actions.push(
        button('player-card-block', t(data.blocked ? 'playerCard.unblock' : 'playerCard.block'), () =>
          run(async () => {
            const next = await duels.act(data.ref, data.blocked ? 'unblock' : 'block', target.quest);
            return () => playerView(target, next, t(next.blocked ? 'playerCard.blocked' : 'playerCard.unblocked'));
          }),
        ),
      );
    show({
      title: data.nickname,
      lines: [
        data.friend === 'friends' ? t('friends.state.friends') : '',
        data.friend === 'outgoing' ? t('friends.state.outgoing') : '',
        data.duel === 'self' ? t('playerCard.self') : '',
        data.duel === 'unavailable' || (data.duel === 'closed' && !data.blocked) ? t('playerCard.unavailable') : '',
        data.duel === 'friends_only' ? t('playerCard.friendsOnly') : '',
      ],
      actions,
    });
    if (notice) say(notice);
  }

  // The grid and the time are shown before anything is sent.
  async function prepare(target, data) {
    let quest = target.quest ? resolveQuest(target.quest) : null;
    let best = quest && Number.isSafeInteger(data.seconds) ? { seconds: data.seconds, assisted: data.assisted } : null;
    let rows = [];
    if (!quest) {
      await run(async () => {
        rows = (await duels.quests())
          .map((row) => {
            const known = resolveQuest({ id: row.quest_id, gridRevision: row.grid_revision });
            return known && { ...row, quest: known, label: questLabel(known) + ' · ' + formatDuration(row.seconds) };
          })
          .filter(Boolean);
        return () => {};
      });
      if (!rows.length) {
        say(t('playerCard.noQuest'));
        return;
      }
      quest = rows[0].quest;
      best = rows[0];
    }
    const back = button('player-card-back', t('playerCard.back'), () => playerView(target, data));
    if (!best) {
      show({
        title: t('playerCard.challengeTitle', { name: data.nickname }),
        lines: [questLabel(quest), t('playerCard.error.no_ranked_time')],
        actions: [back],
      });
      return;
    }
    const time = el('p', ['player-card-line', 'player-card-time'], timeLine(best));
    show({
      title: t('playerCard.challengeTitle', { name: data.nickname }),
      lines: [rows.length ? '' : questLabel(quest)],
      extra: [
        ...(rows.length
          ? [
              chooser(rows, (row) => {
                quest = row.quest;
                best = row;
                time.textContent = timeLine(row);
              }),
            ]
          : []),
        time,
      ],
      actions: [
        button(['primary', 'player-card-send'], t('playerCard.send'), () =>
          run(async () => {
            const next = await duels.act(data.ref, 'challenge', quest);
            return () =>
              playerView(
                target,
                next,
                t(next.result === 'already_sent' ? 'playerCard.alreadySent' : 'playerCard.sent', { name: next.nickname }),
              );
          }),
        ),
        back,
      ],
    });
  }

  // --- a virtual companion -------------------------------------------------------
  function companionView(target) {
    let quest = target.quest ? resolveQuest(target.quest) : null;
    const rows = quest ? [] : playableQuests().map((q) => ({ quest: q, label: questLabel(q) }));
    quest ??= rows[0]?.quest ?? null;
    show({
      title: target.nickname,
      lines: [
        target.quest && quest ? questLabel(quest) : '',
        target.quest && quest && target.seconds
          ? t('playerCard.companionTime', { time: formatDuration(target.seconds) })
          : '',
        t(quest ? 'playerCard.companionCopy' : 'playerCard.noQuest'),
      ],
      extra: rows.length
        ? [
            chooser(rows, (row) => {
              quest = row.quest;
            }),
          ]
        : [],
      actions: quest
        ? [
            button(['primary', 'player-card-duel'], t('playerCard.challenge'), () =>
              run(async () => {
                const duel = await virtual.create(target.companion, quest);
                return () => {
                  close();
                  onVirtualDuel(duel.challenge_id);
                };
              }),
            ),
          ]
        : [],
    });
  }

  function askSignIn(target) {
    show({
      title: target.nickname ?? t('playerCard.challenge'),
      lines: [t('playerCard.signIn')],
      actions: [
        button('primary', t('playerCard.signInAction'), () => {
          close();
          onSignIn(target);
        }),
      ],
    });
  }

  async function open(target) {
    const current = begin(target.origin);
    if (!signedIn()) return askSignIn(target);
    if (target.kind === 'review') return review(target);
    if (target.kind === 'companion') return companionView(target);
    show({ title: target.nickname, lines: [t('ranking.loading')] });
    try {
      const data = await duels.card(target.nickname, target.quest);
      if (current !== token) return;
      playerView(target, data);
      // #1598: « Défier » beside a friend goes straight to the grid and the time, then asks.
      if (target.intent === 'challenge' && data.ref && !data.blocked && data.duel === 'open') void prepare(target, data);
    } catch (error) {
      if (current === token) show({ title: target.nickname, lines: [t(duelErrorKey(error))] });
    }
  }

  // --- « Défier un ami » from a result already obtained ----------------------------
  async function review(target) {
    const current = token,
      quest = resolveQuest(target.quest),
      title = t('playerCard.friendTitle');
    show({ title, lines: [t('ranking.loading')] });
    let best;
    try {
      best = await duels.best(quest);
    } catch (error) {
      if (current === token) show({ title, lines: [t(duelErrorKey(error))] });
      return;
    }
    if (current !== token) return;
    if (!best?.available) {
      show({ title, lines: [questLabel(quest), t('playerCard.error.no_ranked_time')] });
      return;
    }
    show({
      title,
      lines: [questLabel(quest), timeLine(best), t('playerCard.friendCopy')],
      actions: [
        button(['primary', 'player-card-send'], t('playerCard.prepare'), () =>
          run(async () => {
            const made = await duels.best(quest, true);
            if (!made?.challenge_id) throw Error('no_ranked_time');
            return () => {
              close();
              onShare(made.challenge_id);
            };
          }),
        ),
      ],
    });
  }

  // « Accepter les défis de joueurs hors de mes amis », in « Amis et défis ».
  function mountPreference(host) {
    if (!host || !signedIn()) return;
    let box = host.querySelector('.player-card-preference');
    if (!box) {
      box = el('label', 'player-card-preference');
      const input = el('input');
      input.type = 'checkbox';
      input.disabled = true;
      box.append(input, el('span', '', t('playerCard.openToAll')));
      box.hidden = true;
      host.append(box);
    }
    const input = box.querySelector('input');
    const apply = (data) => {
      input.checked = data?.open_to_all !== false;
      input.disabled = false;
      box.hidden = false;
    };
    input.onchange = async () => {
      const wanted = input.checked;
      input.disabled = true;
      try {
        apply(await duels.preference(wanted));
      } catch {
        apply({ open_to_all: !wanted });
      }
    };
    duels.preference().then(apply, () => {});
  }
  return { open, close, mountPreference, root };
}
