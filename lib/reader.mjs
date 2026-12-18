import assert from 'node:assert/strict';
import { cardOf, locate, marker, route, routesFor, validate } from './literal.mjs';
import { imageId } from './mcp.mjs';

export function oneReceipt(response, pin) {
  assert.equal(response.receipts.length, 1);
  const [r] = response.receipts;
  assert.equal(r.imageId, imageId);
  assert.equal(r.stateRoot, pin.stateRoot);
  for (const hit of response.hits) {
    for (const key of ['receiptId', 'imageId', 'stateRoot', 'planRoot', 'resultRoot']) {
      assert.equal(hit[key], r[key], 'Inconsistent search result');
    }
  }
  return r;
}

// A partial catalogue must never look like an exhaustive negative answer.
export async function catalogue(mcp, pin) {
  const { results } = await mcp.verify({ imageId });
  assert.equal(results.length, 1);
  assert.equal(results[0].valid, true);
  assert.equal(results[0].byteSha256, pin.sha256);
  assert.equal(results[0].stateRoot, pin.stateRoot);
  const result = await mcp.search(marker);
  const receipt = oneReceipt(result, pin);
  assert.equal(receipt.match, 'all');
  assert.equal(result.hits.length, pin.cards, 'Incomplete catalogue');
  const cards = [];
  for (const h of result.hits) {
    assert.equal(h.start, 0);
    assert.equal(Buffer.byteLength(h.excerpt), h.end);
    // Ask for the complete public chunk. A clipped search excerpt fails.
    const full = await mcp.get(h.objectId);
    assert.equal(full.objectId, h.objectId);
    assert.equal(full.stateRoot, pin.stateRoot);
    assert.equal(full.content, h.excerpt);
    assert(h.end < 4096, 'Card exceeds the supported excerpt window');
    cards.push(cardOf(h.objectId, h.excerpt));
  }
  assert.equal(new Set(cards.map(c => c.id)).size, pin.cards);
  return { cards: cards.sort((a, b) => a.first - b.first), receipt, result };
}

export async function confirm(mcp, pin, span, path = route(span), cache = new Map()) {
  const { query, via } = path;
  if (!cache.has(query)) cache.set(query, await mcp.search(query));
  const found = cache.get(query);
  const receipt = oneReceipt(found, pin);
  assert.equal(receipt.match, 'all', 'Could not confirm ' + query);
  const hit = found.hits.find(h => h.objectId === span.objectId);
  assert(hit && hit.start <= span.start && hit.end >= span.end, 'Line outside returned evidence');
  const slice = await mcp.get(span.objectId, span.start, span.end);
  assert.equal(slice.content, span.term, 'Byte readback disagrees');
  assert.equal(slice.objectId, span.objectId);
  assert.equal(slice.stateRoot, pin.stateRoot);
  assert.equal(slice.start, span.start);
  assert.equal(slice.end, span.end);
  return { via, query, receipt };
}

export async function lookup(mcp, pin, term) {
  validate(term);
  const { cards, receipt, result } = await catalogue(mcp, pin);
  const cache = new Map([[marker, result]]);
  const spans = locate(cards, term);
  const paths = routesFor(spans);
  const receipts = new Map([[marker, receipt]]);
  for (const [i, span] of spans.entries()) {
    const hit = await confirm(mcp, pin, span, paths[i], cache);
    receipts.set(hit.query, hit.receipt);
  }
  return { spans, receipts };
}
