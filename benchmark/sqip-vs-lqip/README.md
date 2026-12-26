# SQIP vs LQIP benchmark

Transfer size and similarity of 65 placeholder methods (LQIP 8/12/16/32 px in WebP/JPEG/AVIF/PNG, blurhash, SQIP blurred and unblurred styles at several detail levels, pixels v2 with and without palette, a shared logo shape) on one HTML page with up to 25 different photos. Findings: [REPORT.md](REPORT.md). Generated tables: [results/results.md](results/results.md), size against similarity: [results/curve.svg](results/curve.svg), every number the report quotes: [results/facts.md](results/facts.md) (`--check` fails when it is stale). The numbers in REPORT.md live in `<!-- claims:… -->` blocks written by `claims.ts`; `--check` and a test fail when they differ from the data.

```sh
npm run build                                   # sqip packages are used from dist/
npm run bench:sqip-vs-lqip                      # measure the pinned corpus, write results/ (~3 min)
node benchmark/sqip-vs-lqip/run.ts --check      # recompute and compare with results/results.json
node benchmark/sqip-vs-lqip/run.ts --md         # rewrite results.md from results.json + browser.json
node benchmark/sqip-vs-lqip/run.ts --regenerate [generator …]   # rebuild corpus/ from the photos with sqip
PLAYWRIGHT_MODULE=/path/to/playwright node benchmark/sqip-vs-lqip/browser.ts   # Chromium similarity + render timing
PLAYWRIGHT_MODULE=/path/to/playwright node benchmark/sqip-vs-lqip/soft.ts      # similarity with one CSS blur, and the overall look
node benchmark/sqip-vs-lqip/download.ts         # re-download the Unsplash photos (sha256-checked) and rebuild the WebP copies
npx vitest run benchmark/sqip-vs-lqip
```

- **Reuses benchmark/multi-preview:** `page.ts` (layouts), `sizing.ts` (raw, gzip 6/9, brotli 5/11), the snapshot format (`snapshot.ts` with its own `corpus/` dir), the capture plugin, and the strategies `native-img`, `mini-uri-img`, `inline-svg`, `group-previews` (`groupPreviews` from the built sqip) and `hoisted`; `inline-svg` and `hoisted` are wrapped as `inline-svg-vb` and `hoisted-vb`, which add a root `viewBox` where the SVG has none so the placeholder scales to the card. The one new strategy is `canvas-js` for blurhash (`strategies.ts`). Nothing in multi-preview's pinned results changes.
- **Photos** (`photos.json`, `photos.ts`, `CREDITS.md`): 11 demo originals and 14 Unsplash photos. The committed input is the ~1200 px WebP copies in `demo-app/public/compare-photos`. The demo comparison pages use the same copies. Full-size downloads go to `.cache/` (gitignored).
- **Methods** (`config.ts`): LQIP sizes and formats, blurhash components, and the sqip families with their stages. Adding a chain is one `FAMILIES` entry, then `--regenerate <generator>`.
- **Speed:** `run.ts` measures methods in parallel worker threads (`worker.ts`), one per CPU; `--check` recomputes every row.
- **Cost** (`measure.ts`): Δ = page minus the same page with zero previews, over 6 seeded orders and N ∈ {1, 5, 10, 25}, in both `adjacent` and `spread` layouts.
- **Similarity** (`similarity.ts`): SSIM and mean absolute RGB difference against the photo at 400 px, rasterised by sharp. `browser.ts` repeats this from Chromium screenshots.
- **Demo data:** `run.ts` also writes `demo-app/src/data/placeholder-compare.json`, the placeholders and per-image bytes of the curated demo methods.
