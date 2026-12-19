// #1353 · Decor of the Défi du jour on the real page (shipped V2).
// 1. Official journey of a signed-in player, day by day (the page fixture of
//    daily-challenge-browser.mjs stands for the server): the decor follows the official day,
//    even from another time zone; the pinned grid, every box of the screen, the cells and
//    the attempt sent to the server are identical with and without a decor; the Advent keeps
//    its own look; reduced animations get the fixed decor and no animation.
// 2. Studio preview: every date of the acceptance list on the demonstration grid, the
//    result card of a guest on a small screen, and no request to the backend.
// LUMEN_SKIN_SHOTS=<directory> also writes a PNG of each decor (Studio, 390 × 720, French).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { connectBrowser } from './cdp-client.mjs';
import { officialDailyJourney } from './daily-challenge-browser.mjs';
import { dailySkin, dailySkinPeriod } from '../src/campaign/daily-skins.js';
import fr from '../src/ui/locales/fr/daily.js';

const cdp = await connectBrowser();
const { send, evaluate, errors } = cdp;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BASE = process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/';
const SHOTS = process.env.LUMEN_SKIN_SHOTS || '';
async function until(expression, label = expression) {
  for (let i = 0; i < 150; i++) {
    if (await evaluate(expression).catch(() => false)) return;
    await sleep(100);
  }
  throw Error('Timed out: ' + label);
}
const DECORS = [
  ['2026-12-25', 'christmas', 'snow'],
  ['2026-12-28', 'last-snowflakes', 'snow'],
  ['2027-01-01', 'new-year', 'fireworks'],
  ['2027-01-04', 'frosted-sky', 'snow'],
  ['2027-01-11', 'northern-lights', 'aurora'],
  // The yearly calendar: a mid-year week (moon and bats) and the Veillée after Christmas.
  ['2027-10-27', 'halloween-moon', 'stardust'],
  ['2027-12-26', 'christmas-eve', 'snow'],
];
// What a decor may never change: the day is the only difference between two attempts.
const untouched = (journey) => ({
  reg: journey.screen.reg,
  sol: journey.screen.sol,
  size: journey.screen.size,
  boxes: journey.screen.boxes,
  cells: journey.screen.cells,
  boardShadow: journey.screen.boardShadow,
  title: journey.screen.title,
  seasonal: journey.screen.seasonal,
  scroll: journey.screen.scroll,
  attempt: journey.attempt.map(({ name, args }) => ({
    name,
    args: Object.fromEntries(
      Object.entries(args).map(([key, value]) => [
        key,
        key === 'p_day' ? 'day' : key === 'p_seconds' ? typeof value : value,
      ]),
    ),
  })),
});

try {
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBlockedURLs', { urls: ['*supabase*'] });
  const results = [];

  // ---- 1. Official journey ----------------------------------------------------------
  const plain = {};
  for (const [width, height] of [
    [360, 640],
    [320, 568],
    [390, 844],
  ]) {
    const journey = await officialDailyJourney(cdp, BASE, { day: '2026-12-26', width, height });
    assert.deepEqual(
      [
        journey.screen.decor,
        journey.screen.name,
        journey.result.decor,
        journey.result.chip,
        journey.result.victory,
      ],
      [null, null, null, null, null],
      '26 December: no decor at ' + width,
    );
    assert.equal(journey.screen.title, 'Défi du jour');
    assert.deepEqual(
      journey.attempt.map((call) => call.name),
      ['lumen_daily_begin', 'lumen_daily_finish'],
    );
    assert.equal(journey.attempt[1].args.p_status, 'completed');
    plain[width] = untouched(journey);
  }
  for (const [day, id, kind] of DECORS) {
    const skin = dailySkin(day);
    const name = fr[skin.nameKey];
    // Christmas is also played from the other side of the date line: same official day.
    const timezone =
      id === 'christmas' ? 'Pacific/Kiritimati' : id === 'new-year' ? 'Pacific/Pago_Pago' : null;
    for (const [width, height] of id === 'christmas'
      ? [
          [360, 640],
          [320, 568],
          [390, 844],
        ]
      : [[360, 640]]) {
      const journey = await officialDailyJourney(cdp, BASE, { day, width, height, timezone });
      const where = day + ' at ' + width;
      assert.deepEqual(
        [journey.screen.decor, journey.screen.name, journey.screen.motif],
        [id, name, true],
        'banner ' + where,
      );
      assert.equal(journey.screen.apart, true, 'the decor covers no counter ' + where);
      assert.equal(journey.screen.inside, true, 'the decor stays inside the banner ' + where);
      if (width >= 380)
        assert.deepEqual(
          [journey.screen.period, journey.screen.periodShown],
          [dailySkinPeriod(skin, 'fr'), true],
          where,
        );
      else assert.equal(journey.screen.periodShown, false, 'narrow screen: the name only ' + where);
      assert.deepEqual(
        untouched(journey),
        plain[width],
        'grid, screen and attempt identical with the decor ' + where,
      );
      assert.equal(journey.attempt[1].args.p_day, day);
      assert.ok(journey.attempt[1].args.p_seconds <= 3, 'official time ' + where);
      assert.deepEqual(
        [journey.result.decor, journey.result.chip, journey.result.scroll],
        [id, name, false],
        'Défis ' + where,
      );
      assert.deepEqual(
        [
          journey.result.victory?.kind,
          journey.result.victory?.shown,
          journey.result.victory?.pointer,
          journey.result.victory?.pieces > 0,
        ],
        [kind, true, 'none', true],
        'victory animation ' + where,
      );
    }
    results.push({ day, decor: id, sameGridAndAttempt: true });
  }
  // The short animation removes itself.
  await until("!document.querySelector('.daily-skin-victory')", 'victory layer removed');

  // The Advent keeps its own title and look until its last day; no decor is added to it.
  const advent = await officialDailyJourney(cdp, BASE, { day: '2026-12-24' });
  assert.deepEqual(
    [
      advent.screen.decor,
      advent.screen.seasonal,
      advent.screen.title,
      advent.result.decor,
      advent.result.victory,
    ],
    [null, 'winter-stars', 'Défi de l’Avent', null, null],
  );
  assert.deepEqual(advent.screen.boxes, plain[360].boxes);
  results.push({ advent: 'unchanged on 24 December' });

  // From 2027 the Advent comes back every year: its title and look stay, and the decor of
  // the week dresses the game bar only (no result line, no Défis chip, no extra victory).
  const advent2027 = await officialDailyJourney(cdp, BASE, { day: '2027-12-08' });
  assert.deepEqual(
    [
      advent2027.screen.decor,
      advent2027.screen.name,
      advent2027.screen.seasonal,
      advent2027.screen.title,
      advent2027.result.decor,
      advent2027.result.chip,
      advent2027.result.victory,
    ],
    ['star-garland', 'Guirlande d’étoiles', 'winter-stars', 'Défi de l’Avent', null, null, null],
  );
  assert.deepEqual([advent2027.screen.apart, advent2027.screen.inside], [true, true]);
  assert.deepEqual(
    { ...untouched(advent2027), title: plain[360].title, seasonal: plain[360].seasonal },
    plain[360],
    'Advent 2027: grid, screen and attempt identical with the week decor',
  );
  assert.equal(advent2027.attempt[1].args.p_day, '2027-12-08');
  results.push({ advent2027: 'Advent title and look, week decor in the bar only' });

  // Reduced animations: the fixed decor, no animation.
  const calm = await officialDailyJourney(cdp, BASE, { day: '2027-01-01', reducedMotion: true });
  assert.deepEqual(
    [calm.screen.decor, calm.result.decor, calm.result.chip],
    ['new-year', 'new-year', 'Bonne année !'],
  );
  assert.equal(calm.result.victory, null, 'no animation when the player reduced them');
  assert.deepEqual(untouched(calm), plain[360]);
  results.push({ reducedMotion: 'fixed decor, no animation' });

  // The decor name follows the language; the challenge keeps its own name.
  for (const [locale, name, title] of [
    ['en', 'Merry Christmas!', 'Daily Challenge'],
    ['es', '¡Feliz Navidad!', 'Reto del día'],
  ]) {
    const journey = await officialDailyJourney(cdp, BASE, { day: '2026-12-25', locale });
    assert.deepEqual(
      [journey.screen.name, journey.screen.title, journey.result.chip],
      [name, title, name],
      locale,
    );
    assert.equal(journey.screen.apart && journey.screen.inside, true, locale);
    assert.deepEqual(journey.screen.boxes, plain[360].boxes, locale);
  }
  results.push({ locales: ['fr', 'en', 'es'] });

  // ---- 2. Studio preview --------------------------------------------------------------
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1000,
    height: 1200,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const frame = "document.getElementById('seasonal-preview')";
  const inFrame = (body) =>
    evaluate(`(()=>{const w=${frame}.contentWindow,d=${frame}.contentDocument;${body}})()`);
  async function studio(day, view = 'play', size = null) {
    await send('Page.navigate', { url: new URL('/studio/?date=' + day + '&lang=fr', BASE).href });
    await until(`!!${frame}?.contentWindow?.lumenStudioView`, 'Studio ' + day);
    if (size)
      await evaluate(
        `(()=>{const f=${frame};f.style.width='${size[0]}px';f.style.height='${size[1]}px';f.style.maxWidth='none';f.style.aspectRatio='auto'})()`,
      );
    if (view !== 'play') {
      await evaluate(
        `document.getElementById('view').value='${view}';document.getElementById('view').dispatchEvent(new Event('change'))`,
      );
      await until(
        `${frame}.contentWindow.location.search.includes('studioView=${view}')&&${frame}.contentDocument.getElementById('dailyResultModal')?.hidden===false`,
        'Studio ' + view + ' ' + day,
      );
      if (size)
        await evaluate(
          `(()=>{const f=${frame};f.style.width='${size[0]}px';f.style.height='${size[1]}px';f.style.maxWidth='none';f.style.aspectRatio='auto'})()`,
        );
    }
    await sleep(250);
  }
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    const clip = await evaluate(
      `(()=>{const f=${frame},r=f.getBoundingClientRect();return {x:r.left+scrollX+1,y:r.top+scrollY+1,width:f.clientWidth,height:f.clientHeight,scale:2}})()`,
    );
    const { data } = await send('Page.captureScreenshot', {
      format: 'png',
      clip,
      captureBeyondViewport: true,
    });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
  };
  // The acceptance list: 24 → 25 → 26 → 28 December, 31 December → 1 → 2 January, first Mondays.
  const calendar = [];
  for (const day of [
    '2026-12-24',
    '2026-12-25',
    '2026-12-26',
    '2026-12-28',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
    '2027-01-04',
    '2027-01-11',
    '2027-01-18',
    '2027-12-24',
    '2028-01-02',
  ]) {
    await studio(day);
    const seen = await inFrame(
      `const head=d.getElementById('v2PlayHead');return {decor:head.dataset.dailySkin??null,name:head.querySelector('.daily-skin-name')?.textContent??null,cells:d.querySelectorAll('#board .cell').length,playable:!d.getElementById('attemptMask').hidden||d.body.classList.contains('daily-mode'),backend:w.performance.getEntriesByType('resource').filter(entry=>entry.name.includes('supabase.co')).length}`,
    );
    assert.equal(seen.decor, dailySkin(day)?.id ?? null, 'Studio ' + day);
    assert.equal(seen.name, fr[dailySkin(day)?.nameKey] ?? null, 'Studio ' + day);
    assert.ok(seen.cells > 0 && seen.playable, 'the demonstration grid opens on ' + day);
    assert.equal(seen.backend, 0, 'the preview asks the backend nothing on ' + day);
    calendar.push(seen.decor);
    if (seen.decor && !calendar.slice(0, -1).includes(seen.decor)) await shot(seen.decor);
  }
  assert.deepEqual(calendar, [
    null,
    'christmas',
    null,
    'last-snowflakes',
    'last-snowflakes',
    'new-year',
    'last-snowflakes',
    'frosted-sky',
    'northern-lights',
    'star-shower',
    'christmas-eve',
    'last-snowflakes',
  ]);
  results.push({ studioCalendar: calendar });

  // The result card of a guest: same decor, short animation, never taller on a small phone.
  const card = (extra = '') =>
    inFrame(
      `const card=d.querySelector('#dailyResultModal .daily-card-theme'),strip=card.querySelector('.daily-result-skin'),layer=card.querySelector('.daily-skin-victory');return {decor:card.dataset.dailySkin??null,name:strip?.querySelector('.daily-skin-name')?.textContent??null,first:card.firstElementChild?.className??'',overflow:card.scrollHeight-card.clientHeight,height:Math.round(card.getBoundingClientRect().height),victory:layer?layer.dataset.kind:null,title:d.getElementById('dailyResultTitle').textContent${extra}}`,
    );
  for (const size of [
    [320, 568],
    [390, 720],
  ]) {
    await studio('2026-12-26', 'victory', size);
    const without = await card();
    assert.deepEqual([without.decor, without.name, without.victory], [null, null, null]);
    assert.ok(without.overflow <= 0, 'reference card fits at ' + size);
    await studio('2026-12-25', 'victory', size);
    const withDecor = await card();
    assert.deepEqual(
      [withDecor.decor, withDecor.name, withDecor.victory, withDecor.title],
      ['christmas', 'Joyeux Noël !', 'snow', without.title],
      'result card at ' + size,
    );
    assert.ok(
      withDecor.overflow <= 0,
      'the card still fits with the decor at ' + size + ': ' + withDecor.overflow,
    );
    if (size[1] <= 660)
      assert.ok(
        withDecor.height <= without.height,
        'small phone: the card is not taller (' + withDecor.height + ' vs ' + without.height + ')',
      );
    if (size[0] === 390) await shot('christmas-victory');
  }
  await studio('2027-01-01', 'victory');
  assert.deepEqual([(await card()).decor, (await card()).victory], ['new-year', 'fireworks']);
  await shot('new-year-victory');
  await until(
    `!${frame}.contentDocument.querySelector('.daily-skin-victory')`,
    'Studio victory layer removed',
  );
  assert.equal((await card()).name, 'Bonne année !', 'the fixed decor stays after the animation');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  await studio('2027-01-01', 'victory');
  assert.deepEqual(
    [(await card()).decor, (await card()).name, (await card()).victory],
    ['new-year', 'Bonne année !', null],
    'reduced animations in the Studio',
  );
  await send('Emulation.setEmulatedMedia', { features: [] });
  results.push({ guestResultCard: 'decor, short animation, fits at 320 × 568' });

  assert.deepEqual(errors, []);
  if (process.argv[2])
    fs.writeFileSync(process.argv[2], JSON.stringify({ results, physicalDevice: false }, null, 2));
  console.log(JSON.stringify(results));
} finally {
  await send('Browser.close').catch(() => {});
}
