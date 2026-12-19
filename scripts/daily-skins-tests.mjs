// #1353 · Decor of the Défi du jour: calendar, priority, official day, catalogue, readable
// banner, separation from the challenge itself, and the drawing helpers on a fake page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  DAILY_SKINS,
  DAILY_SKIN_DAYS,
  DAILY_SKIN_WEEKS,
  dailySkin,
  dailySkinPeriod,
  mondayOf,
} from '../src/campaign/daily-skins.js';
import {
  civilDay,
  dailyPresentation,
  eventForDay,
  validDay,
} from '../src/campaign/seasonal-events.js';
import fr from '../src/ui/locales/fr/daily.js';
import en from '../src/ui/locales/en/daily.js';
import es from '../src/ui/locales/es/daily.js';
import {
  DAILY_SKIN_MOTIFS,
  DAILY_SKIN_VICTORY_MS,
  applyDailySkinBanner,
  applyDailySkinHeading,
  applyDailySkinResult,
  playDailySkinVictory,
} from '../src/ui/daily-skin.js';

const id = (day, ...rest) => dailySkin(day, ...rest)?.id ?? null;
// The decor as the screens receive it: its name read in the player's catalogue.
const NAMES = { fr, en, es };
const named = (day, locale = 'fr') => {
  const skin = dailySkin(day);
  return skin && { ...skin, name: NAMES[locale][skin.nameKey] };
};

test('#1353 calendar: 24 → 25 → 26 → 28 December, 31 December → 1 → 2 January, first Mondays', () => {
  const expected = {
    '2026-12-23': null,
    '2026-12-24': null, // last day of the Advent, which keeps its own look
    '2026-12-25': 'christmas',
    '2026-12-26': null,
    '2026-12-27': null,
    '2026-12-28': 'last-snowflakes',
    '2026-12-31': 'last-snowflakes',
    '2027-01-01': 'new-year',
    '2027-01-02': 'last-snowflakes',
    '2027-01-03': 'last-snowflakes',
    '2027-01-04': 'frosted-sky',
    '2027-01-10': 'frosted-sky',
    '2027-01-11': 'northern-lights',
    '2027-01-17': 'northern-lights',
    '2027-01-18': null, // not drawn yet: the challenge is shown as usual
    '2027-12-24': null,
    '2027-12-25': 'christmas',
    '2027-12-26': null,
  };
  for (const [day, skin] of Object.entries(expected)) assert.equal(id(day), skin, day);
  assert.equal(eventForDay('2026-12-24')?.id, 'advent-2026');
  assert.equal(eventForDay('2026-12-25'), null);
});

test('#1353 a day edition beats the week decor, which beats nothing', () => {
  const christmas = dailySkin('2026-12-25');
  assert.deepEqual(
    [christmas.kind, christmas.start, christmas.end],
    ['day', '2026-12-25', '2026-12-25'],
  );
  const newYear = dailySkin('2027-01-01');
  assert.equal(newYear.kind, 'day');
  const week = dailySkin('2027-01-02');
  assert.deepEqual([week.kind, week.start, week.end], ['week', '2026-12-28', '2027-01-03']);
  // The same Friday without its edition falls back to its week, and without a week to nothing.
  assert.equal(id('2027-01-01', { days: [] }), 'last-snowflakes');
  assert.equal(id('2027-01-01', { days: [], weeks: [] }), null);
  // An edition on a week that has a decor still wins for that day only.
  const options = { days: [{ day: '2027-01-06', skin: 'christmas' }] };
  assert.deepEqual(
    ['2027-01-05', '2027-01-06', '2027-01-07'].map((day) => id(day, options)),
    ['frosted-sky', 'christmas', 'frosted-sky'],
  );
});

test('#1353 the decor follows the official day (Europe/Paris), never the clock of the device', () => {
  // Paris passes midnight at 23:00 UTC in winter.
  assert.equal(id(civilDay(new Date('2026-12-24T22:59:59Z'))), null);
  assert.equal(id(civilDay(new Date('2026-12-24T23:00:00Z'))), 'christmas');
  assert.equal(id(civilDay(new Date('2026-12-25T22:59:59Z'))), 'christmas');
  assert.equal(id(civilDay(new Date('2026-12-25T23:00:00Z'))), null);
  assert.equal(id(civilDay(new Date('2026-12-31T23:00:00Z'))), 'new-year');
  assert.equal(id(civilDay(new Date('2027-01-03T23:00:00Z'))), 'frosted-sky');
  // A traveller whose own date already changed (or not yet) plays the same official day.
  const instant = new Date('2026-12-25T12:00:00Z');
  assert.equal(civilDay(instant, 'Pacific/Kiritimati'), '2026-12-26');
  assert.equal(civilDay(instant, 'Pacific/Pago_Pago'), '2026-12-25');
  assert.equal(id(civilDay(instant)), 'christmas');
  assert.equal(mondayOf('2027-01-03'), '2026-12-28');
  assert.equal(mondayOf('2027-01-04'), '2027-01-04');
  assert.equal(mondayOf('nope'), null);
});

test('#1353 a missing or broken decor never throws: the challenge is shown as usual', () => {
  for (const day of [null, undefined, '', 'bad', '2026-02-30', 20261225, {}])
    assert.equal(dailySkin(day), null);
  assert.equal(id('2027-01-05', { weeks: [{ monday: '2027-01-04', skin: 'not-drawn' }] }), null);
  assert.equal(id('2027-01-05', { weeks: [{ monday: '2027-01-04', skin: 'toString' }] }), null);
  assert.equal(dailySkin('2027-01-05', { weeks: null }), null);
  assert.equal(dailySkin('2027-01-05', { days: [null] }), null);
  assert.equal(dailySkin('2027-01-05', { skins: { 'frosted-sky': {} } }), null);
  assert.equal(dailySkinPeriod(null), '');
  assert.equal(dailySkinPeriod({ start: 'bad', end: 'bad' }), '');
  // The name is a key of the message catalogues, never a text of this module.
  assert.equal(dailySkin('2026-12-25').nameKey, 'daily.skinChristmas');
  assert.deepEqual(
    ['fr', 'en', 'es'].map((locale) => named('2026-12-25', locale).name),
    ['Joyeux Noël !', 'Merry Christmas!', '¡Feliz Navidad!'],
  );
});

test('#1353 catalogue: Mondays, no duplicate, known decors, three languages, drawn motifs', () => {
  const kinds = new Set(['snow', 'fireworks', 'aurora']);
  for (const [name, skin] of Object.entries(DAILY_SKINS)) {
    for (const catalogue of [fr, en, es]) {
      const label = catalogue[skin.nameKey];
      assert.ok(
        typeof label === 'string' && label.trim().length > 2 && label.length <= 20,
        name + ' ' + label,
      );
    }
    assert.ok(Object.hasOwn(DAILY_SKIN_MOTIFS, skin.motif), name + ' motif');
    assert.ok(kinds.has(skin.victory), name + ' victory');
    for (const color of [skin.from, skin.to, skin.accent, ...skin.colors])
      assert.match(color, /^#[0-9a-f]{6}$/, name);
    assert.ok(skin.colors.length >= 3, name);
  }
  for (const { monday, skin } of DAILY_SKIN_WEEKS) {
    assert.ok(
      validDay(monday) && new Date(monday + 'T12:00:00Z').getUTCDay() === 1,
      monday + ' is a Monday',
    );
    assert.ok(Object.hasOwn(DAILY_SKINS, skin), skin);
  }
  for (const { day, skin } of DAILY_SKIN_DAYS) {
    assert.ok(validDay(day), day);
    assert.ok(Object.hasOwn(DAILY_SKINS, skin), skin);
  }
  assert.equal(new Set(DAILY_SKIN_WEEKS.map((week) => week.monday)).size, DAILY_SKIN_WEEKS.length);
  assert.equal(new Set(DAILY_SKIN_DAYS.map((entry) => entry.day)).size, DAILY_SKIN_DAYS.length);
  // First batch of the ticket: Christmas, New Year, Ciel givré, Aurore boréale (+ Derniers flocons).
  assert.deepEqual(Object.keys(DAILY_SKINS).sort(), [
    'christmas',
    'frosted-sky',
    'last-snowflakes',
    'new-year',
    'northern-lights',
  ]);
  for (const motif of Object.values(DAILY_SKIN_MOTIFS)) {
    assert.match(motif, /^<svg viewBox="0 0 48 48"[^>]* aria-hidden="true">/);
    assert.doesNotMatch(motif, /href|url\(|<image|<script|NaN/);
  }
  assert.ok(
    Object.isFrozen(DAILY_SKINS) &&
      Object.isFrozen(DAILY_SKIN_WEEKS) &&
      Object.isFrozen(DAILY_SKIN_DAYS),
  );
});

// WCAG relative luminance and contrast ratio.
const luminance = (hex) => {
  const channel = (index) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test('#1353 the counters and the decor name stay readable on every banner (4.5:1 on both stops)', () => {
  const css = fs.readFileSync('src/ui/styles.css', 'utf8');
  // The colours of the texts that sit on the banner, read from the style sheet itself.
  const count = css.match(/\.v2-play-guardians #count\{[^}]*color:(#[0-9a-f]{6})/)[1];
  const time = css.match(/\.v2-play-clock #time\{[^}]*color:(#[0-9a-f]{6})/)[1];
  const label = css.match(/\.v2-play-guardians-label\{color:(#[0-9a-f]{6})\}/)[1];
  const period = css.match(/\.daily-skin-period\{[^}]*color:(#[0-9a-f]{6})/)[1];
  for (const [name, skin] of Object.entries(DAILY_SKINS))
    for (const stop of [skin.from, skin.to])
      for (const [what, color] of Object.entries({ count, time, label, period, name: skin.accent }))
        assert.ok(
          contrast(color, stop) >= 4.5,
          `${name} ${what} ${color} on ${stop}: ${contrast(color, stop).toFixed(2)}`,
        );
});

test('#1353 presentation only: title, campaign, hashtags, reminder and link ignore the decor', () => {
  for (const day of ['2026-12-25', '2026-12-28', '2027-01-01', '2027-01-04', '2027-01-11']) {
    assert.ok(dailySkin(day), day);
    for (const locale of ['fr', 'en', 'es']) {
      const presentation = dailyPresentation(day, locale);
      assert.equal(presentation.event, null, day);
      assert.equal(
        presentation.title,
        { fr: 'Défi du jour', en: 'Daily Challenge', es: 'Reto del día' }[locale],
      );
      assert.equal(presentation.campaign, 'daily_' + day);
      assert.equal(presentation.hashtags, '#Lumen #DefiDuJour #JeuDeLogique #Puzzle');
    }
  }
  const catalogue = fs.readFileSync('src/campaign/daily-skins.js', 'utf8');
  assert.deepEqual(
    [...catalogue.matchAll(/^import .*$/gm)].map((match) => match[0]),
    ["import { validDay } from './seasonal-events.js';"],
  );
  assert.doesNotMatch(
    catalogue.replace(/^\/\/.*$/gm, ''),
    /campaign|hashtag|marketing|push|quest|grid|score|rpc|fetch|Date\.now|new Date\(\)/i,
  );
  // The shared seasonal catalogue (game, Studio, exports, Edge) does not know the decors.
  assert.doesNotMatch(fs.readFileSync('src/campaign/seasonal-events.js', 'utf8'), /daily-skin/);
  // Only the game screen, its V2 bar and the Défis heading draw them: no sender, link,
  // page or post does.
  const users = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = dir + '/' + entry.name;
      if (entry.isDirectory()) walk(file);
      else if (
        /\.(js|mjs|ts|html)$/.test(entry.name) &&
        /daily-skins?\.js/.test(fs.readFileSync(file, 'utf8'))
      )
        users.push(file);
    }
  };
  for (const dir of ['src', 'supabase/functions', 'studio']) walk(dir);
  assert.deepEqual(users.sort(), [
    'src/ui/daily-skin.js',
    'src/ui/game-screen.js',
    'src/ui/v2-competition.js',
    'src/ui/v2-play.js',
  ]);
});

test('#1353 the days a decor stays, in the three languages', () => {
  const period = (day, locale) => dailySkinPeriod(dailySkin(day), locale).replace(/[   ]/g, ' ');
  assert.equal(period('2026-12-25', 'fr'), '25 décembre');
  assert.equal(period('2027-01-01', 'fr'), '1er janvier');
  assert.equal(period('2027-01-01', 'en'), 'January 1');
  assert.equal(period('2027-01-01', 'es'), '1 de enero');
  assert.match(period('2027-01-04', 'fr'), /^4\s?[–-]\s?10 janvier$/);
  assert.match(period('2027-01-12', 'en'), /^January 11\s?[–-]\s?17$/);
  assert.match(period('2027-01-12', 'es'), /^11\s?[–-]\s?17 de enero$/);
  // A week across two months names both, shortly.
  assert.match(period('2026-12-30', 'fr'), /^28 déc\.\s?[–-]\s?3 janv\.$/);
});

// A page reduced to what the helpers use.
function fakeDocument({ broken = false } = {}) {
  const element = (tag) => {
    const node = {
      tag,
      className: '',
      dataset: {},
      children: [],
      parent: null,
      attributes: {},
      textContent: '',
      innerHTML: '',
      style: {
        values: {},
        setProperty(name, value) {
          this.values[name] = value;
        },
        removeProperty(name) {
          delete this.values[name];
        },
      },
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      append(...nodes) {
        for (const child of nodes) {
          child.parent = node;
          node.children.push(child);
        }
      },
      prepend(...nodes) {
        for (const child of nodes.reverse()) {
          child.parent = node;
          node.children.unshift(child);
        }
      },
      remove() {
        if (!node.parent) return;
        node.parent.children.splice(node.parent.children.indexOf(node), 1);
        node.parent = null;
      },
      get isConnected() {
        return !!node.parent;
      },
      querySelector(selector) {
        const name = selector.replace(/^\./, '');
        const find = (list) => {
          for (const child of list) {
            if (child.className.split(' ').includes(name)) return child;
            const inner = find(child.children);
            if (inner) return inner;
          }
          return null;
        };
        return find(node.children);
      },
    };
    return node;
  };
  return {
    createElement(tag) {
      if (broken) throw Error('no DOM');
      return element(tag);
    },
    element,
  };
}

test('#1353 banner and result card: one block, rebuilt only on change, removed without a decor', () => {
  const document = fakeDocument();
  const head = document.element('div');
  const counters = document.element('div');
  head.append(counters);
  const skin = named('2026-12-25');
  assert.equal(applyDailySkinBanner(head, skin, { document, period: '25 décembre' }), true);
  assert.equal(head.dataset.dailySkin, 'christmas');
  assert.deepEqual(head.style.values, {
    '--daily-skin-from': skin.from,
    '--daily-skin-to': skin.to,
    '--daily-skin-accent': skin.accent,
  });
  assert.equal(head.children.length, 2);
  assert.equal(head.children[0], counters, 'the counters keep their place');
  const block = head.querySelector('.v2-play-skin');
  assert.equal(block.querySelector('.daily-skin-name').textContent, 'Joyeux Noël !');
  assert.equal(block.querySelector('.daily-skin-period').textContent, '25 décembre');
  assert.equal(block.querySelector('.daily-skin-motif').attributes['aria-hidden'], 'true');
  assert.equal(block.querySelector('.daily-skin-motif').innerHTML, DAILY_SKIN_MOTIFS.hat);
  // The bar is refreshed at every move: the same decor is not rebuilt.
  applyDailySkinBanner(head, skin, { document, period: '25 décembre' });
  assert.equal(head.querySelector('.v2-play-skin'), block);
  // Another language or another day replaces it.
  applyDailySkinBanner(head, named('2026-12-25', 'en'), { document, period: 'December 25' });
  assert.notEqual(head.querySelector('.v2-play-skin'), block);
  assert.equal(head.children.length, 2);
  assert.equal(head.querySelector('.daily-skin-name').textContent, 'Merry Christmas!');
  applyDailySkinBanner(head, named('2027-01-11'), { document });
  assert.equal(head.dataset.dailySkin, 'northern-lights');
  assert.equal(
    head.querySelector('.daily-skin-period'),
    null,
    'no period when the browser cannot format it',
  );
  // No decor: nothing is left behind.
  assert.equal(applyDailySkinBanner(head, null, { document }), false);
  assert.deepEqual([head.dataset, head.style.values, head.children], [{}, {}, [counters]]);

  const card = document.element('div');
  const trophy = document.element('div');
  card.append(trophy);
  assert.equal(
    applyDailySkinResult(card, named('2027-01-01'), { document, period: '1er janvier' }),
    true,
  );
  assert.equal(card.children[0].className, 'daily-result-skin', 'above the trophy');
  assert.equal(card.dataset.dailySkin, 'new-year');
  assert.equal(applyDailySkinResult(card, null, { document }), false);
  assert.deepEqual(card.children, [trophy]);

  // Défis: a chip of the day's heading, after the date, without the days.
  const heading = document.element('div');
  const date = document.element('h3');
  heading.append(date);
  assert.equal(applyDailySkinHeading(heading, named('2027-01-04'), { document }), true);
  assert.deepEqual(
    heading.children.map((child) => child.className),
    ['', 'v2-competition-chip v2-skin-chip'],
  );
  assert.equal(heading.querySelector('.daily-skin-name').textContent, 'Ciel givré');
  assert.equal(heading.querySelector('.daily-skin-period'), null);
  assert.equal(applyDailySkinHeading(heading, null, { document }), false);
  assert.deepEqual(heading.children, [date]);
});

test('#1353 a decor that cannot be drawn leaves the screen as it was', () => {
  const document = fakeDocument();
  const head = document.element('div');
  assert.equal(
    applyDailySkinBanner(head, { ...named('2026-12-25'), motif: 'not-drawn' }, { document }),
    false,
  );
  assert.equal(applyDailySkinBanner(head, { id: 'x' }, { document }), false);
  assert.equal(
    applyDailySkinBanner(head, dailySkin('2026-12-25'), { document }),
    false,
    'a decor without its translated name',
  );
  assert.equal(
    applyDailySkinBanner(head, { ...named('2026-12-25'), name: '  ' }, { document }),
    false,
  );
  assert.equal(applyDailySkinBanner(null, named('2026-12-25'), { document }), false);
  assert.deepEqual([head.dataset, head.children], [{}, []]);
  const broken = fakeDocument({ broken: true });
  assert.equal(applyDailySkinBanner(head, named('2026-12-25'), { document: broken }), false);
  assert.deepEqual([head.dataset, head.style.values, head.children], [{}, {}, []]);
  assert.equal(
    playDailySkinVictory(head, named('2026-12-25'), {
      document: broken,
      reducedMotion: () => false,
    }).playing(),
    false,
  );
  assert.equal(
    playDailySkinVictory(null, named('2026-12-25'), {
      document,
      reducedMotion: () => false,
    }).playing(),
    false,
  );
  assert.equal(
    playDailySkinVictory(head, null, { document, reducedMotion: () => false }).playing(),
    false,
  );
});

test('#1353 victory: a short layer that removes itself, and none with reduced animations', () => {
  const document = fakeDocument();
  const timers = [];
  const clock = { setTimeout: (run, delay) => timers.push({ run, delay }), clearTimeout() {} };
  for (const [day, kind, pieces] of [
    ['2026-12-25', 'snow', 16],
    ['2027-01-01', 'fireworks', 30],
    ['2027-01-11', 'aurora', 3],
  ]) {
    const card = document.element('div');
    card.append(document.element('h2'));
    const skin = named(day);
    const still = playDailySkinVictory(card, skin, {
      document,
      reducedMotion: () => true,
      ...clock,
    });
    assert.equal(still.playing(), false);
    assert.equal(card.children.length, 1, 'reduced animations: nothing is added');
    const animation = playDailySkinVictory(card, skin, {
      document,
      reducedMotion: () => false,
      ...clock,
    });
    const layer = card.children[0];
    assert.deepEqual(
      [layer.className, layer.dataset.kind, layer.attributes['aria-hidden']],
      ['daily-skin-victory', kind, 'true'],
    );
    assert.equal(layer.children.length, pieces);
    for (const piece of layer.children)
      assert.ok(skin.colors.includes(piece.style.values['--color']));
    assert.equal(animation.playing(), true);
    const timer = timers.pop();
    assert.equal(timer.delay, DAILY_SKIN_VICTORY_MS);
    assert.ok(DAILY_SKIN_VICTORY_MS <= 3500, 'short');
    timer.run();
    assert.equal(animation.playing(), false);
    assert.equal(card.children.length, 1);
    animation.clear();
  }
});

test('#1353 style sheet: layers take no room and no pointer, no flash, fixed when animations are reduced', () => {
  const css = fs.readFileSync('src/ui/styles.css', 'utf8');
  const rule = (selector) => {
    const start = css.indexOf(selector + '{');
    assert.notEqual(start, -1, selector);
    return css.slice(start + selector.length + 1, css.indexOf('}', start));
  };
  for (const selector of [
    'html[data-ux="v2"] #v2PlayHead.is-daily>.v2-play-skin',
    '.daily-skin-victory',
  ]) {
    assert.match(rule(selector), /position:absolute/);
    assert.match(rule(selector), /pointer-events:none/);
  }
  assert.match(
    css,
    /@media \(prefers-reduced-motion:reduce\)\{\.daily-skin-victory\{display:none\}/,
  );
  // Nothing of the decor targets the grid, its cells or the commands.
  const block = css.slice(css.indexOf('/* #1353'));
  assert.doesNotMatch(block, /#board|\.cell|\.actions|#time|#count|territor/);
  // No flash: every animation is a fade of small pieces, at most once, never a loop.
  assert.doesNotMatch(block, /infinite/);
  for (const [, frames] of block.matchAll(/@keyframes dailySkin\w+\{(.*)\}\s/g))
    assert.match(frames, /^0%\{opacity:0/);
});
