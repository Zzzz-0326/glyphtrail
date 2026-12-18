import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { root, save } from './pack.mjs';

export const imageId = 'glyphtrail';
export const principal = 'box:reader';
export const bin = name => join(root, 'node_modules', '@knolo', name, 'bin',
  name === 'cli' ? 'knolo.mjs' : 'knolo-mcp.mjs');

export async function mount(dir, pack, fn) {
  const image = join(dir, 'reader.v5');
  const policyPath = join(dir, 'read.json');
  const config = join(dir, 'reader.json');
  const auditDir = join(dir, 'audit');
  const { sha256, stateRoot } = pack.pin;
  await mkdir(auditDir, { mode: 0o700 });
  await writeFile(image, pack.image);
  await save(policyPath, pack.policy);
  await save(config, {
    agentId: 'reader', auditDir, maxHits: 32, maxExcerptBytes: 4096,
    mounts: [{ id: imageId, path: image, sha256, stateRoot,
      policyPath, principal, agents: ['reader'] }]
  });

  const client = new Client({ name: 'glyphtrail', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath, args: [bin('mcp'), '--config', config],
    cwd: dir, env: { HOME: dir, USERPROFILE: dir }
  });
  async function call(name, args) {
    const reply = await client.callTool({ name, arguments: args });
    if (reply.isError) throw new Error(JSON.stringify(reply.content));
    return reply.structuredContent ?? JSON.parse(reply.content[0].text);
  }
  try {
    await client.connect(transport);
    const status = await call('knolo_status', {});
    assert.equal(status.mounts.length, 1);
    assert.equal(status.mounts[0].stateRoot, stateRoot);
    assert.equal(status.mounts[0].imageId, imageId);
    return await fn({
      config, image,
      search: query => call('knolo_search', { query, limit: 32 }),
      get: (objectId, start, end) => call('knolo_get', { imageId, stateRoot, objectId, start, end }),
      verify: args => call('knolo_verify', args)
    });
  } finally {
    await client.close();
  }
}
