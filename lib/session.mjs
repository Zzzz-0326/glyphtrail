import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { artifacts, json, root, save, scratch, sha } from './pack.mjs';
import { mount } from './mcp.mjs';
import { lookup } from './reader.mjs';
import { locate, marker, routesFor, validate } from './literal.mjs';
import { checkSpan, cli, exportReceipt, replay, replayCatalogue } from './proof.mjs';

// Reconstruct the answer from verified bytes. The manifest cannot choose
// which paths to open, which query to replay or how many hits to expect.
async function assemble(pack, term, dir, live) {
  const reports = [];
  const memo = new Map();
  async function evidence(query) {
    if (memo.has(query)) return memo.get(query);
    const label = query === marker ? 'catalogue' : 'hit-' + reports.length;
    const file = label + '.json';
    const path = join(dir, file);
    let proof;
    if (live) {
      proof = await exportReceipt(live.mcp, live.receipts.get(query), dir, label);
    } else {
      const image = join(artifacts, 'files.v5');
      proof = {
        verify: cli(root, 'verify', path, '--pack', image),
        cite: cli(root, 'cite', path, '--pack', image)
      };
    }
    const raw = await readFile(path);
    const bundle = JSON.parse(raw.toString('utf8'));
    assert.equal(proof.cite.bundleSha256, 'sha256-' + sha(raw));
    assert.equal(proof.verify.receiptId, bundle.receipt.receiptId);
    const rows = replay(pack, bundle, query);
    const entry = { rows, bundle, file };
    reports.push({ query, file, ...proof });
    memo.set(query, entry);
    return entry;
  }

  const catalogue = await evidence(marker);
  const cards = replayCatalogue(pack, catalogue.bundle);
  const spans = locate(cards, term);
  if (live) assert.deepEqual(spans, live.spans, 'Live and replayed spans disagree');
  const paths = routesFor(spans);
  const matches = [];
  for (const [i, span] of spans.entries()) {
    const path = paths[i];
    const { rows, file } = await evidence(path.query);
    checkSpan(rows, span);
    matches.push({ ...span, ...path, file });
  }
  return { term, pack: pack.pin, reports, matches };
}

export async function search(pack, term, output) {
  validate(term);
  return scratch(dir => mount(dir, pack, async mcp => {
    const { spans, receipts } = await lookup(mcp, pack.pin, term);
    const result = await assemble(pack, term, dir, { mcp, receipts, spans });
    if (output) {
      await mkdir(output, { mode: 0o700 });
      for (const { file } of result.reports) {
        await writeFile(join(output, file), await readFile(join(dir, file)), { flag: 'wx' });
      }
      await save(join(output, 'result.json'), result);
    }
    return result;
  }));
}

export async function verifySession(pack, term, dir) {
  validate(term);
  const saved = await json(join(dir, 'result.json'));
  assert.equal(saved.term, term, 'Expected literal differs from the saved query');
  assert.deepEqual(saved.pack, pack.pin, 'Wrong pack pin');
  const checked = await assemble(pack, term, dir);
  assert.deepEqual(saved, checked, 'Saved results disagree with replayed evidence');
  return checked;
}
