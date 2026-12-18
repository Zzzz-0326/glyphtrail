import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { artifacts, build, json, readPack, scratch } from '../lib/pack.mjs';
import { checkSpan, demo, labels, replay, verifyExamples } from '../lib/proof.mjs';
import { catalogue } from '../lib/reader.mjs';
import { mount } from '../lib/mcp.mjs';

const pack = await readPack();
const bundles = {};
for (const key of labels) bundles[key] = await json(join(artifacts, key + '.json'));
const { results } = verifyExamples(pack, bundles);

test('export from a new home reproduces all pinned image bytes', async () => {
  const fresh = await scratch(build);
  assert.deepEqual(fresh, pack);
});

test('all five receipts replay and the original intervals are distinct', () => {
  const { cards } = verifyExamples(pack, bundles);
  assert.equal(cards.length, 12);
  assert.deepEqual(results.map(s => [s.line, s.start, s.end]), [[3,117,129], [10,179,191], [45,98,107]]);
  assert.equal(results[2].via, 'card');
});

test('a valid replay cannot be paired with the other valid receipt', () => {
  assert.throws(() => verifyExamples(pack, { ...bundles, boundary: bundles.invisible }));
  const [a, b] = results;
  const rows = replay(pack, bundles.boundary, a.query);
  assert.throws(() => checkSpan(rows, b), /missing/);
  assert.throws(() => checkSpan(rows, { ...a, start: a.start + 1 }), /location/);
  assert.throws(() => checkSpan(rows, { ...a, line: 10 }), /location/);
  assert.throws(() => checkSpan(rows, { ...a, term: '零宽空档' }), /location/);
});

test('reject a changed image, a modified query plan and a clipped returned range', () => {
  const image = Buffer.from(pack.image);
  image[image.length - 1] ^= 1;
  assert.throws(() => replay({ ...pack, image }, bundles.direct, demo));
  const plan = structuredClone(bundles.direct);
  plan.receipt.queryResult.plan.textQuery.terms[0].text = 'filler';
  assert.throws(() => replay(pack, plan, demo));
  const clipped = structuredClone(bundles.boundary);
  clipped.receipt.returned[0].end = 7;
  assert.throws(() => replay(pack, clipped, results[0].query));
});

test('a short catalogue must not be reported as a negative match', () => scratch(dir =>
  mount(dir, pack, async mcp => {
    const search = async query => {
      const page = await mcp.search(query);
      page.hits.pop();
      return page;
    };
    await assert.rejects(catalogue({ ...mcp, search }, pack.pin), /Incomplete catalogue/);
  })));
