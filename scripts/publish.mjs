// Local build only. Never contacts a registry. Write a candidate first.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { scratch, artifacts, build, save } from '../lib/pack.mjs';
import { mount } from '../lib/mcp.mjs';
import { catalogue, confirm, oneReceipt } from '../lib/reader.mjs';
import { demo, exportReceipt, labels, verifyFiles } from '../lib/proof.mjs';
import { locate } from '../lib/literal.mjs';

await scratch(async dir => {
  const pack = await build(dir);
  const out = join(dir, 'candidate');
  await mkdir(out);
  await writeFile(join(out, 'files.v5'), pack.image);
  await save(join(out, 'policy.json'), pack.policy);
  await save(join(out, 'pin.json'), pack.pin);
  const reports = {};
  await mount(dir, pack, async mcp => {
    const raw = await mcp.search(demo);
    assert.equal(raw.hits.length, 0);
    reports.direct = await exportReceipt(mcp, oneReceipt(raw, pack.pin), out, 'direct');
    const { cards, receipt } = await catalogue(mcp, pack.pin);
    reports.catalogue = await exportReceipt(mcp, receipt, out, 'catalogue');
    for (const term of [demo, 'ＡＢＣ']) {
      for (const span of locate(cards, term)) {
        const hit = await confirm(mcp, pack.pin, span);
        reports[span.card] = await exportReceipt(mcp, hit.receipt, out, span.card);
      }
    }
  });
  const result = await verifyFiles(pack, out);
  assert.deepEqual(result.reports, reports);
  await save(join(out, 'evidence.json'), { reports, matches: result.results });
  await mkdir(artifacts, { recursive: true });
  for (const file of ['files.v5', 'policy.json', 'pin.json', 'evidence.json',
    ...labels.map(label => label + '.json')]) {
    await writeFile(join(artifacts, file), await readFile(join(out, file)));
  }
  console.log('Rebuilt local proof directory. Receipt IDs and bundle hashes change on each build.');
  console.log(pack.pin);
});
