# Fitting two columns without losing a legal break

## Problem

The [Adobe composition guide](https://helpx.adobe.com/indesign/desktop/format-and-style-text/composition-and-text-wrapping/set-text-composition.html) describes paragraph and single-line composition, keep violations and text wrapping. [W3C's multi-column example](https://www.w3.org/Talks/2012/0416-CSS-WWW2012/slide-multicol.html) illustrates minimum lines above and below a column break. This project asks a specific planning question. For a fixed grid, what is the best attainable line and column arrangement at each height? The use case is a design hypothesis. The constraints and weights are local choices. The baselines below are independent implementations of strategies, with no claim about the internals or performance of commercial tools.

## Why the split matters

Try the three paragraphs in the README with a four-row ceiling. The optimal left column reads “Bay 2 at / dusk again / A red / light” and the right reads “signals / boats / We go slowly / on”. Breaking the middle paragraph into four lines allows two on each side. The non-final line costs are 16, 49, 49, 25 and 0. Both baselines discard this legal arrangement before the split. In the night market fixture, an extra row allows a lower-cost option without splitting the middle paragraph. The fixture was chosen by varying copy and grid settings to surface the effect. Neither example contributes to the random benchmark.

## Algorithm and implementation

1. In core.mjs, a node represents a space, discretionary marker, paragraph boundary or start. Each directed edge consumes one valid line of one paragraph. A break at a marker costs one cell for the hyphen. If a line starts immediately after a broken marker, its preceding line ended in a hyphen. Excluding edges between two such markers enforces the adjacency rule, including at the gutter. Literal hyphens are ordinary characters.
2. Build prefix minima F(k,j) for exactly k left rows ending at position j. Each candidate adds one edge i → j to F(k−1,i), testing the row's actual capacity. Build suffix minima R(k,i) in reverse for full-width right rows. The empty prefix and suffix cost zero at their respective ends. An edge costs the square of unused cells unless it ends a paragraph, plus 36 for a discretionary break. Every edge strictly advances, so induction on row count gives each unrestricted minimum.
3. Keep a second minimum for each state, restricting only its gutter-facing edge. A left edge is legal if it ends a paragraph or starts after the beginning of that paragraph. A right edge is legal if it starts at a paragraph boundary or ends before the paragraph ends. In a split paragraph these tests prove that another line of the same paragraph exists on both sides. Applying the tests during every extension would incorrectly discard ordinary first or last lines.
4. Join the restricted minima at the same interior position j for each positive pair of row counts a,b through 40, requiring a at least the inset depth. Add 16(a−b)² and retain the cheapest candidate at exact height max(a,b). Any legal proof decomposes at one such position. Its two parts can be independently replaced by their restricted minima without changing feasibility or balance. Conversely every join satisfies all rules. Following one restricted pointer then ordinary pointers reconstructs an optimal proof. Equal-cost alternatives need not all be enumerated.
5. For N fragments, E line candidates, width W and row limit H, construction and storage of line strings cost at most O(EW + NW) with bounded fragment scans, plus input length. E is at most NW. Dynamic programming costs O(HE + H²N), with O(HN) table space and O(H²) returned line references. All scores fit signed 32-bit integers. The valid maximum is bounded by 80(63² + 36) + 16·39². The sentinel is one billion.
6. formats.mjs serialises the proof with escaped XML, explicit text lengths, a geometric ornament and paragraph ticks. The browser reuses cost tables while changing limits. A smaller ceiling removes splits but never changes a baseline's best line sequence for an already allowed total count. The CLI and UI share the solver. The independent Python oracle uses a separate formulation.

## Verification and limits

Linux x86-64, AMD EPYC 9V74, versions in [runtime.lock](runtime.lock). Synthetic data only. Measurements are a single run, with warmups where specified. Costs measure this objective alone.

| Gate | Evidence |
|---|---|
| Exhaustive checks on ≥500 jobs, zero score or witness mismatches | [615 jobs](evidence/reference.txt), 224 no-fit, 1,582 optimal exact heights, 670 splits and 2,003 hyphen breaks. Python enumerates every subset of optional breaks and each possible split, up to 16 optional offsets. Seed 20261229 plus fixtures. |
| Detect deliberate damage | Python rejected 13 changes including a valid but suboptimal layout. CLI rejected [altered copy](evidence/damaged.json) with unchanged length and score. CLI verification relies on recomputation. |
| ≥500 paired jobs with no cheaper feasible baseline | [648 jobs](evidence/benchmark.json), 615 feasible, 33 infeasible under the chosen ceiling. Every emitted composition rescored against the original paragraphs. |
| Maximum fragments under 5 seconds and peak process RSS below 384 MiB | 1,200 fragments, 64 cells, 24 paragraphs, eight inset rows in 14.32 ms. One 1,200-fragment paragraph took 63.52 ms plus 385.24 ms to build the baseline tables. Peak 195,948 KiB. These probes do not bound worst-case latency. |
| Browser checks | [Four viewports](evidence/browser.txt), both languages, keyboard, touch emulation, SVG geometry, literal markup, invalid and no-fit results, JSON and SVG download equivalence, refresh and console. [12 axe scans](evidence/axe.txt) with WCAG 2.0/2.1 A and AA tags, zero reported violations. Incomplete contrast checks supplemented with computed colours. |

### Comparators

Use identical inputs and row ceilings on one thread, each method running to completion. The exact timer includes the entire height table. Each baseline emits one layout. The script rotates through all six method orders equally, warms up on 36 cases and excludes witness checks from timing. Seed 1399875950, 108 jobs in each of six groups covering single paragraphs, short paragraphs, insets, discretionary breaks, tight budgets and plain copy. The tight group sets its ceiling from copy area with a seeded allowance. The other groups allow 40 rows. Error cases, ties and the generator are retained.

| Method | Joint score lower | Equal | Missed feasible | Median ms | p95 ms |
|---|---:|---:|---:|---:|---:|
| Longest legal line, then best legal split | 411 | 196 | 8 | 0.02143 | 0.08661 |
| Minimise line penalties separately for each total count, then find the best legal split among those sequences | 3 | 612 | 0 | 0.20140 | 1.05329 |
| Joint | — | — | 0 | 0.45737 | 1.14430 |

The stronger baseline was often sufficient. Joint search took longer at the median. In the saved example called beatsBoth, the three scores are 701, 663 and 420. On the paired sample the largest reduction against sequential was 319. An adversarial fixture exposing a miss does not imply a high miss rate. The long paragraph probe motivated caching both baselines per job. Initial composition is synchronous and can still pause the interface.

### Product review and reproduction

An early phone-size run failed a bounding-box check. At a 340 px preview width, Chromium reported a 492.40-unit bounding box for a 490-unit line. Requesting geometric precision restored 490 without widening the tolerance. Review also moved paragraph ticks away from the top-left artwork. Other font renderers, physical printing, physical phones and screen readers remain untested. The original ornament and fictional story are distributed with the MIT source.

Run the README commands for solver checks. Install Chromium as chromium on PATH for the following optional checks. Python dependencies are pinned in requirements.txt and axe-core in qa/package-lock.json. QA licenses are Apache-2.0 for Playwright, MIT and PSF terms for greenlet, MIT for pyee, PSF for typing_extensions and MPL-2.0 for axe-core. No third-party packages or fonts are in the static release.

```sh
python3 -m venv ../env
../env/bin/python -m pip install -r requirements.txt
npm ci --prefix qa --ignore-scripts
../env/bin/python -I -B browser.py ../shots
../env/bin/python -I -B a11y.py
python3 -I -B release.py ../source.zip
python3 -I -B release.py --site ../site.zip
```

Choose unused output paths. browser.py stages the nine-file allowlist under /galleyfit/ and checks each served asset except the hidden deployment marker. Add --live after the output directory to check the deployed site. The source archive includes a SHA-256 manifest. The site has no network dependency beyond its own files.
