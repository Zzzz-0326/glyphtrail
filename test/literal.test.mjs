import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, describe, locate, quoted, route, validate } from '../lib/literal.mjs';

test('UTF-8, UTF-16 and code points name different boundaries', () => {
  assert.deepEqual(describe('A🧭中'), {
    points: ['U+0041', 'U+1F9ED', 'U+4E2D'], utf8: 8, utf16: 4
  });
  assert.equal(describe('𠮷').utf8, 4);
  assert.equal(describe('𠮷').utf16, 2);
  assert.equal(compare('𠮷', '吉'), 'different');
});

test('show the suspect code point without silently rewriting input', () => {
  assert.equal(compare('中\u200b文', '中文'), 'zero-width space');
  assert.equal(compare('👩‍💻', '👩💻'), 'joiner');
  assert.equal(compare('Cafe\u0301', 'Café'), 'canonical');
  assert.equal(compare('か\u3099', 'が'), 'canonical');
  assert.equal(compare('한', '한'), 'canonical');
  assert.equal(compare('ｶﾞ', 'ガ'), 'compatibility');
  assert.equal(compare('Ａ', 'A'), 'compatibility');
  assert.equal(compare('①', '1'), 'compatibility');
  assert.equal(compare('a', 'A'), 'different');
  assert.equal(compare('a', 'a'), 'identical');
});

test('a BOM and a split multibyte input have observable decoder behavior', () => {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const marker = Uint8Array.of(0xef, 0xbb, 0xbf, 65);
  assert.equal(decoder.decode(marker), 'A');
  assert.equal(new TextDecoder('utf-8', { ignoreBOM: true }).decode(marker), '\ufeffA');
  assert.equal(decoder.decode(Uint8Array.of(0xe4), { stream: true }), '');
  assert.equal(decoder.decode(Uint8Array.of(0xb8, 0xad)), '中');
  decoder.decode(Uint8Array.of(0xe4), { stream: true });
  assert.throws(() => decoder.decode());
  assert.equal(Buffer.byteLength('A\r\n'), 3);
  assert.equal(Buffer.byteLength('A\n'), 2);
});

test('matches overlap, stay on their line and count bytes in the original text', () => {
  const cards = [{ id: 'probe', first: 8, body: '🧭\n人人人\n𠮷吉', byteBase: 10 }];
  assert.deepEqual(locate(cards, '人人').map(h => [h.line, h.start, h.end]),
    [[11, 15, 21], [11, 18, 24]]);
  assert.deepEqual(locate(cards, '人𠮷'), []);
  assert.equal(locate(cards, '吉')[0].start, 29);
  assert.equal(route(locate(cards, '𠮷')[0]).query, '"𠮷吉"');
});

test('route keeps quotes literal and never mistakes a width fold for a byte match', () => {
  const span = { term: 'Ａ', text: 'Ａ', card: 'width', index: 0 };
  assert.deepEqual(route(span), { via: 'card', query: '"GlyphTrail · width"' });
  assert.equal(JSON.parse(quoted('a" OR "b\\c')), 'a" OR "b\\c');
  const card = { first: 1, body: 'ｶﾞＡＢＣ', byteBase: 0 };
  assert.deepEqual(locate([card], 'ガ'), []);
  assert.deepEqual(locate([card], 'ABC'), []);
});

test('reject empty text, unpaired surrogates, control characters and oversized terms', () => {
  for (const t of [null, '', ' ', '\n', '\udc00', 'a\u0000b', '中'.repeat(65)]) {
    assert.throws(() => validate(t));
  }
  validate('中'.repeat(64));
});
