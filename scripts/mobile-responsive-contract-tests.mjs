import fs from "node:fs";
import assert from "node:assert/strict";
const css=fs.readFileSync(new URL("../src/ui/styles.css",import.meta.url),"utf8");
const html=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
assert.match(html,/name="viewport"[^>]*viewport-fit=cover/);
// #1331: an installed iPhone app keeps an opaque status bar. With black-translucent the
// page runs under the status bar, WebKit sees no obscured top inset and drops the fixed
// header's colour extension, so iOS 26 paints its scroll-edge blur over the header's
// title and icons (WKWebView _updateFixedColorExtensionViews: insets.top <= 0 → fadeOut).
assert.match(html,/<meta name="apple-mobile-web-app-status-bar-style" content="black">/);
assert.doesNotMatch(html,/black-translucent/,"#1331: black-translucent lets iOS 26 blur the header");
assert.match(css,/\/\* #228 — Mobile viewport contract/);
const section=css.split("/* #228 — Mobile viewport contract")[1];
assert.match(section,/100svh/);
assert.match(section,/100dvh/);
assert.match(section,/safe-area-inset-bottom/);
assert.match(section,/overflow-y:auto/);
assert.match(section,/orientation:landscape/);
assert.match(section,/max-width:380px/);
assert.match(section,/\.actions button\{min-height:40px\}/);
assert.match(section,/\.tutorial-card,\.account-optin \.account-optin-card\{max-height:/);
console.log("PASS: #228 mobile responsive CSS contract");
