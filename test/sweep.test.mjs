import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { readPack, root, scratch } from '../lib/pack.mjs';
import { locate, quoted, route } from '../lib/literal.mjs';
import { mount } from '../lib/mcp.mjs';
import { catalogue, confirm } from '../lib/reader.mjs';

const pack = await readPack();
const source = await readFile(join(root, 'guide', 'field.md'), 'utf8');
const runs = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu;

// Generate queries from the source independently of the mounted index.
// Evaluate literal occurrence at every code-point offset in every body line.
// The expected set includes overlapping matches and matches on other cards.
const expected = new Map();
const bodies = source.split('\n').flatMap((text, i) =>
  text && !text.startsWith('# ') ? [{ text, line: i + 1 }] : []);
for (const { text } of bodies) {
  for (const [run] of text.matchAll(runs)) {
    const chars = Array.from(run);
    for (let i = 0; i < chars.length; i++) {
      for (let n = 1; n <= 4 && i + n <= chars.length; n++) {
        expected.set(chars.slice(i, i + n).join(''), []);
      }
    }
  }
}
for (const { text, line } of bodies) {
  let index = 0;
  for (const ch of text) {
    for (const [term, list] of expected) {
      if (text.startsWith(term, index)) list.push([line, index]);
    }
    index += ch.length;
  }
}

test('every 1–4 character CJK substring in the source gets the right authorized spans',
  { timeout: 60000 }, async t => scratch(dir => mount(dir, pack, async mcp => {
    const { cards } = await catalogue(mcp, pack.pin);
    const anchors = new Map();
    let count = 0;
    for (const [term, wanted] of expected) {
      const found = locate(cards, term);
      assert.deepEqual(found.map(h => [h.line, h.index]), wanted, term);
      for (const span of found) {
        const card = cards.find(c => c.id === span.card);
        const bytes = Buffer.from(card.body);
        const actual = bytes.subarray(span.start - card.byteBase, span.end - card.byteBase);
        assert(actual.equals(Buffer.from(term)));
        anchors.set(span.objectId + '/' + route(span).query, span);
        count++;
      }
    }
    // Reuse a receipt route for different literals backed by the same chunk.
    // Confirm one representative per (object, query) over actual stdio MCP.
    for (const span of anchors.values()) await confirm(mcp, pack.pin, span);
    assert(expected.size > 1000 && anchors.size > 50);
    t.diagnostic(expected.size + ' distinct terms, ' + count + ' spans, ' + anchors.size + ' live MCP routes');
  })));

const cases = [
  ['零宽空格', 'boundary invisible'], ['浊点', 'compose'], ['字节', 'bom bytes lines stream'],
  ['代理对', 'astral'], ['偏移', 'bytes lines'], ['零宽连接符', 'joiner'],
  ['𠮷', 'astral'], ['半角片假名', 'kana'], ['原文', 'astral boundary invisible'],
  ['ＡＢＣ', 'width'], ['か\u3099', 'compose'], ['한', 'hangul'], ['검색', 'hangul'],
  ['Café', 'compose'], ['👩‍💻', 'joiner'], ['B8 AD', 'stream'], ['UTF-16', 'astral bytes'],
  ['A🧭中', 'bytes'], ['中\u200b文', 'invisible'], ['假名', 'compose kana'],
  ['分块读取', 'stream'], ['ABC', 'width'], ['字节偏移', 'bytes'], ['𠮷和', 'astral'],
  ['零宽空档', ''], ['不存在的字', ''], ['𠮷野家', ''], ['一段文字', '']
];

test('compare card sets on short terms, mixed-script controls and misses',
  { timeout: 60000 }, async t => scratch(dir => mount(dir, pack, async mcp => {
    const { cards } = await catalogue(mcp, pack.pin);
    const ids = new Map(cards.map(c => [c.objectId, c.id]));
    const baseline = async term => (await mcp.search(term)).hits.map(h => ids.get(h.objectId)).sort().join(' ');
    const scores = [0, 0, 0];
    for (const [term, wanted] of cases) {
      const raw = await baseline(term);
      const phrase = await baseline(quoted(term));
      const spans = locate(cards, term);
      const actual = [...new Set(spans.map(s => s.card))].sort().join(' ');
      assert.equal(actual, wanted, term);
      for (const span of spans) await confirm(mcp, pack.pin, span);
      [raw, phrase, actual].forEach((v, i) => { if (v === wanted) scores[i]++; });
    }
    t.diagnostic('Exact card sets out of ' + cases.length + ' · raw / quoted / literal ' + scores.join(' / '));
  })));
