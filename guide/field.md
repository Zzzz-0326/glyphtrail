# GlyphTrail · boundary · Words without spaces

在连续中文里查找零宽空格时，先确认检索器是否要求词边界。
英文单词之间常有空格，中文术语却可能紧贴别的汉字。用整句复查，再标出所需的原文片段。

Try the short phrase inside the first line. Quotes keep a phrase together, but a whole-word search can still reject it. Search the containing line, then check the exact bytes.

# GlyphTrail · invisible · Invisible separators

两段文字看起来相同，复制后却搜不到。检查两字之间是否夹有零宽空格或其他格式字符。
把每个字符转成码点后再比较。保留原文，只在诊断视图里把隐藏字符标出来。

Compare 中​文 with 中文. The first example has U+200B between the letters. Show the difference before offering a fix. Removing every invisible character can change other scripts.

# GlyphTrail · joiner · Joined emoji

不要把零宽连接符当成多余空白。删除它可能把一个图案变成几个符号。
同样的图标在不同字体中也可能分开显示。先比较实际码点，再检查字体。

Compare 👩‍💻 with 👩💻. The joined sequence contains U+200D. A renderer may draw one glyph or several. Check the sequence even if both renderings look alike.

# GlyphTrail · bytes · Three lengths

符号🧭后面的汉字位于不同的字节偏移和字符串下标。定位引文时，对原始前缀编码后再计数。
如果界面需要显示字符数量，先确定统计单位。截断后重新解码，遇到半个字符就拒绝该范围。

In A🧭中 the last character starts at UTF-8 byte 5, UTF-16 unit 3 and code point index 2. All offsets start at zero. Cite the original bytes with an exclusive end.

# GlyphTrail · astral · Beyond the first plane

生僻字𠮷和常用字吉并非同一个码点。姓名字段里不要凭外观替换。
遍历时把代理对作为整体处理。拆开后再编码，原文可能变成替换符号。

The character 𠮷 uses four UTF-8 bytes and two UTF-16 units. Keep it distinct from 吉. Test a round trip through every input and storage boundary.

# GlyphTrail · compose · Combining marks

同一个重音字母可能由不同的码点序列组成。检索时可比较规范化副本，引用时仍定位到原始文本。
日语里的浊点也有类似现象。假名が与が看起来相同，底层序列却不同。

Compare Café and Café. The first ends in U+0065 U+0301. The second ends in U+00E9. NFC makes this pair equal. Its offsets belong to the normalized copy.

# GlyphTrail · width · Width variants

全角字母ＡＢＣ和半角字母ABC需要分开核对。搜索框可以提示兼容写法，标识符比较要遵循对应系统的规则。
如果两个不同的键折叠成同一个值，保留两个候选项并请求确认。

NFKC maps Ａ to A and ① to 1. Check for collisions before using a compatibility fold as a lookup key. Keep a way to recover the original spelling.

# GlyphTrail · kana · Kana composition

日文里半角片假名ｶﾞ由两个码点组成。全角写法ガ只有一个码点。
検索結果が空なら、濁点を含む元の表記を確認してください。

A compatibility comparison can match ｶﾞ to ガ. NFC alone leaves this pair different. Verify the spelling you will cite in the source.

# GlyphTrail · hangul · Korean syllables

韩文音节可以预先组合，也可以由几个字母拼成。按码点计数和按音节计数的结果可能不同。
한글을 검색할 때는 원문의 자모 배열도 확인하세요.

Compare 한 with 한. NFC composes the three conjoining jamo in the second sample into the first. Use the original sequence to calculate a highlight.

# GlyphTrail · lines · Newline drift

同一份文件换行符不同，第二行开始的偏移就可能变化。先核对文件摘要，再核对行号。
传输时若把回车换行改成单个换行，旧字节坐标需要重新计算。

In the two strings written as "A\r\n中" and "A\n中", the UTF-8 start of 中 is 3 and 2 respectively after escape decoding. Compare the actual line endings before replay.

# GlyphTrail · stream · Split input

分块读取时如果把多字节字符拆开，独立解码每一块就可能出现乱码。
为同一条输入流复用解码器，在最后一块之后刷新。严格模式下，末尾仍有残缺序列应报告错误。

Split the UTF-8 encoding of 中 after E4. Keep decoding state for B8 AD, then flush. An incomplete final sequence should fail when the decoder runs in fatal mode.

# GlyphTrail · bom · Leading marker

导入文本时如果首列名称多了一个看不见的字符，先检查开头三个字节是否为 EF BB BF。
记录读取器对文件头的处理方式。不要让同一段文本在摘要计算和取证时使用不同的起点。

A UTF-8 signature takes three bytes. A default TextDecoder can consume that leading marker. Set ignoreBOM to true to preserve U+FEFF when counting the original decoded text.
