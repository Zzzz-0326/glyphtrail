import assert from 'node:assert/strict';
import { join } from 'node:path';
import { artifacts, build, json, readPack, scratch } from '../lib/pack.mjs';
import { verifyFiles } from '../lib/proof.mjs';

const pack = await readPack();
const fresh = await scratch(build);
assert.deepEqual(fresh.pin, pack.pin);
assert(fresh.image.equals(pack.image), 'Box did not reproduce the pinned bytes');
assert.deepEqual(fresh.policy, pack.policy);
const { reports, results } = await verifyFiles(pack, artifacts);
assert.deepEqual({ reports, matches: results }, await json(join(artifacts, 'evidence.json')));
console.log('Box rebuild matches. SHA-256', pack.pin.sha256);
console.log('State root', pack.pin.stateRoot);
for (const [key, { verify, cite }] of Object.entries(reports)) {
  console.log(key, verify.decision, verify.integrity, cite.bundleSha256);
}
for (const hit of results) {
  console.log(hit.term, 'field.md L' + hit.line, '[' + hit.start + ',' + hit.end + ')', hit.via, hit.query);
}
console.log('Checked receipt integrity and exact text in each authorized chunk.');
