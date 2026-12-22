// #1417: the server ranks a chapter from the ids of its adventures
// (lumen_commands.chapter_of_adventure, supabase/migrations/20261222200000_chapter_ranking_1417.sql).
// This mirror of that rule must give, for every published adventure, the chapter the
// catalogue gives it (one chapter per sky). Never connects.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CONTENT_PACKS } from '../src/campaign/content.js';
import { chapterOfSky } from '../src/campaign/chapters.js';

const serverRule = (adventure) =>
  adventure === 'base-real-sky' || adventure.startsWith('real-adventure-')
    ? 'chapter-01'
    : adventure.startsWith('imaginary-adventure-')
      ? 'chapter-02'
      : /^expansion-c[0-9]{2}-/.test(adventure)
        ? 'chapter-' + adventure.slice(11, 13)
        : null;

const sql = fs.readFileSync('supabase/migrations/20261222200000_chapter_ranking_1417.sql', 'utf8');
for (const needle of [
  "p_adventure='base-real-sky' or p_adventure like 'real-adventure-%' then 'chapter-01'",
  "p_adventure like 'imaginary-adventure-%' then 'chapter-02'",
  "p_adventure ~ '^expansion-c[0-9]{2}-' then 'chapter-'||substr(p_adventure,12,2)",
])
  assert(sql.includes(needle), 'the server rule changed: update this mirror: ' + needle);

assert(CONTENT_PACKS.length > 0);
for (const pack of CONTENT_PACKS)
  assert.equal(serverRule(pack.id), chapterOfSky(pack.skyId)?.id, 'chapter of ' + pack.id);
console.log(`chapter ranking: ${CONTENT_PACKS.length} adventures in their catalogue chapter`);
