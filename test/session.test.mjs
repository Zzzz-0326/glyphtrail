import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { json, readPack, root, save, scratch } from '../lib/pack.mjs';
import { search, verifySession } from '../lib/session.mjs';

const pack = await readPack();
const run = (...args) => JSON.parse(execFileSync(process.execPath, [join(root, 'cli.mjs'), '--json', ...args], {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000
}));

test('CLI export and independent replay require the expected literal and every match', () =>
  scratch(async dir => {
    const path = join(dir, 'portable result');
    const manifest = join(path, 'result.json');
    const result = run('--out', path, 'UTF-8');
    assert.equal(result.matches.length, 5);
    assert.equal(result.reports.length, 2, 'One catalogue plus one shared phrase');
    assert.deepEqual((await readdir(path)).sort(), ['catalogue.json', 'hit-1.json', 'result.json']);
    assert.deepEqual(run('--replay', path, 'UTF-8'), result);
    await assert.rejects(verifySession(pack, 'UTF-16', path), /Expected literal/);
    result.matches.pop();
    await save(manifest, result);
    await assert.rejects(verifySession(pack, 'UTF-8', path), /Saved results/);
    await assert.rejects(search(pack, '浊点', path), { code: 'EEXIST' });
    assert.deepEqual(await json(manifest), result);
  }));

test('a miss retains a replayable catalogue and a common letter shares one receipt', () =>
  scratch(async dir => {
    const path = join(dir, 'miss');
    const miss = await search(pack, '零宽空档', path);
    assert.equal(miss.matches.length, 0);
    assert.equal(miss.reports.length, 1);
    assert.deepEqual(await verifySession(pack, '零宽空档', path), miss);
    const common = await search(pack, 'e');
    assert.equal(common.reports.length, 1);
    assert(common.matches.length > 100);
    assert(common.matches.every(s => s.via === 'catalogue'));
  }));

test('literal quotes and backslashes survive the search plan and receipt replay', async () => {
  const term = '"A\\r\\n中"';
  const out = await search(pack, term);
  assert.equal(out.matches.length, 1);
  assert.equal(out.matches[0].card, 'lines');
  assert.equal(out.matches[0].term, term);
});
