// Drawings of chapters III to X, fetched one chapter at a time (#1266). The eight
// files weigh about 800 KB together: none is part of the start-up graph, and a chapter
// that is not published is never requested. Reading is synchronous (the screens draw
// in one pass); a drawing that is not there yet is requested and the listeners are told
// when its chapter arrives, so that the screen draws again.
import { publishedExpansionChapters } from './catalogue-origin.js';
import { expansionFigureIndex } from './expansion-figures.js';

const CONSTELLATION = /^expansion-c(\d\d)-p\d\d-k\d\d$/;

const chapterFile = (chapter) =>
  import(
    `../../content/catalogue/expansion/chapter-${String(chapter).padStart(2, '0')}-figures.json`,
    { with: { type: 'json' } }
  ).then((module) => module.default);

export function createExpansionFigureStore({
  chapters = publishedExpansionChapters,
  load = chapterFile,
} = {}) {
  const published = new Set(chapters);
  const ready = new Map();
  const pending = new Map();
  const listeners = new Set();

  // The chapter of a constellation, only when that chapter is published.
  function chapterOf(id) {
    const match = CONSTELLATION.exec(String(id ?? ''));
    const chapter = match ? Number(match[1]) : null;
    return chapter !== null && published.has(chapter) ? chapter : null;
  }

  // Resolves to true once the chapter can be drawn. A failure (offline, first visit) is
  // not remembered: the next request tries again.
  function ensure(chapter) {
    if (!published.has(chapter)) return Promise.resolve(false);
    if (ready.has(chapter)) return Promise.resolve(true);
    if (!pending.has(chapter))
      pending.set(
        chapter,
        Promise.resolve()
          .then(() => load(chapter))
          // A file that cannot be read whole is a failure like any other: never half a chapter.
          .then((file) => expansionFigureIndex(file))
          .then(
            (figures) => {
              ready.set(chapter, figures);
              pending.delete(chapter);
              for (const listener of [...listeners]) listener(chapter);
              return true;
            },
            () => {
              pending.delete(chapter);
              return false;
            },
          ),
      );
    return pending.get(chapter);
  }

  return Object.freeze({
    chapterOf,
    ensure,
    loaded: (chapter) => ready.has(chapter),
    // The whole drawing, or null while its chapter is on its way. Callers reveal it
    // through visibleFigure: nothing here knows what a player has earned.
    figure(id) {
      const chapter = chapterOf(id);
      if (chapter === null) return null;
      const figures = ready.get(chapter);
      if (figures) return figures.get(id) ?? null;
      void ensure(chapter);
      return null;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
}

export const expansionFigures = createExpansionFigureStore();
