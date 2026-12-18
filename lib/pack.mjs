import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBox, defaultBoxConfig, exportBox } from '@knolo/box';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const artifacts = join(root, 'proof');
export const sha = data => createHash('sha256').update(data).digest('hex');
export const json = async file => JSON.parse(await readFile(file, 'utf8'));
export const save = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');

export async function scratch(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'glyphtrail-'));
  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Never walk the checkout or the host's configured knowledge roots.
export async function build(dir) {
  const source = await readFile(join(root, 'guide', 'field.md'));
  const text = new TextDecoder('utf-8', { fatal: true }).decode(source);
  assert(!text.includes('\r'), 'Expected an LF checkout');
  const cards = [...text.matchAll(/^# GlyphTrail · ([a-z]+) · (.+)$/gm)];
  assert(cards.length > 0 && cards.length <= 32);
  assert.equal(new Set(cards.map(m => m[1])).size, cards.length);
  const guide = join(dir, 'guide');
  await mkdir(guide);
  await writeFile(join(guide, 'field.md'), source);

  const config = {
    ...defaultBoxConfig({}, dir),
    scopes: {
      files: { roots: [guide] }, skills: { roots: [] },
      memory: { roots: [] }, transcripts: { roots: [] }
    }
  };
  const built = await buildBox(config);
  assert.deepEqual(Object.keys(built.scopes), ['files']);
  assert.deepEqual(built.skipped, []);
  const out = join(dir, 'share');
  const report = await exportBox({ config, out, scopes: ['files'], license: 'Apache-2.0' });
  assert(report.ok, JSON.stringify(report.findings));
  assert.deepEqual(report.findings, []);
  assert.equal(report.images[0].chunks, cards.length);
  const { sha256, stateRoot } = built.scopes.files;
  const image = await readFile(join(out, 'files.v5'));
  assert.equal(sha(image), sha256);
  const policy = await json(join(config.output, 'policy.json'));
  return { image, policy, pin: {
    sha256, stateRoot, bytes: image.length, cards: cards.length, sourceSha256: sha(source)
  } };
}

export async function readPack(dir = artifacts) {
  const image = await readFile(join(dir, 'files.v5'));
  const pin = await json(join(dir, 'pin.json'));
  assert.equal(sha(image), pin.sha256, 'Image does not match pin');
  return { image, pin, policy: await json(join(dir, 'policy.json')) };
}
