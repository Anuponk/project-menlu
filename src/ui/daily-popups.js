// #1323 · The one place that decides when a daily pop-up may open: the morning recap
// first, then the week closure. Start-up, return to the foreground, the Paris day
// change, a closed window and Mon ciel all ask the same idempotent check, so a page
// kept alive overnight behaves like a fresh start. Never a second path beside it.

// A request frozen with the page may never settle: it must not hold the day for ever.
export const DAILY_READ_TIMEOUT_MS = 20_000;
// Short retries after a failed read (the radio is often not back yet on resume).
export const POPUP_RETRY_MS = Object.freeze([2_000, 8_000, 30_000]);
// Retries spent: ordinary events stay quiet this long; a real return tries at once.
export const POPUP_REST_MS = 300_000;
export const DISCOVERY_RETRY_MS = Object.freeze([2_000, 8_000, 30_000, 60_000, 300_000]);

export function withTimeout(promise, ms = DAILY_READ_TIMEOUT_MS) {
  let timer = null;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('daily_read_timeout')), ms);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// Delays before the next attempt. Past the last one: it repeats, or null when bounded.
export function createRetryDelays(delays, { bounded = false } = {}) {
  let index = 0;
  return {
    next() {
      if (bounded && index >= delays.length) return null;
      return delays[Math.min(index++, delays.length - 1)];
    },
    reset() {
      index = 0;
    },
  };
}

// fresh(): the challenge read last has not closed yet. refresh() reads it
// (memoized by the caller) and calls decide() once it is known. refresh({force}) : only
// a real return may skip the delay that follows a failed read.
export function createDailyPopups({
  fresh,
  ready,
  refresh,
  morning,
  recaps,
  reminder = null,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  now = () => Date.now(),
}) {
  const retry = createRetryDelays(POPUP_RETRY_MS, { bounded: true });
  let running = null,
    again = false,
    timer = null,
    restUntil = 0;
  const cancel = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    restUntil = 0;
  };
  async function once() {
    // Yesterday's data never decides anything: the closure would overtake the recap.
    if (!fresh()) return;
    // A failed read is being waited out: other events must not multiply the calls.
    if (now() < restUntil) return;
    const outcome = await morning.wake();
    if (outcome === 'done') {
      cancel();
      retry.reset();
      await recaps.wake();
      // #1520: last, and only over a Mon ciel that both left free.
      await reminder?.wake();
    } else if (outcome === 'retry') {
      const delay = retry.next();
      cancel();
      restUntil = now() + (delay ?? POPUP_REST_MS);
      if (delay !== null)
        timer = setTimer(() => {
          cancel();
          void check();
        }, delay);
    }
  }
  // Simultaneous events share one run; one more follows when something changed meanwhile.
  function decide() {
    // An account change is honoured at once, even during a read or while nothing may open.
    recaps.sync();
    morning.sync();
    reminder?.sync();
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      do {
        again = false;
        await once();
      } while (again);
    })().finally(() => {
      running = null;
    });
    return running;
  }
  function check() {
    if (!fresh() && ready()) return refresh({ force: false });
    return decide();
  }
  // A real return of the player: failures before it no longer count.
  function foreground() {
    cancel();
    retry.reset();
    return refresh({ force: true });
  }
  return { check, decide, foreground };
}

// Closing a window over Mon ciel frees it without any page event. Only the dialogs
// themselves are observed (never the board), and a burst of changes is one call.
export function watchDialogs({
  document,
  notify,
  Observer = globalThis.MutationObserver,
  delay = 250,
}) {
  const selector = '[role="dialog"],[role="alertdialog"]';
  const options = { attributes: true, attributeFilter: ['hidden', 'class', 'style'] };
  let timer = null;
  const changed = () => {
    if (timer !== null) return;
    timer = setTimeout(() => {
      timer = null;
      notify();
    }, delay);
  };
  const dialogs = new Observer(changed);
  for (const node of document.querySelectorAll(selector)) dialogs.observe(node, options);
  const added = new Observer((records) => {
    let relevant = false;
    for (const record of records) {
      for (const node of record.addedNodes)
        if (node.matches?.(selector)) {
          dialogs.observe(node, options);
          relevant = true;
        }
      for (const node of record.removedNodes) if (node.matches?.(selector)) relevant = true;
    }
    if (relevant) changed();
  });
  added.observe(document.body, { childList: true });
}
