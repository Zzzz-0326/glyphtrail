// This module also runs in the offline reader. Do not normalize the evidence.
const encoder = new TextEncoder();
const bytes = text => encoder.encode(text).length;

export function validate(term) {
  if (typeof term !== 'string' || !term.trim() || /[\p{Cc}\u2028\u2029]/u.test(term)
      || !term.isWellFormed() || bytes(term) > 192) {
    throw new Error('Use one nonblank line of well-formed text, up to 192 UTF-8 bytes.');
  }
}

export function cardOf(objectId, content) {
  const parts = /^source: guide\/field\.md\nlocator: lines (\d+)-(\d+)\n\n# GlyphTrail · ([a-z]+) · ([^\n]+)\n\n([\s\S]+)$/u.exec(content);
  if (!parts) throw new Error('Unexpected card layout');
  const [, first, last, id, title, body] = parts;
  if (+last < +first + 1 + body.split('\n').length) throw new Error('Short locator');
  const bodyStart = content.length - body.length;
  return { id, title, objectId, first: +first, body, byteBase: bytes(content.slice(0, bodyStart)) };
}

// Locations are zero-based, half-open byte ranges in a V5 chunk, including its
// citation header. Only the body may match. Line numbers refer to field.md.
export function locate(cards, term) {
  validate(term);
  const hits = [];
  const width = bytes(term);
  for (const card of cards) {
    let line = card.first + 2;
    let offset = card.byteBase;
    for (const text of card.body.split('\n')) {
      let from = 0;
      for (;;) {
        const index = text.indexOf(term, from);
        if (index < 0) break;
        const start = offset + bytes(text.slice(0, index));
        hits.push({
          card: card.id, objectId: card.objectId, line, text,
          start, end: start + width, index, term
        });
        from = index + 1; // Include overlapping occurrences.
      }
      line++;
      offset += bytes(text) + 1;
    }
  }
  return hits;
}

export function quoted(text) {
  return '"' + text.replace(/["\\]/gu, '\\$&') + '"';
}

// Expand only across adjacent letters. Never feed changed glyphs to the
// matcher. For compatibility folds use the stable card ID as a route and
// insist on a byte-exact follow-up read in either case.
export function route(span) {
  const left = span.text.slice(0, span.index).match(/\p{L}+$/u)?.[0] ?? '';
  const right = span.text.slice(span.index + span.term.length).match(/^\p{L}+/u)?.[0] ?? '';
  const phrase = left + span.term + right;
  if (phrase.normalize('NFKC') !== phrase || phrase.trim() !== phrase ||
      /\s{2,}/u.test(phrase) || bytes(phrase) > 384 || !/[\p{L}\p{N}]/u.test(phrase)) {
    return { via: 'card', query: quoted('GlyphTrail · ' + span.card) };
  }
  return { via: 'phrase', query: quoted(phrase) };
}

export const marker = 'GlyphTrail';

// One very common letter can produce hundreds of hits. Once more than
// eight distinct queries would be needed, reuse the full catalogue receipt.
// Each span still needs its own byte readback against the same pin.
export function routesFor(spans) {
  const paths = spans.map(route);
  if (new Set(paths.map(p => p.query)).size <= 8) return paths;
  return spans.map(() => ({ via: 'catalogue', query: marker }));
}

export function describe(text) {
  const points = Array.from(text, ch => 'U+' + ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
  return { points, utf8: bytes(text), utf16: text.length };
}

export function compare(a, b) {
  if (a === b) return 'identical';
  if (a.normalize('NFC') === b.normalize('NFC')) return 'canonical';
  if (a.normalize('NFKC') === b.normalize('NFKC')) return 'compatibility';
  if (a.replace(/\u200B/gu, '') === b.replace(/\u200B/gu, '')) return 'zero-width space';
  if (a.replace(/\u200D/gu, '') === b.replace(/\u200D/gu, '')) return 'joiner';
  return 'different';
}
