# SQIP vs LQIP on a page with 25 different photos

**Question:** many different images on one page, each with an inline placeholder. SQIP previews are SVG markup that repeats (the same tags, attributes and, for variant B, the same shape), so compression can reuse it across images. LQIP previews are tiny raster files in base64, whose pixel data neither compresses nor repeats. Does SQIP come out smaller in transferred bytes?

**Answer:**

<!-- claims:summary -->
- **Bytes:** reduced SQIP settings (`primitive3-q16`, `shapes2-q16`) are smaller than the smallest LQIP in 27 of 40 cells, all at N ≥ 1.
- **Equal similarity:** LQIP wins: SQIP needs more bytes for the same SSIM, and the most similar LQIPs are out of SQIP's reach.
- **Default SQIP:** 1.4× the bytes of `lqip-16-webp`, at lower SSIM.
<!-- /claims -->

Every number in this report sits in a generated block (`<!-- claims:… -->`). `run.ts` writes these blocks from the pinned results, `--check` fails when they differ from the data, and a test rejects measured numbers outside them.

<!-- claims:answer -->
- **Equal bytes** (N=25, Brotli 11, spread layout). For each point on the SQIP front, the most similar LQIP that costs no more is closer to the photo in 6 of 6 cases:
  - `shapes3-q16` 60.8 B, SSIM 0.570, against `lqip-8-webp` 56.4 B, SSIM 0.575;
  - `shapes4-q16` 72.1 B, SSIM 0.573, against `lqip-8-avif` 64.3 B, SSIM 0.576;
  - `shapes4` 84.9 B, SSIM 0.573, against `lqip-12-webp` 73.4 B, SSIM 0.585;
  - `shapes6-q16` 95.9 B, SSIM 0.579, against `lqip-16-webp` 90.3 B, SSIM 0.596;
  - `shapes6` 111.1 B, SSIM 0.580, against `lqip-16-avif` 109.7 B, SSIM 0.597;
  - `shapes-q16` 116.5 B, SSIM 0.586, against `lqip-16-avif` 109.7 B, SSIM 0.597;
  - `shapes2-q16` 47.4 B, SSIM 0.566 has no LQIP at or below its budget (the cheapest LQIP, `lqip-8-webp`, costs 56.4 B).
- **Equal similarity.** Matching an LQIP's SSIM takes SQIP 1.49–1.70× its bytes:
  - `lqip-8-webp` (56.4 B, SSIM 0.575): cheapest SQIP at least as similar is `shapes6-q16` (95.9 B, SSIM 0.579);
  - `lqip-8-avif` (64.3 B, SSIM 0.576): cheapest SQIP at least as similar is `shapes6-q16` (95.9 B, SSIM 0.579);
  - `lqip-12-webp` (73.4 B, SSIM 0.585): cheapest SQIP at least as similar is `shapes-q16` (116.5 B, SSIM 0.586);
  - no SQIP reaches `lqip-16-webp`, `lqip-16-avif`, `lqip-32-avif`, `lqip-32-png`. The highest SQIP SSIM is 0.586.
- **Smallest overall.** Across 40 cells (5 compressors × 2 layouts × N = 1, 5, 10, 25), the smallest LQIP (`lqip-8-webp`) beats the smallest SQIP in 13. SQIP is smaller in 27, all at N ≥ 1:
  - gzip 6, adjacent, N=1: `primitive3-q16` 115.0 B vs `lqip-8-webp` 116.0 B;
  - gzip 6, adjacent, N=5: `shapes2-q16` 67.8 B vs `lqip-8-webp` 75.4 B;
  - gzip 6, adjacent, N=10: `shapes2-q16` 56.8 B vs `lqip-8-webp` 66.9 B;
  - gzip 6, adjacent, N=25: `shapes2-q16` 48.6 B vs `lqip-8-webp` 60.1 B;
  - gzip 6, spread, N=5: `shapes2-q16` 81.1 B vs `lqip-8-webp` 84.6 B;
  - gzip 6, spread, N=10: `shapes2-q16` 72.3 B vs `lqip-8-webp` 80.0 B;
  - gzip 6, spread, N=25: `shapes2-q16` 66.4 B vs `lqip-8-webp` 77.3 B;
  - gzip 9, adjacent, N=1: `primitive3-q16` 115.0 B vs `lqip-8-webp` 116.0 B;
  - gzip 9, adjacent, N=5: `shapes2-q16` 67.9 B vs `lqip-8-webp` 75.4 B;
  - gzip 9, adjacent, N=10: `shapes2-q16` 56.6 B vs `lqip-8-webp` 67.0 B;
  - gzip 9, adjacent, N=25: `shapes2-q16` 48.4 B vs `lqip-8-webp` 60.0 B;
  - gzip 9, spread, N=5: `shapes2-q16` 81.5 B vs `lqip-8-webp` 84.4 B;
  - gzip 9, spread, N=10: `shapes2-q16` 72.3 B vs `lqip-8-webp` 80.2 B;
  - gzip 9, spread, N=25: `shapes2-q16` 66.1 B vs `lqip-8-webp` 77.2 B;
  - Brotli 5, adjacent, N=5: `shapes2-q16` 64.2 B vs `lqip-8-webp` 70.6 B;
  - Brotli 5, adjacent, N=10: `shapes2-q16` 53.5 B vs `lqip-8-webp` 64.3 B;
  - Brotli 5, adjacent, N=25: `shapes2-q16` 45.6 B vs `lqip-8-webp` 56.6 B;
  - Brotli 5, spread, N=5: `shapes2-q16` 74.5 B vs `lqip-8-webp` 76.9 B;
  - Brotli 5, spread, N=10: `shapes2-q16` 63.7 B vs `lqip-8-webp` 68.7 B;
  - Brotli 5, spread, N=25: `shapes2-q16` 56.6 B vs `lqip-8-webp` 62.8 B;
  - Brotli 11, adjacent, N=1: `primitive3-q16` 107.0 B vs `lqip-8-webp` 120.0 B;
  - Brotli 11, adjacent, N=5: `shapes2-q16` 61.6 B vs `lqip-8-webp` 71.8 B;
  - Brotli 11, adjacent, N=10: `shapes2-q16` 48.8 B vs `lqip-8-webp` 62.4 B;
  - Brotli 11, adjacent, N=25: `shapes2-q16` 40.9 B vs `lqip-8-webp` 54.5 B;
  - Brotli 11, spread, N=5: `shapes2-q16` 68.7 B vs `lqip-8-webp` 76.8 B;
  - Brotli 11, spread, N=10: `shapes2-q16` 57.5 B vs `lqip-8-webp` 67.6 B;
  - Brotli 11, spread, N=25: `shapes2-q16` 47.4 B vs `lqip-8-webp` 56.4 B;
- **The default SQIP still needs more bytes:** `shapes8-blur-q16` 126.1 B, SSIM 0.581, against `lqip-16-webp` 90.3 B, SSIM 0.596. It replaced `sqip-default` (141.5 B, SSIM 0.578) in 1.0.0-beta.7.
- **Compression favours SQIP.** With its best Brotli 11 embedding, `shapes8-blur-q16` keeps 25.5 % of its raw bytes and `lqip-16-webp` 37.9 % (spread; adjacent 23.0 % and 42.1 %).
<!-- /claims -->

Plot: `results/curve.svg` (bytes per image against SSIM, both families, fronts joined).
Tables:
- `results/facts.md`: fronts, equal bytes, equal similarity, every cell, by N;
- `results/results.md`: every method and embedding.

Run: `node benchmark/sqip-vs-lqip/run.ts`, 2026-12-25, on beta.5 (origin/master fe8f5c3 merged in), Node v24.18.0, sharp 0.35.6 (libvips 8.18.8, librsvg 2.63.4), Chromium 154 for similarity. The first 25 methods were generated on beta.4, the rest on beta.5. The snapshots are pinned in `corpus/`.

## 1. Method

- **Photos (25):** the 11 photos in `demo/public/original` and 14 Unsplash photos picked to vary the subject (face, landscape, food, product, dark night city, bright beach, busy crowd, plain wall, forest, flower close-up, cat, architecture, desert, coffee).
  - Credits, provenance, licence and checksums: `CREDITS.md`, `photos.json`.
  - All methods start from the same committed ~1200 px WebP copies (`demo-app/public/compare-photos`). `download.ts` rebuilds them and checks the sha256 of every original and every Unsplash download.
- **Methods (66, `config.ts`):**
  - **LQIP:** 8, 12, 16 and 32 px wide, in WebP, JPEG, AVIF and PNG (quality 50 for the lossy formats). They are made with sharp and embedded as `data:` URIs, with the base64 overhead included.
  - **blurhash:** 4×3 components. Decoding needs JavaScript: one inline script (the package's `decode` bundled with esbuild, `corpus/blurhash-decoder.js`) fills a 32 px `<canvas>` per image. The script is counted once per page.
  - **SQIP A (blurred):**
    - `shapes8-blur-q16` = shapes 8 + blur + svgo with 16 colour levels, the sqip default since beta.7; `sqip-default` = primitive 8 + blur + svgo, the default before that; `sqip-default-q16` adds `colorLevels: 16`;
    - the detail sweep `primitive{3,4,6}-blur` and `pixels{3,4,5}-blur`, each also `-q16`.
  - **SQIP B (unblurred style):**
    - `primitive-noblur` (8 primitives) and `primitive{3,4,6}`;
    - `triangle`;
    - `shapes` (sqip-plugin-shapes, 8 combo shapes) and `shapes{2,3,4,6}`;
    - `pixels` (v2, 8 pixels, merged cells) and `pixels{3,4,5}`;
    - `pixels-palette`, `pixels5-palette`: recoloured to four neutral greys;
    - `logo-grid`: pixels 8 + shape-transform with `demo-app/shapes/osi-solid.svg`;
    - `logo-shapes`: shapes fitted with the same logo shape;
    - most also with `colorLevels: 16` (`*-q16`).
  - Blurred and unblurred variants of one detail level come from the same sqip run per photo; the blur is the last step.
- **Embeddings:** the multi-preview strategies, each scaling the placeholder to the card.
  - SVG: `mini-uri-img`, `inline-svg-vb`, `group-previews` (the shipped helper, one `<style>`) and `hoisted-vb` (shared defs once per page, so the logo `<symbol>` is sent once).
  - `-vb`: multi-preview's inline strategy plus a root `viewBox` where the SVG has none. Primitive, pixels and logo-grid output lacks one, and inline it would not scale. The `viewBox` is counted.
  - LQIP: `native-img` (an `<img>` data URI) and `group-previews`.
  - Tables quote the smallest embedding per method.
- **Pages:** multi-preview's `page.ts` article grid. `adjacent` puts cards back to back; `spread` adds a few KB of prose after each card (`SPREAD_FILLER_MIN`/`MAX`).
- **Cost:** Δ = page with N placeholders minus the same page without them, divided by N (bytes per image).
- **Orders:** 6 seeded orders of the photos; a page with N images takes the first N of an order. Tables give the median and the (min–max) across orders.
- **Similarity:** each placeholder scaled to the displayed width (`DISPLAY_WIDTH`, 400 CSS px) and compared with the photo at the same size.
  - Metrics: SSIM on 8×8 luma windows (`scripts/benchmark/metrics.ts`) and the mean absolute RGB difference.
  - Two renderers: sharp/librsvg (deterministic, in `results.json`, checked by `--check`) and Chromium screenshots (`browser.ts`). Fronts and plot use Chromium.
  - The renderers disagree on blurred SVG: librsvg fades the blur filter to transparent at the edges, where Chromium keeps the oversized background rect opaque.

<!-- claims:renderers -->
- sharp and Chromium agree within 0.010 SSIM for 51 methods; Chromium scores 0.012–0.038 higher for the 15 blurred ones (`sqip-default`, `sqip-default-q16`, `primitive3-blur`, `primitive3-blur-q16`, `primitive4-blur`, `primitive4-blur-q16`, `primitive6-blur`, `primitive6-blur-q16`, `pixels3-blur`, `pixels3-blur-q16`, `pixels4-blur`, `pixels4-blur-q16`, `pixels5-blur`, `pixels5-blur-q16`, `shapes8-blur-q16`).
- Chromium render of 25 placeholders (median of 3 per method): 34–167 ms; single runs 21–170 ms.
- blurhash decode of 25 hashes at 32 px in Node: median 4.9 ms (min 4.8, max 9.8).
<!-- /claims -->

## 2. Size against similarity at N = 25

Brotli 11, spread layout, best embedding, median over the orders; SSIM in Chromium. Front = no cheaper method of the same family is as similar.

<!-- claims:fronts -->
| LQIP front | B/image | SSIM | | SQIP front | B/image | SSIM |
|---|---:|---:|---|---|---:|---:|
| lqip-8-webp | 56.4 | 0.575 | | shapes2-q16 | 47.4 | 0.566 |
| lqip-8-avif | 64.3 | 0.576 | | shapes3-q16 | 60.8 | 0.570 |
| lqip-12-webp | 73.4 | 0.585 | | shapes4-q16 | 72.1 | 0.573 |
| lqip-16-webp | 90.3 | 0.596 | | shapes4 | 84.9 | 0.573 |
| lqip-16-avif | 109.7 | 0.597 | | shapes6-q16 | 95.9 | 0.579 |
| lqip-32-avif | 208.1 | 0.639 | | shapes6 | 111.1 | 0.580 |
| lqip-32-png | 1545.9 | 0.651 | | shapes-q16 | 116.5 | 0.586 |

- Methods on the SQIP front: `shapes`.
- Below the fronts: `pixels3-q16` 50.1 B, SSIM 0.543; `pixels3-blur-q16` 62.3 B, SSIM 0.553; `primitive3-q16` 55.5 B, SSIM 0.564; `primitive3-blur-q16` 64.6 B, SSIM 0.566; `blurhash` 70.2 B, SSIM 0.544.
- Default chains: `shapes8-blur-q16` 126.1 B, SSIM 0.581 (hoisted-vb); `sqip-default` 141.5 B, SSIM 0.578 (group-previews); `sqip-default-q16` 124.0 B, SSIM 0.579 (hoisted-vb); `logo-shapes-q16` 150.6 B, SSIM 0.570 (group-previews); `logo-grid-q16` 186.5 B, SSIM 0.308 (hoisted-vb).
<!-- /claims -->

### Soft previews and the overall look

Similarity compares photo and placeholder at the displayed width, not at the photo's full size. Even there it mostly rewards fine detail, which no placeholder has. The overall look shrinks both first, so only large areas and colours count.

Few hard-edged shapes are small but look rough. One SVG filter for the whole page softens all of them (`SOFT_FILTER` in `strategies.ts`). It raises the alpha after the blur, which keeps the edges filled. A plain CSS `blur()` fades the edges, and enlarging the placeholder to hide that lowers the similarity. `backdrop-filter` did not show up in Firefox and WebKit on the demo pages. The blur is for the eye: it does not make SQIP more similar than LQIP.

<!-- claims:soft -->
Scores in Chromium 154.0.8037.0. Overall look: photo and placeholder shrunk to 48 px before SSIM.

| method | B/image | similarity | with blur | overall look | with blur |
|---|---:|---:|---:|---:|---:|
| `lqip-8-webp` | 56.4 | 0.575 | 0.578 | 0.53 | 0.51 |
| `lqip-12-webp` | 73.4 | 0.585 | 0.586 | 0.63 | 0.60 |
| `lqip-16-webp` | 90.3 | 0.596 | 0.591 | 0.71 | 0.65 |
| `blurhash` | 70.2 | 0.544 | 0.546 | 0.35 | 0.35 |
| `sqip-default` | 141.5 | 0.578 | 0.576 | 0.54 | 0.52 |
| `shapes8-blur-q16` | 126.1 | 0.581 | 0.579 | 0.57 | 0.54 |
| `shapes2-q16` | 47.4 | 0.566 | 0.569 | 0.46 | 0.44 |
| `shapes4-q16` | 72.1 | 0.573 | 0.578 | 0.54 | 0.51 |
| `shapes6-q16` | 95.9 | 0.579 | 0.583 | 0.60 | 0.56 |
| `shapes-q16` | 116.5 | 0.586 | 0.586 | 0.65 | 0.60 |
| `pixels4-q16` | 67.3 | 0.549 | 0.561 | 0.33 | 0.36 |

- The overall look separates the methods better: it ranges from 0.10 to 0.91, similarity at 400 px from 0.308 to 0.651.
- The blur changes the similarity of the shapes with 16 colour levels by 0.001 to 0.005 and their overall look by -0.05 to -0.01.
<!-- /claims -->

## 3. By N

Brotli 11, bytes per image, median (min–max at N=1) over orders. Gzip and the other methods: `results/facts.md`, `results/results.md`.

<!-- claims:byN -->
| method | SSIM | spread N=1 | N=5 | N=10 | N=25 | adjacent N=1 | N=5 | N=10 | N=25 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| lqip-8-webp | 0.575 | 98 (88–140) | 77 | 68 | 56 | 120 (93–141) | 72 | 62 | 55 |
| lqip-12-webp | 0.585 | 126 (107–193) | 98 | 86 | 73 | 152 (103–209) | 91 | 79 | 72 |
| lqip-16-webp | 0.596 | 147 (132–247) | 116 | 102 | 90 | 157 (121–254) | 110 | 96 | 89 |
| shapes2-q16 | 0.566 | 112 (102–126) | 69 | 58 | 47 | 111 (92–122) | 62 | 49 | 41 |
| shapes3-q16 | 0.570 | 122 (117–141) | 82 | 71 | 61 | 125 (115–134) | 74 | 61 | 53 |
| shapes4-q16 | 0.573 | 144 (139–161) | 90 | 83 | 72 | 136 (131–147) | 84 | 72 | 65 |
| pixels3-q16 | 0.543 | 131 (121–164) | 74 | 70 | 50 | 126 (122–156) | 66 | 58 | 45 |
| primitive3-blur-q16 | 0.566 | 188 (186–217) | 99 | 81 | 65 | 184 (179–193) | 86 | 68 | 56 |
| sqip-default | 0.578 | 313 (291–327) | 190 | 164 | 141 | 298 (274–312) | 176 | 150 | 134 |
| shapes8-blur-q16 | 0.581 | 287 (279–304) | 170 | 146 | 126 | 273 (261–281) | 154 | 132 | 114 |

- From N=1 to N=25 (Brotli 11, spread) `shapes2-q16` drops by 57.5 %, `lqip-8-webp` by 42.5 % and `sqip-default` by 54.8 %.
- Under Brotli 11 `shapes2-q16` passes `lqip-8-webp` between N=1 and N=5 when cards are spread out, and is smaller from N=1 when they are adjacent.
- Header effect: `lqip-8-avif` is 503.8 B raw but 64.3 B with Brotli 11 (12.8 %).
- gzip with spread cards: the smallest SQIP is smaller than the smallest LQIP in 6 of 8 cells (gzip 9, N=25: `shapes2-q16` 66.1 B vs `lqip-8-webp` 77.2 B).
- Image order at N=25: the largest deviation of one order from the median is 10.8 % (`pixels3-q16`, `group-previews`, spread, Brotli 5: 1456–1638 B for 25 images, median 1632 B); 2142 of 2290 method × embedding × layout × compressor combinations stay within 2 %. At N=1 one photo decides, e.g. `lqip-16-webp` 147 (132–247) B.
<!-- /claims -->

- **Repetition is what lets reduced SQIP catch up.**
  - Each SQIP preview carries its own coordinates and colours, which do not repeat across images. The tags and attributes around them compress away, and fewer shapes leave fewer unique numbers.
  - LQIP base64 mostly compresses back towards its binary size plus the shared header.
- **gzip vs Brotli:** gzip's 32 KiB window loses the shared context when cards are spread out (cell counts in the block above).

## 4. Cheapest embedding

Bytes per image at N=25 (next best in brackets).

<!-- claims:embeddings -->
| method | Brotli 11 spread | gzip 9 spread | Brotli 11 adjacent | gzip 9 adjacent |
|---|---|---|---|---|
| shapes8-blur-q16 | hoisted-vb 126.1 (next group-previews 130.4) | group-previews 171.9 (next hoisted-vb 172.3) | hoisted-vb 113.8 (next inline-svg-vb 117.6) | hoisted-vb 133.9 (next inline-svg-vb 139.6) |
| sqip-default | group-previews 141.5 (next hoisted-vb 143.7) | group-previews 199.4 (next hoisted-vb 207.7) | hoisted-vb 133.5 (next inline-svg-vb 137.0) | hoisted-vb 159.1 (next inline-svg-vb 164.7) |
| sqip-default-q16 | hoisted-vb 124.0 (next group-previews 127.2) | group-previews 175.2 (next hoisted-vb 179.4) | hoisted-vb 113.4 (next inline-svg-vb 118.1) | hoisted-vb 138.6 (next inline-svg-vb 144.7) |
| primitive3-blur-q16 | hoisted-vb 64.6 (next inline-svg-vb 68.4) | hoisted-vb 92.6 (next inline-svg-vb 100.2) | hoisted-vb 56.3 (next inline-svg-vb 60.9) | hoisted-vb 68.3 (next inline-svg-vb 73.9) |
| shapes2-q16 | inline-svg-vb 47.4 (next hoisted-vb 47.4) | inline-svg-vb 66.1 (next hoisted-vb 66.1) | inline-svg-vb 40.9 (next hoisted-vb 40.9) | inline-svg-vb 48.4 (next hoisted-vb 48.4) |
| shapes4-q16 | inline-svg-vb 72.1 (next hoisted-vb 72.1) | inline-svg-vb 100.3 (next hoisted-vb 100.3) | inline-svg-vb 64.6 (next hoisted-vb 64.6) | inline-svg-vb 75.7 (next hoisted-vb 75.7) |
| lqip-16-webp | group-previews 90.3 (next native-img 95.0) | group-previews 122.1 (next native-img 125.6) | native-img 89.4 (next group-previews 91.2) | native-img 97.9 (next group-previews 102.7) |

- Brotli 11, spread: `group-previews` is the cheapest embedding for 28 of 49 SQIP methods; not for `sqip-default-q16`, `logo-grid`, `logo-grid-q16`, `shapes2`, `shapes2-q16`, `shapes3`, `shapes3-q16`, `shapes4`, `shapes4-q16`, `primitive3-blur`, `primitive3-blur-q16`, `primitive3`, `primitive3-q16`, `primitive4-blur`, `primitive4-blur-q16`, `primitive4-q16`, `primitive6-blur`, `primitive6-blur-q16`, `pixels3-blur`, `pixels3-blur-q16`, `shapes8-blur-q16`.
- gzip 9, spread: `group-previews` is the cheapest embedding for 36 of 49 SQIP methods; not for `shapes2`, `shapes2-q16`, `shapes3`, `shapes3-q16`, `shapes4-q16`, `primitive3-blur`, `primitive3-blur-q16`, `primitive3-q16`, `primitive4-blur`, `primitive4-blur-q16`, `primitive6-blur-q16`, `pixels3-blur`, `pixels3-blur-q16`.
- Brotli 11, adjacent: `group-previews` is the cheapest embedding for 12 of 49 SQIP methods (`primitive-noblur`, `triangle`, `triangle-q16`, `pixels`, `pixels-q16`, `pixels-palette`, `logo-shapes`, `logo-shapes-q16`, `pixels4`, `pixels5-blur-q16`, `pixels5`, `pixels5-q16`).
- gzip 9, adjacent: `group-previews` is the cheapest embedding for 3 of 49 SQIP methods (`triangle`, `pixels`, `pixels-palette`).
<!-- /claims -->

Which embedding wins depends on the method, the layout and the compressor; the counts above say how often grouping all previews in one stylesheet pays. For previews with very few shapes, the CSS rule and URL encoding per preview probably cost more than grouping saves.

## 5. Variant B: a deliberate style

<!-- claims:variantB -->
- Sending the logo `<symbol>` once (`hoisted-vb` against `inline-svg-vb`, Brotli 11, N=25) saves 13.9 %–21.8 % for the grid and 7.1 %–9.6 % for the shapes.
- The logo variants still cost 150.6–292.8 B per image (spread), 1.7–3.2× `lqip-16-webp`; SSIM 0.308 for `logo-grid-q16`, 0.570 for `logo-shapes-q16`.
- pixels v2: `pixels` 272.5 B, SSIM 0.548, `pixels-q16` 166.5 B, SSIM 0.546, `pixels3-q16` 50.1 B, SSIM 0.543; with the 4-grey palette `pixels-palette` 114.0 B, SSIM 0.537, `pixels5-palette` 68.0 B, SSIM 0.541.
<!-- /claims -->

- The grid's cost is the per-cell `<use>` attributes (position and fill per cell), not the shape. The grid also shows no background between the logos (pixels without a background rect), which lowers its similarity.
- **Similarity undervalues a style.** A logo grid, flat shapes or a grey pixel grid are meant to look like a pattern, not like the photo. A low SSIM measures that design choice, not a defect.
- **Not measured:** a branded look applied as page-level CSS (one background or pattern shared by all cards). It would add almost nothing per extra image, since nothing is per-image, but this benchmark did not test it.

## 6. Decode, render and JavaScript

| method | JavaScript | decode / render |
|---|---|---|
| LQIP data URI (`<img>` or CSS background) | none | the browser decodes a tiny raster and scales it; AVIF needs a browser with AVIF support (all current engines) |
| blurhash | required: one inline script | main-thread decode (timing in section 1); nothing shows before the script runs, and nothing without JS |
| SQIP A (blur) | none | the browser rasterises each SVG with a blur filter |
| SQIP B (shapes, pixels, logo) | none | plain SVG fills; the logo grid paints one `<use>` per cell |

Reruns of the same method varied as much as different methods (timings in section 1). This machine is in daily use, so it cannot rank the methods by render or paint cost; sizes are the reliable result.

## 7. Recommendation (ranked)

<!-- claims:recommendation -->
1. **Default for photo grids: `lqip-16-webp`** (90.3 B, SSIM 0.596, N=25, Brotli 11, spread). Smaller: `lqip-12-webp` (73.4 B, SSIM 0.585) or `lqip-8-webp` (56.4 B, SSIM 0.575); closer: `lqip-32-avif` (208.1 B, SSIM 0.639).
2. **SQIP when its look is wanted:** sqip-plugin-shapes forms the whole SQIP front (every point); its `colorLevels: 16` points: 2 shapes 47.4 B / 0.566, 3 shapes 60.8 B / 0.570, 4 shapes 72.1 B / 0.573, 6 shapes 95.9 B / 0.579, 8 shapes 116.5 B / 0.586. SSIM 0.579 or more needs 6 shapes or more.
   - For a blurred SQIP: `primitive3-blur-q16` 64.6 B, SSIM 0.566 against the default `shapes8-blur-q16` 126.1 B, SSIM 0.581.
   - Cheapest embedding at N=25 (more in the embedding table): `sqip-default`: Brotli 11 spread group-previews, gzip 9 spread group-previews, Brotli 11 adjacent hoisted-vb, gzip 9 adjacent hoisted-vb; `primitive3-blur-q16`: Brotli 11 spread hoisted-vb, gzip 9 spread hoisted-vb, Brotli 11 adjacent hoisted-vb, gzip 9 adjacent hoisted-vb; `shapes2-q16`: Brotli 11 spread inline-svg-vb, gzip 9 spread inline-svg-vb, Brotli 11 adjacent inline-svg-vb, gzip 9 adjacent inline-svg-vb.
3. **blurhash** costs 29.4 B per extra image (N 10→25, Brotli 11, spread) once its script is on the page, and 70.2 B on average at N=25, at SSIM 0.544. On that average, `lqip-8-webp` (56.4 B, SSIM 0.575) is cheaper and more similar, and `shapes2-q16` (47.4 B, SSIM 0.566) is cheaper and more similar.
4. **SQIP is smaller than the smallest LQIP in 27 of 40 cells**, all at N ≥ 1, by at most 13.6 B per image. Wherever an LQIP fits the same budget, it is closer to the photo (6 of 6 front points), so SQIP does not save bytes at equal likeness.
<!-- /claims -->

Notes:
- Item 2: few shapes buy bytes at the cost of likeness.
- Item 3: blurhash needs JavaScript and shows nothing before its script runs.
- Suggestion, not measured: a brand style as page-level CSS rather than per image.

The demo app has one page per curated method (`/placeholders/`), including the reduced SQIP variants, so these results can be checked with PageSpeed Insights once the site is deployed.

## 8. Limitations

- One corpus of photos, one display width, one card layout. Pages with very different markup, or a different compressor setup on the server, shift the numbers.
  - The default-detail gap is robust.
  - The reduced-detail cross-overs are within a few bytes and can flip.
- Similarity is SSIM on luma plus the mean RGB difference. It does not model perceived quality and undervalues deliberate styles (section 5).
- LQIP is scaled by the browser's default filter, without the CSS `filter: blur()` many LQIP setups add, which would make it look smoother at no byte cost.
- Detail levels stop at 2 shapes, 3 primitives and 3 pixels, and LQIP at 8 px; smaller settings were not measured.
- primitive and triangle output is not deterministic; the numbers are pinned to the checked-in `corpus/`. `--regenerate` rebuilds it, after which the numbers move slightly.
- `--check` recomputes sizes and the librsvg similarity. The Chromium similarity and the timings come from `browser.ts` and are not rechecked.
- Timings are from a busy laptop and only indicate order of magnitude.
- The Unsplash downloads are resized by Unsplash's image service. If it changes its encoder, the checksums in `photos.json` stop matching; the committed WebP copies remain the pinned input.
