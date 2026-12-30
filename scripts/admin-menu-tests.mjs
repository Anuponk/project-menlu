import {gameScreenSource} from './game-screen-source.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const src=gameScreenSource();
const styles=readFileSync(new URL('../src/ui/styles.css',import.meta.url),'utf8');
// #959: the administration entry is the last block of Mon espace; slice exactly that block.
const start=html.indexOf('id="administrationEntry"');
let end=-1;{let depth=0;for(const m of html.slice(html.lastIndexOf('<',start)).matchAll(/<(\/?)div\b[^>]*>/g)){depth+=m[1]?-1:1;if(!depth){end=html.lastIndexOf('<',start)+m.index+m[0].length;break}}}
assert(start>0&&end>start);
const panel=html.slice(start,end);
for(const id of ['administrationToggle','administrationPanel','qaAccountTools','qaAccountSwitch','qaAccountReset','qaPreviewStreakLoss','adminTools','adminDesktopCockpit','adminPreviewTools','adminPreviewMastery','adminPreviewChapter'])assert(panel.includes('id="'+id+'"'),id+' must be in Administration');
// #1566: Cockpit Central (/admin/) is the only administration screen: no in-game window, no « Ouvrir Analytics ».
for(const id of ['adminCockpitOpen','adminCockpit','adminAnalyticsAccess','analyticsSupportTools'])assert(!html.includes('id="'+id+'"'),id+' must be gone');
assert.doesNotMatch(html,/Ouvrir Analytics|data-analytics-(?:panel|section|navigation)/);
assert.match(panel,/<a id="adminDesktopCockpit"[^>]*href="\/admin\/"[^>]*hidden/,'the Cockpit Central link starts hidden');
assert.match(panel,/<div id="adminPreviewTools"[^>]*hidden/,'the previews start hidden');
const tools=src.slice(src.indexOf('function updateAdminTools(){'),src.indexOf('function cloudReconciliationMessage('));
assert.match(tools,/const analytics=hasInternalCapability\("analytics_cockpit"\)/);
assert.match(tools,/desktopCockpit\.hidden=!analytics/,'only the capability shows Cockpit Central');
assert.match(tools,/previews\.hidden=!analytics/,'only the capability shows the previews');
assert.match(tools,/box\.hidden=!\(analytics\|\|qaActive\)/);
assert.doesNotMatch(src,/adminCockpit|lumen_admin_cockpit\b|createAnalyticsNavigation|analyticsSupportTools/,'no code of the former window is left');
assert.doesNotMatch(src,/\.rpc\(\s*["']lumen_admin_/,'the game itself reads no administration report');
const previews=src.slice(src.indexOf('function setupAdminPreviews(){'),src.indexOf('setupAdminPreviews();'));
assert.match(previews,/if\(!hasInternalCapability\('analytics_cockpit'\)\)return/,'previews are refused without the capability');
assert.doesNotMatch(panel,/adminUnlimitedShards/);
assert.match(panel,/aria-expanded="false"/);
assert.match(src,/function syncAdministrationMenu\(\)/);
assert.match(src,/const visible=qaActive\|\|authorized/);
assert.match(src,/entry\.hidden=!visible/);
assert.match(src,/if\(!visible&&panel\)panel\.hidden=true/);
assert.match(src,/function syncMobileAuthUI\(\)\{\s*syncAdministrationMenu\(\)/);
assert.match(src,/function updateAdminTools\(\)\{\s*syncAdministrationMenu\(\)/);
assert.match(src,/adminToggle\.onclick=/);
assert.match(src,/if\(qaActive\)\{url\.searchParams\.delete\("qa"\)/);
assert.match(styles,/#administrationPanel\[hidden\]/);
// #1566: the former route (mails, bookmarks) opens Cockpit Central with the same section; the game does not start.
const {legacyAdminRedirect}=await import('../src/ui/legacy-admin-route.js');
assert.equal(legacyAdminRedirect({pathname:'/admin/analytics',search:'?section=support&days=30'}),'/admin/?section=support&days=30');
assert.equal(legacyAdminRedirect({pathname:'/admin/analytics/',search:''}),'/admin/');
for(const pathname of ['/','/admin/','/admin/analyticsx','/x/admin/analytics'])assert.equal(legacyAdminRedirect({pathname,search:'?section=sync'}),null,pathname);
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
assert.match(main,/const adminRoute=legacyAdminRedirect\(location\);\nif\(adminRoute\)location\.replace\(adminRoute\);\n(?:\/\/[^\n]*\n)*else if\(/,'the redirect replaces the start of the game');
console.log('Administration UI and internal tester access contracts passed');
