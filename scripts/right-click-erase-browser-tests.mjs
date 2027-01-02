// #1608 · With a mouse, a right click on a marked cell clears the mark at once: no Guardian in
// between, one undo step, nothing on any other cell, and the browser's own menu elsewhere.
// A finger held down is never a right click. Real mouse and touch input.
import assert from 'node:assert/strict';
import { connectBrowser, navigateAndWait, acknowledgeLearningMilestones, playFromSky } from './cdp-client.mjs';

const { send, evaluate, errors } = await connectBrowser();
const url = new URL(process.env.LUMEN_TEST_URL || 'http://127.0.0.1:8000/');
url.searchParams.set('qa', 'new');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const progress = {
  catalogueOrigin: 1, badges: {}, stars: {}, challenges: {}, performances: {}, shards: 80, autoCrossUnlockSeen: 1, fullBadgeIntroSeen: 1,
  solved: Object.fromEntries(Array.from({ length: 80 }, (_, i) => [i, 1])),
};
const board = () => evaluate('JSON.stringify(lumenDiagnostics.snapshot().state)');
const cell = async (r, c) => JSON.parse(await board())[r][c];
const center = (r, c) =>
  evaluate(`(()=>{const b=document.querySelector('.cell[data-row="${r}"][data-col="${c}"]').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
async function mouse(p, button, modifiers = 0) {
  const buttons = button === 'right' ? 2 : 1;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button, buttons, clickCount: 1, modifiers });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button, buttons: 0, clickCount: 1, modifiers });
  await sleep(50);
}
const left = async (r, c) => mouse(await center(r, c), 'left');
const right = async (r, c) => mouse(await center(r, c), 'right');
// What the last right click did to the browser's menu: 'kept', 'blocked' or null.
const menu = () => evaluate('(()=>{const m=window.__menu;window.__menu=null;return m})()');

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, mobile: false, deviceScaleFactor: 1 });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('lumenQaProgressV1',${JSON.stringify(JSON.stringify(progress))});for(const k of ['lumenTutorialSeen','lumenQaTutorialSeen','lumenQaTutorialCompletedV1','lumenSkyTourSeen'])localStorage.setItem(k,'1');localStorage.setItem('lumenPushChoice','off');window.__seen=[];addEventListener('contextmenu',e=>{window.__menu=e.defaultPrevented?'blocked':'kept';e.preventDefault()});`,
  });
  await navigateAndWait({ send, evaluate }, 'Page.navigate', { url: url.href });
  await playFromSky(evaluate);
  await evaluate('lumenDiagnostics.setupQuest(70)');
  await acknowledgeLearningMilestones(evaluate);
  await evaluate(`(()=>{for(const id of ['questStart','manualCrossTip','autonomyOverlay'])document.getElementById(id).hidden=true;const a=document.getElementById('autoCross');if(a.checked)a.click();const g=document.getElementById('guidedErrors');if(g?.checked)g.click()})()`);
  await evaluate('(()=>{const s=lumenDiagnostics.snapshot();lumenDiagnostics.setBoard(Array.from({length:s.n},()=>Array(s.n).fill(0)))})()');
  await evaluate(`new MutationObserver(l=>l.forEach(m=>window.__seen.push(m.target.dataset.shown))).observe(document.getElementById('board'),{subtree:true,attributes:true,attributeFilter:['data-shown']})`);

  await evaluate("(()=>{const m=document.getElementById('attemptMask');if(!m.hidden)m.click()})()");
  await sleep(100);
  // Three marks with the left button, cleared one by one with the right one.
  const cells = [[0, 0], [1, 2], [3, 1]];
  for (const [r, c] of cells) await left(r, c);
  for (const [r, c] of cells) assert.equal(await cell(r, c), 1, 'left click marks');
  await evaluate('window.__seen=[]');
  for (const [i, [r, c]] of cells.entries()) {
    await right(r, c);
    assert.equal(await cell(r, c), 0, 'right click clears');
    assert.equal(JSON.parse(await board()).flat().filter((v) => v === 1).length, 2 - i, 'this mark only');
    assert.equal(await menu(), 'blocked');
  }
  assert(!(await evaluate('window.__seen')).includes('2'), 'no Guardian on the way');
  // The saved attempt: still without a mistake or any help.
  const saved = await evaluate(`Object.values(localStorage).filter(v=>/"mistakeCommitted"/.test(v)).join(' ')`);
  assert.match(saved, /"mistakeCommitted":false/);
  assert.doesNotMatch(saved, /"(mistakeCommitted|assistanceUsed)":true/);
  // One undo step per gesture.
  await evaluate("document.getElementById('undo').click()");
  assert.equal(await cell(3, 1), 1, 'undone once');
  assert.equal(JSON.parse(await board()).flat().filter((v) => v === 1).length, 1);

  // A Guardian and an empty cell do not change; the left cycle is the same as before.
  const [gr, gc] = await evaluate('(()=>{const s=lumenDiagnostics.snapshot();return [0,s.puz.sol[0]]})()');
  await left(gr, gc);
  await left(gr, gc);
  assert.equal(await cell(gr, gc), 2, 'left: mark, then Guardian');
  const kept = await board();
  await right(gr, gc);
  await right(4, 4);
  assert.equal(await board(), kept, 'nothing else changes');
  await left(gr, gc);
  assert.equal(await cell(gr, gc), 0, 'left: then empty');
  await left(2, 2);
  await right(2, 2);
  await left(2, 2);
  assert.equal(await cell(2, 2), 1, 'left after right');

  // Outside the board, and on a paused one, the browser keeps its menu.
  await menu();
  await mouse({ x: 4, y: 500 }, 'right');
  assert.equal(await menu(), 'kept', 'outside the board');
  const before = await board();
  await evaluate("document.getElementById('attemptMask').hidden=false");
  await evaluate("document.querySelector('.cell').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',button:2}));document.querySelector('.cell').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2}))");
  assert.equal(await menu(), 'kept', 'paused');
  await evaluate("document.getElementById('attemptMask').hidden=true");
  assert.equal(await board(), before);

  // A long press of a finger, whatever the browser calls its menu event, clears nothing.
  for (const type of ['touch', '']) {
    await evaluate(`(()=>{const c=document.querySelector('.cell[data-row="2"][data-col="2"]');c.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',pointerId:9,isPrimary:true}));c.dispatchEvent(new PointerEvent('contextmenu',{bubbles:true,cancelable:true,pointerType:'${type}',button:2}));c.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',pointerId:9,isPrimary:true}))})()`);
    assert.equal(await cell(2, 2), 1, 'touch: ' + (type || 'no type'));
  }
  assert.deepEqual(errors, []);
  console.log('right-click-erase-browser-tests passed');
} finally {
  await send('Emulation.clearDeviceMetricsOverride').catch(() => {});
}
process.exit(0);
