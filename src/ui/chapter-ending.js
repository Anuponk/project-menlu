// What the end of a chapter says and plays (#1265, #1266). Pure: it reads the transition
// that is due (chapterTransitionDue), the celebration named by the content of chapters
// III to X when there is one, and returns the theme and the labels of the scene. It
// grants nothing, records nothing and knows no player.
//
// Chapters I and II have no celebration entry: their labels and their scene are the
// ones of #1175, unchanged. The words written for a chapter exist in French; another
// language reads the translated sentence of the catalogue instead.
export function chapterEnding({
  due,
  celebration = null,
  language = 'fr',
  t,
  replay = false,
  adventureName = '',
  // #1303: a solved quest of the open sky still lacks a badge.
  completeSky = false,
}) {
  const finale = !!due.finale;
  // Offered beside the usual choices of every chapter, the last one and the replay too.
  const complete = completeSky ? t('chapter.completeSky') : null;
  const finished = t(due.finished.titleKey + 'Finished');
  const later = t(replay ? 'fact.close' : finale ? 'chapter.backToSky' : 'chapter.later');
  const skip = t('chapter.skip');
  if (!celebration)
    return {
      theme: null,
      labels: {
        finished,
        next: finale ? t('chapter.finaleTitle') : t(due.next.titleKey),
        // The sentence of #1175 speaks of the real sky: it stays the one of Chapter I.
        copy: t(
          finale
            ? 'chapter.finaleCopy'
            : due.finished.number === 1
              ? 'chapter.transitionCopy'
              : 'chapter.endCopy',
        ),
        explore: finale ? null : t('chapter.explore', { name: adventureName }),
        ...(complete ? { complete } : {}),
        later,
        skip,
      },
    };
  const written = language === 'fr' ? celebration.chapterEnd : null;
  return {
    theme: celebration.theme,
    labels: {
      finished,
      next: finale ? t('chapter.finaleTitle') : t(due.next.titleKey),
      copy: finale
        ? (written?.finale?.copy ?? t('chapter.finaleCopy'))
        : (written?.closing ?? t('chapter.endCopy')),
      // The last chapter opens nothing: no adventure to explore, no offer.
      explore: finale ? null : t('chapter.explore', { name: adventureName }),
      ...(complete ? { complete } : {}),
      later,
      skip,
    },
  };
}

// What the end of a constellation or of an adventure of chapters III to X adds to the
// celebration of chapters I and II: a gesture, a fresco, and the line written for the
// adventure (French). Empty for any other constellation or adventure.
export function celestialEnding({
  celebration = null,
  kind,
  constellationId,
  packId,
  language = 'fr',
}) {
  if (!celebration) return {};
  if (kind === 'constellation') {
    const gesture = celebration.constellation(constellationId)?.gesture ?? null;
    return gesture ? { gesture } : {};
  }
  if (kind !== 'adventure') return {};
  const adventure = celebration.adventure(packId);
  if (!adventure) return {};
  return {
    fresco: adventure.fresco,
    ...(language === 'fr' ? { line: adventure.line } : {}),
  };
}
