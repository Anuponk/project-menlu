// #1257 · Shared driver of the V2 « Mon ciel » screen for the browser suites, and the
// runner of independent blocks. The suites say what the player does (first constellation,
// next constellation, next adventure); the selectors of the screen live here only, so a
// change of the screen is followed in one place.

const CAROUSEL_TITLE = "v2Sky.querySelector('.v2-compact-carousel h3')";
const constellationArrow = (delta) =>
  `v2Sky.querySelector('[data-v2-constellation-step="${delta}"]:not(:disabled)')`;
const adventureArrow = (delta) =>
  `v2Sky.querySelector('.v2-sky-summary [data-v2-step="${delta}"]:not(:disabled)')`;

export function skyDriver({ evaluate, sleep }) {
  const settle = (ms) => (ms ? sleep(ms) : undefined);
  return {
    // « Constellation n / N » of the carousel, or null when the adventure shows none.
    page: () => evaluate(`${CAROUSEL_TITLE}?.textContent ?? null`),
    // Walks back to the first constellation of the adventure on screen.
    firstConstellation: () =>
      evaluate(
        `(()=>{for(let i=0;i<12&&!/ 1 [/]/.test(${CAROUSEL_TITLE}.textContent);i++)${constellationArrow(-1)}?.click()})()`,
      ),
    // One step of the constellation arrows; false when the arrow is missing or disabled.
    async stepConstellation(delta, wait = 0) {
      const moved = await evaluate(
        `(()=>{const b=${constellationArrow(delta)};b?.click();return !!b})()`,
      );
      await settle(wait);
      return moved;
    },
    // One step of the adventure arrows of the banner; false when it cannot move.
    async stepAdventure(delta, wait = 0) {
      const moved = await evaluate(
        `(()=>{const b=${adventureArrow(delta)};b?.click();return !!b})()`,
      );
      await settle(wait);
      return moved;
    },
  };
}

// Runs every block of a suite, whatever the others did: one pass lists every failure.
// Each block opens its own page, so a failed one leaves nothing to the next.
export function blockRunner({ log = console.error } = {}) {
  const failures = [];
  return {
    failures,
    async block(name, run) {
      try {
        await run();
      } catch (error) {
        failures.push(name);
        log(`✗ ${name}\n${error?.stack ?? error}\n`);
      }
    },
    // Throws once, at the end, when a block failed: the suite still exits in failure.
    report() {
      if (!failures.length) return;
      throw new Error(
        `${failures.length} block(s) failed:\n` + failures.map((name) => '  ✗ ' + name).join('\n'),
      );
    },
  };
}
