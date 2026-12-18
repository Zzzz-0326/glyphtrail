// Refresh the two generated sections in the portable, zero-network reader.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { artifacts, json, readPack, root } from '../lib/pack.mjs';
import { verifyFiles } from '../lib/proof.mjs';

const pack = await readPack();
const { cards, results, reports } = await verifyFiles(pack, artifacts);
assert.deepEqual({ reports, matches: results }, await json(join(artifacts, 'evidence.json')));
const helper = await readFile(join(root, 'lib/literal.mjs'), 'utf8');
const payload = JSON.stringify({ pin: pack.pin, cards, results, reports })
  .replaceAll('<', '\\u003c');
const file = join(root, 'reader.html');
const html = await readFile(file, 'utf8');
const next = html.replace(/\/\* START GENERATED \*\/[\s\S]*?\/\* END GENERATED \*\//u, () =>
  '/* START GENERATED */\n' + helper.replace(/^export /gm, '') +
  '\nconst data = ' + payload + ';\n/* END GENERATED */');
assert(next.includes('const data = ' + payload + ';'));
if (process.argv.includes('--check')) assert.equal(html, next, 'Run npm run reader');
else await writeFile(file, next);
console.log('Reader snapshot checked against the five replayed receipts.');
