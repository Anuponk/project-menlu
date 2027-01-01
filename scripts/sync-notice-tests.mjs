// A win kept on the device never puts a technical message on the game screen: « Mon espace »
// says it. Only a win that is not protected stays visible while playing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { gameScreenSource } from './game-screen-source.mjs';
import { createSyncPresentation } from '../src/persistence/sync-presentation.js';

function screen() {
  const byId = new Map();
  const node = (id) => {
    const el = {
      id, children: [], dataset: {}, parentElement: null, hidden: false, textContent: '', attributes: {},
      setAttribute(k, v) { this.attributes[k] = v; },
      append(...items) { for (const i of items) this.insertBefore(i, null); },
      insertBefore(item, next) {
        if (typeof item === 'object') {
          if (item.parentElement) item.parentElement.children = item.parentElement.children.filter((x) => x !== item);
          item.parentElement = this;
          if (item.id) byId.set(item.id, item);
        }
        const at = next ? this.children.indexOf(next) : -1;
        this.children.splice(at < 0 ? this.children.length : at, 0, item);
      },
      replaceChildren(...items) { this.children = []; this.append(...items); },
      get nextSibling() { const all = this.parentElement.children; return all[all.indexOf(this) + 1] ?? null; },
    };
    if (id) byId.set(id, el);
    return el;
  };
  const game = node('game'), space = node('mobileAuthPopover');
  game.append(node('authSessionControls'));
  space.append(node('retryAccountSync'), node('list'));
  const src = gameScreenSource();
  const ctx = {
    document: {
      getElementById: (id) => byId.get(id) ?? null,
      createElement: () => node(''),
      createTextNode: (text) => ({ text }),
      body: node('body'),
    },
    t: (key) => key, queueMicrotask() {}, syncPresentation: { announced() {} },
    retryAccountCloudSync() {}, exportLumenRecoveryBundle: async () => {},
    reportProblemButton: (code) => ({ textContent: code }),
  };
  vm.createContext(ctx);
  const start = src.indexOf('function renderSyncStatus(');
  vm.runInContext(src.slice(start, src.indexOf('\nfunction presentPendingVictory(', start)), ctx);
  const presentation = createSyncPresentation({ onChange: (view) => ctx.renderSyncStatus(view) });
  const visible = (host) => host.children.some((x) => x.id === 'cloudSyncStatus' && !x.hidden);
  return { presentation, game, space, visible, status: () => byId.get('cloudSyncStatus') };
}

test('pending, then refused three times: nothing on the game screen, the message is in Mon espace', () => {
  const s = screen();
  s.presentation.pending({ durable: true });
  assert(!s.visible(s.game) && !s.visible(s.space), 'an ordinary retry says nothing');
  for (let i = 0; i < 3; i++) s.presentation.failed({ durable: true });
  assert(!s.visible(s.game), 'the game screen stays clean');
  assert(s.visible(s.space));
  assert.equal(s.space.children.indexOf(s.status()), 1, 'right after the retry button');
  assert.deepEqual(s.status().children.map((x) => x.text ?? x.textContent ?? x), ['sync.checkSave', ' ', 'sync.exportSave', ' ', 'sync_persistent']);
  s.presentation.acknowledged();
  assert(!s.visible(s.space) && !s.visible(s.game));
});

test('an unprotected win stays on the game screen with every action, then leaves it', () => {
  const s = screen();
  s.presentation.failed({ durable: false });
  assert(s.visible(s.game));
  assert.equal(s.status().attributes.role, 'alert');
  assert(s.status().children.some((x) => x.textContent === 'app.retry'));
  s.presentation.failed({ durable: true });
  s.presentation.failed({ durable: true });
  assert(!s.visible(s.game) && s.visible(s.space));
});
