// LUMEN V2 · close a dialog by tapping outside it (#1094, EPIC #1081). V2 only.
// A tap that both starts and ends on the darkened backdrop of a listed, non full-screen
// dialog clicks that dialog's own close control (same focus return, same cleanup).
// Escape does the same on desktop. Confirmations, unsaved input, results, celebrations,
// tutorials and replay decisions are deliberately absent from the list. Dialogs that
// already close on their backdrop (Social, Classements, badge rules) keep their handler:
// this one acts only if the dialog is still open after them.

export const V2_DISMISSIBLE = Object.freeze({
  dailyWeekModal: 'dailyWeekClose',
  dailyHelpModal: 'dailyHelpClose',
  dailyIntro: 'dailyLeave',
  myChallengesModal: 'myChallengesClose',
  friendsModal: 'friendsClose',
  friendPickerModal: 'friendPickerClose',
  circlesModal: 'circlesClose',
  challengeShareModal: 'challengeShareClose',
  myReportsModal: 'myReportsClose',
  rulesModal: 'closeRulesModal',
});

// Pure decision (unit tested): close only a listed dialog, when the gesture started and
// ended on its own backdrop and the dialog is still open.
export function dismissTarget({ downOn, upOn, open = () => true } = {}) {
  if (!downOn || downOn !== upOn) return null;
  const id = downOn.id;
  if (!Object.hasOwn(V2_DISMISSIBLE, id) || !open(id)) return null;
  return V2_DISMISSIBLE[id];
}

export function installV2Dismiss({ document, active }) {
  const $ = (id) => document.getElementById(id);
  const open = (id) => {
    const el = $(id);
    return !!el && !el.hidden;
  };
  let downOn = null;
  document.addEventListener(
    'pointerdown',
    (event) => {
      downOn = active() && Object.hasOwn(V2_DISMISSIBLE, event.target?.id) ? event.target : null;
    },
    true,
  );
  // Bubble phase: the dialog's own handlers run first.
  document.addEventListener('click', (event) => {
    if (!active()) return;
    const close = dismissTarget({ downOn, upOn: event.target, open });
    downOn = null;
    if (!close) return;
    event.preventDefault();
    $(close)?.click();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !active()) return;
    // The last open listed dialog in the document is the top one.
    const top = Object.keys(V2_DISMISSIBLE)
      .filter(open)
      .map($)
      .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1))
      .at(-1);
    if (!top) return;
    event.preventDefault();
    $(V2_DISMISSIBLE[top.id])?.click();
  });
}
