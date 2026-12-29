// One screen of sky-navigation-browser-tests.mjs, in its own CI shard (see SKY_PARTS).
process.env.LUMEN_SKY_PART = '390';
await import('./sky-navigation-browser-tests.mjs');
