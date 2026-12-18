import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openKnowledgeImageV5, verifyKnoloReceiptBundleV1 } from '@knolo/core';
import { bin, imageId, principal } from './mcp.mjs';
import { root, sha } from './pack.mjs';
import { cardOf, locate, marker, route } from './literal.mjs';

export const demo = '零宽空格';
export const labels = ['direct', 'catalogue', 'boundary', 'invisible', 'width'];
const decode = b => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);

export function cli(cwd, ...args) {
  const output = execFileSync(process.execPath, [bin('cli'), 'receipt', ...args], {
    cwd, encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'pipe']
  });
  return JSON.parse(output);
}

export async function exportReceipt(mcp, receipt, dir, label) {
  assert(labels.includes(label) || /^hit-[1-9][0-9]*$/u.test(label));
  const file = label + '.json';
  const exported = cli(dir, 'export', receipt.receiptId, '--config', mcp.config,
    '--out', file, '--redact');
  assert(exported.ok && exported.redactedCaller);
  const verify = cli(dir, 'verify', file, '--pack', mcp.image);
  const cite = cli(dir, 'cite', file, '--pack', mcp.image);
  assert.equal(verify.receiptId, receipt.receiptId);
  assert.equal(verify.integrity, 'record-and-replay');
  assert.equal(cite.bundleSha256, 'sha256-' + sha(await readFile(join(dir, file))));
  return { verify, cite };
}

// A valid receipt for another query must never be accepted as this example.
// Verify the wire plan as well as the display string.
export function replay(pack, bundle, query) {
  const report = verifyKnoloReceiptBundleV1(bundle, pack.image);
  assert(report.ok && report.redactedCaller && report.decision === 'allow');
  assert.equal(report.integrity, 'record-and-replay');
  assert.equal(report.byteSha256, pack.pin.sha256);
  assert.equal(report.stateRoot, pack.pin.stateRoot);
  assert.equal(report.principal, principal);
  assert.deepEqual(bundle.policy, pack.policy);
  const r = bundle.receipt;
  assert(!Object.hasOwn(r, 'caller') && !Object.hasOwn(r, 'recordDigest'));
  assert.equal(r.imageId, imageId);
  assert.equal(r.query, query);
  const phrase = query.startsWith('"');
  const token = phrase ? JSON.parse(query) : query;
  assert.deepEqual(r.queryResult.plan, {
    version: 1, source: 'knowledge-image-v5', kind: 'chunk', filters: [],
    search: null, limit: 32, textQuery: {
      mode: 'all', terms: [{ text: token.toLowerCase(), phrase }], rank: 'relevance'
    }
  });
  const reader = openKnowledgeImageV5(pack.image);
  const allowed = r.authorization.allowedHits.map(hit => hit.objectId);
  assert.deepEqual(r.returned.map(item => item.objectId), allowed);
  assert.equal(r.match, allowed.length ? 'all' : 'none');
  return r.returned.map(({ objectId, start, end }) => {
    const object = reader.getObject(objectId);
    assert.equal(object.kind, 'chunk');
    assert.equal(start, 0);
    assert.equal(end, object.bytes.length, 'A partial chunk is insufficient');
    return { objectId, bytes: object.bytes };
  });
}

export function checkSpan(rows, span) {
  const object = rows.find(r => r.objectId === span.objectId);
  assert(object, 'Expected card missing from authorized results');
  const card = cardOf(object.objectId, decode(object.bytes));
  assert(locate([card], span.term).some(candidate =>
    candidate.start === span.start && candidate.end === span.end &&
    candidate.line === span.line && candidate.text === span.text &&
    candidate.index === span.index && candidate.card === span.card),
  'Wrong location or text');
  assert.equal(decode(object.bytes.subarray(span.start, span.end)), span.term);
}

export function replayCatalogue(pack, bundle) {
  const all = replay(pack, bundle, marker);
  const cards = all.map(o => cardOf(o.objectId, decode(o.bytes))).sort((a, b) => a.first - b.first);
  assert.equal(cards.length, pack.pin.cards);
  assert.equal(new Set(cards.map(c => c.id)).size, cards.length);
  return cards;
}

export function verifyExamples(pack, bundles) {
  assert.deepEqual(replay(pack, bundles.direct, demo), []);
  const cards = replayCatalogue(pack, bundles.catalogue);
  const spans = [...locate(cards, demo), ...locate(cards, 'ＡＢＣ')];
  assert.deepEqual(spans.map(s => s.card), ['boundary', 'invisible', 'width']);
  const results = spans.map(span => {
    const path = route(span);
    checkSpan(replay(pack, bundles[span.card], path.query), span);
    return { ...span, ...path };
  });
  return { cards, results };
}

export async function verifyFiles(pack, dir) {
  const bundles = {};
  const reports = {};
  for (const key of labels) {
    const file = key + '.json';
    bundles[key] = JSON.parse(await readFile(join(dir, file), 'utf8'));
    const verify = cli(dir, 'verify', file, '--pack', 'files.v5');
    const cite = cli(dir, 'cite', file, '--pack', 'files.v5');
    assert.equal(cite.bundleSha256, 'sha256-' + sha(await readFile(join(dir, file))));
    reports[key] = { verify, cite };
  }
  const result = verifyExamples(pack, bundles);
  const source = await readFile(join(root, 'guide', 'field.md'));
  assert.equal(sha(source), pack.pin.sourceSha256);
  const lines = decode(source).split('\n');
  for (const card of result.cards) {
    assert.equal(lines[card.first - 1], '# GlyphTrail · ' + card.id + ' · ' + card.title);
    assert.equal(lines.slice(card.first + 1, card.first + 1 + card.body.split('\n').length).join('\n'), card.body);
  }
  return { ...result, reports };
}
