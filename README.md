# GalleyFit

[Open GalleyFit](https://loaff123.github.io/galleyfit/) · [简体中文](#简体中文)

The night market story fits two 12-row columns, but only if the middle paragraph breaks across the gutter. Give it one more row and that paragraph can start at the top of the second column. GalleyFit shows both proofs and the cost of the tighter page.

Use it for fixed-pitch newsletters, zines or small print inserts. Fit around a rectangular ornament, set the row limit, compare three compositions and save an editable SVG. Input and calculation stay in the browser. Save before reloading.

## Try it

Run `node cli.mjs demo` with Node 24. No runtime packages are needed. To use the interface locally run `python3 -m http.server 3000 --bind 127.0.0.1` in this directory and open http://127.0.0.1:3000/. ES modules and sample loading require HTTP.

1. Start with the fictional **Night market** example. At 12 rows the joint method fits 12 lines on each side, scoring 902. Neither baseline finds a legal split.
2. Press the right arrow on the row slider to try 13. The best score falls to 297 with 11 lines on the left and 13 on the right. Select **Greedy** for a 383-point alternative. **Sequential** ties the joint score.
3. Use **Actual size** for small screens, or expand the text below the height trials. The red ticks indicate paragraph endings. **Save SVG** exports the selected proof. The JSON report always contains the joint results for every feasible exact height.

## Your copy

Use *Edit copy & grid* or adapt [night.json](examples/night.json). The four fields below are sufficient.

```json
{"width":12,"inset":0,"depth":0,"paragraphs":["Bay 2 at dusk again","A red light signals boats","We go slowly on"]}
```

At a limit of four the minimum score is 139. The left column ends with “light” and the right begins with “signals”. Both baselines miss this fit.

- Use 12–64 cells per column. Reserve the first 1–8 rows on the left for an ornament, leaving at least six cells for text, or set both inset dimensions to zero.
- Enter one paragraph per line in the editor. Use 1–24 nonempty printable ASCII paragraphs with single spaces between words. Mark allowed breaks like `print~maker`. A used marker prints a hyphen. Unused markers disappear. Literal hyphens do not create breaks.
- The whole input may contain up to 6,000 paragraph characters and 1,200 word fragments (word count plus markers). Use ordinary UTF-8 JSON, regular files up to 1 MiB and the string and integer encodings produced by JSON.stringify. Formatting whitespace is allowed. Duplicate keys and alternative numeric or escape spellings are rejected.
- Both columns need text. The left must reach the bottom of the ornament. A paragraph crossing the gutter must have at least two lines on each side. Consecutive discretionary breaks are forbidden even across the gutter. A paragraph boundary can always separate columns.

```sh
node cli.mjs plan examples/night.json > report.json
node cli.mjs verify examples/night.json report.json
node cli.mjs svg examples/night.json 12 > proof.svg
node --test test.mjs
python3 -I -B reference.py
node benchmark.mjs > results.json
```

The report includes the input and one best pair of line arrays for each attainable height through 40. Empty layouts mean no legal fit under these rules. The SVG command picks the lowest cost within the requested limit, preferring the shorter result on a tie. It exits unsuccessfully if no layout fits. Verification recomputes the compact report, including line text. The [technical report](REPORT.md) gives the independent checks and browser test commands.

## What the score measures

Every line except the last in its paragraph costs the square of its unused cells. Add 36 per discretionary break and 16 times the squared difference in column lengths. Lower is better under these choices. They have not been calibrated against reader preferences.

Across 615 feasible synthetic jobs the joint method improved on greedy in 411 and recovered 8 missed fits. The stronger sequential method tied in 612 and lost by score in 3. Its median running time was lower. The two examples above deliberately illustrate difficult cases outside that benchmark.

GalleyFit targets fixed cells and a rectangular inset. It does not handle proportional text, CJK copy, automatic hyphenation, justification or multi-page flow. The interface supports English and Simplified Chinese. SVG keeps live text with a generic monospace font, so check the rendering in your print application. No physical print or human readability test has been performed. MIT license.

## 简体中文

夜市示例在每栏 12 行时需要把中间一段拆到两栏，联合排版的最低代价为 902。把上限增加到 13 行，整段可以从右栏开始，左右栏分别使用 11 行和 13 行，代价降至 297。可直接切换贪心法查看代价 383 的排法。分步法此时也能达到 297。

适合等宽简报、小刊物和印刷插页。用 Node 24 运行 `node cli.mjs demo` 即可复现，无需安装运行依赖。网页可在源码目录运行 `python3 -m http.server 3000 --bind 127.0.0.1` 后打开 http://127.0.0.1:3000/ 并切换简体中文。文稿在浏览器内计算，刷新前请下载保存。

- 点击“编辑文稿与网格”，每栏 12–64 格。左上角图饰可占 1–8 行，每行至少留 6 格文字。两个占位参数设为 0 即可取消图饰。
- 界面支持中英文，正文仅支持可打印 ASCII。每行一段，共 1–24 段，词间使用单个空格。用 `print~maker` 标记可选断词位置，实际断开时才显示连字符。最多 6000 个字符、1200 个词段。已有连字符不会自动变成断点。
- 两栏都须有文字，左栏须排到图饰底部。段落跨栏时两侧各至少两行，跨栏也不能连续两行断词。红色短线标出段末。小屏可选“原始尺寸”或展开文本。
- 每段非末行的空余格数平方求和，每次断词加 36，再加两栏行数差平方的 16 倍。代价越低越好。这是人为设定的排版偏好，未测量读者体验。
- SVG 导出当前所选排法。JSON 报告保存所有可行精确高度的联合最优解，最多每栏 40 行。上文命令可生成、核验、导出并复跑实验。无解时排法数组为空，SVG 命令以失败状态退出。

615 组可行合成任务中，联合排版较贪心法改善 411 组，另找回 8 组漏解。与分步法相比仅改善 3 组，其余 612 组持平，中位耗时也更长。示例经过挑选，不能据此推断一般收益。详见[技术报告](REPORT.md)。暂不支持中文正文、比例字体、自动断词或多页排版。SVG 保留文字，实际字体随环境变化，付印前请复核。未做实体印刷验证。采用 MIT 许可。
