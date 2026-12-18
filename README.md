# GlyphTrail

**Find a word inside an unspaced sentence and cite the exact UTF-8 bytes.** This small Knolo Knowledge Image doubles as a Chinese–English field guide for developers debugging Unicode. The [12 cards](guide/field.md) cover invisible separators, emoji joiners, width variants, combining marks, Hangul, byte offsets, streaming and more.

> 在连续中文里查找**零宽空格**时，先确认检索器是否要求词边界。

In the pinned image, a direct `knolo_search` for `零宽空格` (“zero-width space”) returns [zero hits](proof/direct.json). The term is inside a longer run of letters. GlyphTrail finds both occurrences, asks MCP for the surrounding phrases, then reads back only the requested bytes from each authorized result.

| Source | UTF-8 interval in its chunk | Recorded query |
| --- | --- | --- |
| [L3](guide/field.md?plain=1#L3) | `[117, 129)` | [在连续中文里查找零宽空格时](proof/boundary.json) |
| [L10](guide/field.md?plain=1#L10) | `[179, 191)` | [检查两字之间是否夹有零宽空格或其他格式字符](proof/invisible.json) |
| [L45](guide/field.md?plain=1#L45) | `[98, 107)` | [GlyphTrail · width](proof/width.json) for the fullwidth spelling `ＡＢＣ` |

## Try it

Save [reader.html](reader.html) with GitHub’s **Download raw file** button and open it locally. Pick the second hit, expand the receipt details, then try **Compare text**. A hidden U+200B accounts for the three extra bytes in one copy of 中文. The entire reader works offline. It shows which examples were replayed at build time. Use the CLI for a fresh proof.

下载 `reader.html` 后双击打开，选择中文界面。点第二处结果可以查看原始字节。切换到「字符对比」可识别零宽空格、全半角差异和组合字符。输入留在本机。命令行可导出新回执并独立复验。

From the repository root, use Node.js 22.13+ and npm. Tested with Node.js 24.24 on Windows. Only the dependency installation needs a registry or a populated cache.

```sh
npm ci --ignore-scripts
npm run verify
npm run demo
npm test
```

`npm run verify` reproduces the image byte for byte, replays all five bundles, compares the real CLI reports to [evidence.json](proof/evidence.json) and checks the embedded reader snapshot. The demo starts [@knolo/mcp](https://github.com/HiveForensics-AI/knolo-core/tree/b078d1ee6bf3055c4cc75f8934cb9af17ac812cb/packages/mcp) 0.2.4 over local stdio. No server setup or model key is required.

## Give a reviewer a new query

```sh
node cli.mjs --out my-proof "浊点"
node cli.mjs --replay my-proof "浊点"
node cli.mjs --json "검색"
node cli.mjs --compare "ＡＢＣ" "ABC"
```

`--out` requires a **new** directory. Share that directory with a reviewer who has the same pinned pack. They supply the expected literal separately. Replay reconstructs every occurrence, including overlaps, and rejects a changed result, a missing hit or a receipt for a different query. A miss includes the complete catalogue receipt. Redaction removes caller metadata. The literal, surrounding source and queries remain visible, so use public text.

## Inspect the proof

[files.v5](proof/files.v5) · 15,323 bytes · [policy](proof/policy.json) · [pin](proof/pin.json) · [full verify and cite output](proof/evidence.json)

```text
sha256    aabbe415e0a4680df6c22ae0f00953baf8faefc3440e4d7c45902e69d16553c1
stateRoot sha256-41e2119c4fd10efeab0dba1213167bb7d2cd48d429cb3bd523120fe366f7162c
```

To check one bundle directly with the locked @knolo/cli 6.2.11, run the upstream [portable receipt workflow](https://github.com/HiveForensics-AI/knolo-core/blob/b078d1ee6bf3055c4cc75f8934cb9af17ac812cb/docs/guides/receipt-bundle.md).

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/boundary.json --pack proof/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/boundary.json --pack proof/files.v5
```

The receipt binds the **MCP query** to the pinned image and authorized chunks. [GlyphTrail](lib/proof.mjs) separately validates the query plan, card, source line and exact byte slice. Receipt integrity alone cannot establish the truth of a claim.

## How the lookup stays bounded

1. Verify the mount and read the [catalogue](proof/catalogue.json) with `box:reader`. Reject missing cards or clipped excerpts. This pack is intentionally small, with a maximum of 32 chunks, each under 4,096 bytes.
2. Match a case-sensitive literal in a single body line. Keep the original spelling. Count UTF-8 bytes from the start of each chunk, including the source header. The end offset is exclusive.
3. Quote the phrase expanded across adjacent letters. For text that would change under NFKC, use the card heading. Above eight distinct queries, share one catalogue receipt. Always confirm the exact span with `knolo_get`.
4. Export with `--redact`, verify and cite with the CLI, then replay against the original bytes. No vector store, private scopes or remote query service.

The [tests](test/sweep.test.mjs) derive 2,036 unique one-to-four-code-point terms from Han, Hiragana, Katakana and Hangul runs in this guide. They check 2,678 spans and exercise a representative for each of 84 distinct object/query pairs over MCP. A separate set of 28 targeted cases checks the exact cards returned, including four misses. These fixtures measure literal lookup on this guide only. Whole-word search has different semantics.

## Rebuild or adapt

`npm run build` uses @knolo/box 0.1.2 in a fresh temporary directory containing only [the guide](guide/field.md), then replaces `proof/` artifacts and refreshes the reader locally. Receipt IDs, times and bundle digests change. The image pin stays stable for identical input. Keep LF line endings and the deliberate invisible characters. If you edit the guide, update the example assertions and source offsets along with it.

For background see [Unicode normalization](https://www.unicode.org/reports/tr15/), the [Unicode FAQ on byte order marks](https://www.unicode.org/faq/utf_bom.html) and the [Encoding Standard](https://encoding.spec.whatwg.org/).

[Apache-2.0](LICENSE) covers the guide, image, code, tests and examples. Created with OpenAI Codex.
