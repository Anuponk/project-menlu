// The client modules of a run: today's, or the real ones of a former commit, taken from git.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const MODULES = ['persistence/durable-canonical-outbox.js', 'persistence/canonical-outbox.js', 'persistence/canonical-progress.js',
  'persistence/canonical-command.js', 'persistence/wallet-command.js', 'persistence/ranking.js', 'game/attempt-engine.js'];

export async function clientOf(commit) {
  let base = root;
  if (commit) {
    if (!/^[0-9a-f]{7,40}$/.test(commit)) throw Error('Invalid commit ' + commit);
    base = mkdtempSync(path.join(tmpdir(), 'lumen-client-'));
    process.on('exit', () => rmSync(base, { recursive: true, force: true }));
    const archive = execFileSync('git', ['archive', '--format=tar', commit, 'src', 'content', 'package.json'], { cwd: root, maxBuffer: 512 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', base], { input: archive });
  }
  const loaded = await Promise.all(MODULES.map((m) => import(pathToFileURL(path.join(base, 'src', m)).href)));
  return Object.assign({}, ...loaded);
}
