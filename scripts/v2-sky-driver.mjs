// #1257 · Shared driver of the V2 « Mon ciel » screen for the browser suites, and the
// runner of independent blocks. The suites say what the player does (first constellation,
// next constellation, next adventure); the selectors of the screen live here only, so a
// change of the screen is followed in one place.

const CAROUSEL_TITLE = "v2Sky.querySelector('.v2-compact-carousel h3')";
const constellationArrow = (delta) =>
  `v2Sky.querySelector('[data-v2-constellation-step="${delta}"]:not(:disabled)')`;

// #1315 (navigation, 12/12) · In-page helpers, to paste inside an evaluated function:
// an adventure is chosen on « Chapitres et aventures », reached from the single line at
// the top of Mon ciel. `skyNav.open(id)` and `skyNav.step(±1)` follow that path like a
// player does; a locked card is tapped like any other (its offer or its notice shows).
export const SKY_NAV = `const skyNav=(()=>{
  const sky=document.getElementById('v2Sky');
  const listed=()=>sky.dataset.view==='chapters';
  const back=()=>sky.querySelector('.v2-sky-back');
  const card=id=>id?sky.querySelector('.v2-adventure-card[data-adventure="'+id+'"]'):null;
  const current=()=>listed()?sky.querySelector('.v2-adventure-card[data-current="true"]')?.dataset.adventure??null:back()?.dataset.adventure??null;
  const shown=()=>listed()?null:back()?.dataset.adventure??null;
  const chapters=()=>[...sky.querySelectorAll('.v2-chapter-row[data-chapter]')].map(row=>({id:row.dataset.chapter,open:row.dataset.open==='true',state:row.dataset.state}));
  const opened=()=>chapters().find(row=>row.open)?.id??null;
  const list=()=>{if(!listed())back()?.click();return listed()};
  const expand=id=>{const row=chapters().find(entry=>entry.id===id);if(!row||row.state==='locked')return false;
   if(!row.open)sky.querySelector('.v2-chapter-row[data-chapter="'+id+'"] .v2-chapter-line')?.click();return opened()===id};
  const enter=id=>{const target=card(id)?.querySelector('.v2-adventure-open');target?.click();return !!target};
  const restore=(chapter,id)=>{if(chapter)expand(chapter);if(id)enter(id)};
  const open=id=>{if(shown()===id)return true;const from=current();if(!list())return false;const home=opened();
   if(!card(id))for(const row of chapters()){if(expand(row.id)&&card(id))break}
   if(enter(id))return true;restore(home,from);return false};
  const step=delta=>{const from=current();if(!list())return false;const home=opened(),here=card(from);
   const cards=here?[...here.parentElement.children]:[];let target=here?cards[cards.indexOf(here)+delta]:null;
   if(!target){const rows=chapters(),next=rows[rows.findIndex(row=>row.id===home)+delta];
    if(next&&expand(next.id)){const all=[...sky.querySelectorAll('.v2-chapter-row[data-open="true"] .v2-adventure-card')];target=delta>0?all[0]:all[all.length-1]}}
   if(!target){restore(home,from);return false}
   target.querySelector('.v2-adventure-open').click();return true};
  return {open,step,shown,current,list,listed,chapters,expand,card};
 })();`;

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
    // The adventure Mon ciel shows, or null on « Chapitres et aventures ».
    adventure: () => evaluate(`(()=>{${SKY_NAV}return skyNav.shown()})()`),
    // The next or previous adventure card, through « Chapitres et aventures »; false when
    // there is none that way (Mon ciel then shows the adventure it came from).
    async stepAdventure(delta, wait = 0) {
      const moved = await evaluate(`(()=>{${SKY_NAV}return skyNav.step(${delta})})()`);
      await settle(wait);
      return moved;
    },
    // Mon ciel on one adventure, chosen on its card; false when it has no card.
    async openAdventure(id, wait = 0) {
      const opened = await evaluate(
        `(()=>{${SKY_NAV}return skyNav.open(${JSON.stringify(id)})})()`,
      );
      await settle(wait);
      return opened;
    },
    // « Chapitres et aventures », from the line at the top of Mon ciel.
    async showChapters(wait = 0) {
      const listed = await evaluate(`(()=>{${SKY_NAV}return skyNav.list()})()`);
      await settle(wait);
      return listed;
    },
  };
}

// Runs every block of a suite, whatever the others did: one pass lists every failure.
// Each block opens its own page, so a failed one leaves nothing to the next.
export function blockRunner({ log = console.error } = {}) {
  const failures = [];
  // While working on one block: LUMEN_SKY_BLOCK=<regular expression> runs only the
  // blocks whose name matches. Unset (the quality gate), every block runs.
  const only = process.env.LUMEN_SKY_BLOCK ? new RegExp(process.env.LUMEN_SKY_BLOCK) : null;
  return {
    failures,
    async block(name, run) {
      if (only && !only.test(name)) return;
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
