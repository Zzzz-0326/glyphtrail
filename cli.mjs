import { resolve } from 'node:path';
import { readPack } from './lib/pack.mjs';
import { compare, describe, validate } from './lib/literal.mjs';
import { demo } from './lib/proof.mjs';
import { search, verifySession } from './lib/session.mjs';

const usage = `node cli.mjs [--json] [--out NEW_DIRECTORY] [--] [TERM]
node cli.mjs [--json] --replay DIRECTORY EXPECTED_TERM
node cli.mjs --compare FIRST SECOND
node cli.mjs --help`;

async function main(args) {
  if (args[0] === '--help') return console.log(usage);
  if (args[0] === '--compare') {
    if (args.length !== 3) throw new Error(usage);
    const [, a, b] = args;
    validate(a);
    validate(b);
    return console.log(JSON.stringify({ comparison: compare(a, b),
      first: describe(a), second: describe(b) }, null, 2));
  }
  const machine = args[0] === '--json';
  if (machine) args.shift();
  const reviewing = args[0] === '--replay';
  let directory;
  if (reviewing || args[0] === '--out') {
    if (!args[1]?.trim()) throw new Error(usage);
    directory = resolve(args[1]);
    args.splice(0, 2);
  }
  if (args[0] === '--') args.shift();
  else if (args[0]?.startsWith('--')) throw new Error(usage);
  if (args.length > 1 || (reviewing && !args.length)) throw new Error(usage);
  const term = args[0] ?? demo;
  const pack = await readPack();
  const result = reviewing
    ? await verifySession(pack, term, directory)
    : await search(pack, term, directory);
  if (machine) return console.log(JSON.stringify(result, null, 2));
  console.log(JSON.stringify(term), '·', result.matches.length, 'literal matches in', pack.pin.cards, 'cards');
  for (const hit of result.matches) {
    console.log('\n' + hit.card, '· guide/field.md L' + hit.line, '· chunk bytes [' + hit.start + ', ' + hit.end + ')');
    console.log(hit.text);
    console.log('MCP', hit.via, hit.query, '·', hit.file);
  }
  console.log();
  for (const { file, verify, cite } of result.reports) {
    console.log(file, verify.integrity, cite.bundleSha256);
  }
  if (directory) console.log(reviewing ? 'Verified' : 'Exported to', directory);
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
