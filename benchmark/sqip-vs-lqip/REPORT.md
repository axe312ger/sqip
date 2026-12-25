# SQIP vs LQIP on a page with 25 different photos

**Question:** many different images on one page, each with an inline placeholder. SQIP previews are SVG markup that repeats (the same tags, attributes and, for variant B, the same shape), so compression can reuse it across images. LQIP previews are tiny raster files in base64, whose pixel data neither compresses nor repeats. Does SQIP come out smaller in transferred bytes?

**Answer: in bytes, a few heavily reduced SQIP settings can edge out the smallest LQIP on a full page; at equal similarity, LQIP wins.** Every number below is in `results/facts.md`, generated from the pinned results; `--check` fails if that file is stale.

- **Equal bytes.** In the budget both families cover (57–140 B per image; N=25, Brotli 11, spread layout), the nearest LQIP is closer to the photo than every SQIP on its front:
  - `shapes2-q16` at 55.7 B: SSIM 0.566, against 0.575 for the 8 px WebP (57.3 B);
  - `shapes3-q16` at 70.3 B: 0.570, against 0.585 for the 12 px WebP (74.2 B);
  - `shapes4-q16` at 84.1 B: 0.574, against 0.596 for the 16 px WebP (90.6 B).
- **Equal similarity.** SQIP needs 1.72–1.96× the bytes of the LQIP it matches, and no SQIP tested reaches the 16 px WebP.
  - Matching the 8 px WebP (0.575) takes `shapes6-q16`: 112.4 B, SSIM 0.580.
  - Matching the 12 px WebP (0.585) takes `shapes-q16`: 140.3 B, SSIM 0.586.
  - The highest SQIP SSIM is 0.586; the 16 px WebP reaches 0.596.
- **Smallest overall.** Across 40 cells (5 compressors × 2 layouts × N = 1, 5, 10, 25), the smallest LQIP (always the 8 px WebP) beats the smallest SQIP in 34. The six SQIP wins are all on full pages:
  - Brotli 11, N=25: `shapes2-q16` 55.7 vs 57.3 B (spread) and `pixels3-q16` 48.6 vs 54.5 B (adjacent);
  - Brotli 11 adjacent, N=10: `shapes2-q16` 58.0 vs 62.4 B;
  - adjacent at N=25 under Brotli 5 (54.8 vs 56.6), gzip 6 (59.4 vs 60.1) and gzip 9 (58.9 vs 60.0), all `shapes2-q16`.
  - At N=1 and N=5 the 8 px WebP is smaller everywhere.
- **The default SQIP loses clearly:** 182.8 B per image against 90.6 B for the 16 px WebP, at SSIM 0.578 vs 0.596.
- **Compression favours SQIP, but not enough.** With its best Brotli 11 embedding, SQIP default keeps 15.5 % of its raw bytes and the 16 px WebP 38.0 % (spread; adjacent 21.3 % and 42.1 %). The default still ends 2× larger; only cutting the detail to 2–3 shapes or pixels closes the gap, at the cost of likeness.

Plot: `results/curve.svg` (bytes per image against SSIM, both families, fronts joined). Tables: `results/facts.md` (fronts, equal bytes, equal similarity, every cell, by N) and `results/results.md` (all 65 methods and embeddings).

Run: `node benchmark/sqip-vs-lqip/run.ts`, 2026-12-25.
- Environment: beta.5 (origin/master fe8f5c3 merged in), Node v24.18.0, sharp 0.35.6 (libvips 8.18.8, librsvg 2.63.4), Chromium 154 for similarity.
- The first 25 methods were generated on beta.4, the rest on beta.5. Snapshots stay pinned in `corpus/`.

## 1. Method

- **Photos (25):** the 11 photos in `demo/public/original` and 14 Unsplash photos picked to vary the subject (face, landscape, food, product, dark night city, bright beach, busy crowd, plain wall, forest, flower close-up, cat, architecture, desert, coffee).
  - Credits, provenance, licence and checksums: `CREDITS.md`, `photos.json`.
  - All methods start from the same committed ~1200 px WebP copies (`demo-app/public/compare-photos`). `download.ts` rebuilds them and checks the sha256 of every original and every Unsplash download.
- **Methods (65):**
  - **LQIP:** 8, 12, 16 and 32 px wide, in WebP (q50), JPEG (mozjpeg q50), AVIF (q50) and PNG, made with sharp and embedded as `data:` URIs. The base64 overhead is included.
  - **blurhash:** 4×3 components. Decoding needs JavaScript: one inline script (the package's `decode` bundled with esbuild, 1982 B raw, 957 B Brotli) fills a 32 px `<canvas>` per image. The script is counted once per page.
  - **SQIP A (blurred):**
    - `sqip-default` = primitive 8 + blur + svgo, the sqip default chain;
    - `sqip-default-q16` adds `colorLevels: 16`;
    - detail sweep: `primitive{3,4,6}-blur` and `pixels{3,4,5}-blur`, each also `-q16`.
  - **SQIP B (unblurred style):**
    - `primitive-noblur` (8) and `primitive{3,4,6}`;
    - `triangle`;
    - `shapes` (sqip-plugin-shapes, 8 combo shapes) and `shapes{2,3,4,6}`;
    - `pixels` (v2, 8 pixels, merged cells) and `pixels{3,4,5}`;
    - `pixels-palette`, `pixels5-palette`: pixels 8 or 5 recoloured by sqip-plugin-palette to four neutral greys;
    - `logo-grid`: pixels 8 + shape-transform with `demo-app/shapes/osi-solid.svg`, a grid of one repeated logo;
    - `logo-shapes`: sqip-plugin-shapes fitted with the same logo shape;
    - most also with `colorLevels: 16` (`*-q16`).
  - Blurred and unblurred variants of one detail level come from the same sqip run per photo (the blur is the last step).
- **Embeddings:** the multi-preview strategies, all of which scale the placeholder to the card.
  - SVG: `mini-uri-img`, `inline-svg-vb`, `group-previews` (the shipped helper, one `<style>`) and `hoisted-vb`. `hoisted` sends shared defs once per page, so the logo `<symbol>` goes out once for all 25 images.
  - `-vb`: multi-preview's inline strategy plus a root `viewBox` where the SVG has none. Primitive, pixels and logo-grid output lacks one, and inline it would stay at its intrinsic 300 px. The `viewBox` is counted in the bytes.
  - LQIP: `native-img` (an `<img>` data URI) and `group-previews`.
  - Every table quotes the smallest embedding per method.
- **Pages:** multi-preview's `page.ts` article grid. `adjacent` puts cards back to back; `spread` adds 3.6–4.4 KB of prose after each card.
- **Cost:** Δ = page with N placeholders minus the same page without them, divided by N (bytes per image).
- **Orders:** 6 seeded orders of the 25 photos; a page with N images takes the first N of an order. Tables give the median and the (min–max) across orders.
- **Similarity:** each placeholder scaled to the displayed width (400 CSS px) and compared with the photo at the same size. SSIM is computed on 8×8 luma windows (`scripts/benchmark/metrics.ts`), next to the mean absolute RGB difference.
  - Two renderers: sharp/librsvg (in `results.json`, deterministic, checked by `--check`) and Chromium screenshots (`browser.ts`).
  - They agree within 0.010 SSIM for 51 methods. For the 14 blurred SQIP methods Chromium scores 0.029–0.039 higher: librsvg fades the blur filter to transparent at the edges, where Chromium keeps the oversized background rect opaque.
  - Fronts, plot and the tables here use the Chromium values.

## 2. Size against similarity at N = 25

Brotli 11, spread layout, best embedding, median over 6 orders; SSIM in Chromium. Front = no cheaper method of the same family is as similar (`results/facts.md`).

| LQIP front | B/image | SSIM | | SQIP front | B/image | SSIM |
|---|---:|---:|---|---|---:|---:|
| lqip-8-webp | 57.3 | 0.575 | | shapes2-q16 | 55.7 | 0.566 |
| lqip-8-avif | 65.4 | 0.576 | | shapes3-q16 | 70.3 | 0.570 |
| lqip-12-webp | 74.2 | 0.585 | | shapes4-q16 | 84.1 | 0.574 |
| lqip-16-webp | 90.6 | 0.596 | | shapes4 | 94.7 | 0.574 |
| lqip-16-avif | 110.5 | 0.597 | | shapes6-q16 | 112.4 | 0.580 |
| lqip-32-avif | 208.9 | 0.639 | | shapes6 | 124.8 | 0.580 |
| lqip-32-png | 1545.3 | 0.651 | | shapes-q16 (8) | 140.3 | 0.586 |

- The SQIP front is sqip-plugin-shapes only.
- Fewer primitives or pixels land below it:
  - `pixels3-q16`: 57.4 B, SSIM 0.542;
  - `pixels3-blur-q16`: 62.4 B, 0.553;
  - `primitive3-q16`: 79.1 B, 0.561;
  - `primitive3-blur-q16`: 83.9 B, 0.564.
- blurhash (70.2 B, 0.544) lies below both fronts.
- The default chains: `sqip-default` 182.8 B, `sqip-default-q16` with `group-previews` 167.7 B (both SSIM 0.578); `logo-shapes-q16` 180.7 B (0.571); `logo-grid-q16` 208.1 B (0.306).

## 3. By N

Brotli 11, bytes per image, median (min–max) over orders. Gzip and the other methods: `results/facts.md`, `results/results.md`.

| method | SSIM | spread N=1 | N=5 | N=10 | N=25 | adjacent N=1 | N=5 | N=10 | N=25 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| lqip-8-webp | 0.575 | 98 (88–140) | 77 | 68 | 57 | 120 (93–141) | 72 | 62 | 55 |
| lqip-12-webp | 0.585 | 126 (107–193) | 98 | 85 | 74 | 152 (103–209) | 91 | 79 | 72 |
| lqip-16-webp | 0.596 | 147 (132–247) | 116 | 102 | 91 | 157 (121–254) | 110 | 96 | 89 |
| shapes2-q16 | 0.566 | 155 (143–163) | 81 | 69 | 56 | 152 (135–163) | 72 | 58 | 49 |
| shapes3-q16 | 0.570 | 177 (143–179) | 100 | 84 | 70 | 161 (145–165) | 87 | 72 | 63 |
| shapes4-q16 | 0.574 | 194 (188–197) | 114 | 100 | 84 | 193 (180–198) | 102 | 88 | 76 |
| pixels3-q16 | 0.542 | 145 (130–185) | 83 | 77 | 57 | 160 (130–172) | 74 | 64 | 49 |
| primitive3-blur-q16 | 0.564 | 209 (188–229) | 118 | 102 | 84 | 191 (183–204) | 104 | 87 | 74 |
| sqip-default | 0.578 | 351 (326–376) | 238 | 210 | 183 | 345 (306–352) | 219 | 193 | 175 |

- **Repetition is what lets reduced SQIP catch up.** From N=1 to N=25 `shapes2-q16` drops by 64.1 % (spread), the 8 px WebP by 41.6 % and the default SQIP by 47.8 %.
  - Under Brotli 11 `shapes2-q16` passes the 8 px WebP between N=10 and N=25 when cards are spread out, and between N=5 and N=10 when they are adjacent.
- **Why:**
  - Each SQIP preview carries its own coordinates and colours, which do not repeat across images; the tags and attributes around them compress away. Fewer shapes leave fewer unique numbers.
  - LQIP base64 mostly compresses back towards its binary size plus the shared header. The 8 px AVIF shows the header effect most: 503.8 B raw but 65.4 B with Brotli 11 (13.0 %), because its large container header repeats on every image.
- **gzip vs Brotli:** under gzip 9 with spread cards no reduced SQIP wins (`shapes2-q16` 79.0 vs 77.2 B at N=25), because gzip's 32 KiB window loses the shared context.
  - `group-previews` recovers part of it at default detail: 238.7 vs 261.0 B inline for `sqip-default`, gzip 9 spread.
- **Order:** at N=25, no order moves a method's cost more than 6.5 % from its median.
  - The largest case is `shapes2-q16`, `mini-uri-img`, spread, Brotli 11: 1491–1624 B for 25 images, median 1524.5 B.
  - 2111 of 2250 combinations stay within 2 %.
  - At N=1 the spread is large (one photo decides), e.g. 132–247 B for the 16 px WebP.

## 4. Variant B: a deliberate style

- **One shared shape.** `logo-grid` (40–64 `<use>` of one symbol per image, mostly 48) and `logo-shapes` (8 shapes in the logo form) send the logo `<symbol>` once per page with `hoisted-vb`.
  - Against `inline-svg-vb` this saves 15.3–20.5 % for the grid and 7.3–8.8 % for the shapes, depending on layout and `colorLevels`.
  - They still cost 180.7–300.4 B per image at N=25, 2–3.3× a 16 px WebP.
  - The grid's cost is the per-cell `<use>` attributes (position and fill per cell), not the shape.
  - The grid shows no background between the logos (pixels without a background rect), which is part of why its similarity is low.
- **Similarity undervalues a style.** A logo grid, flat shapes or a grey pixel grid are meant to look like a pattern, not like the photo. SSIM 0.306 for `logo-grid-q16` or 0.541 for `pixels5-palette` measures the design choice, not a defect.
  - For variant B, compare bytes against "what else gives a branded look". A shared CSS background or one tiny image would cost almost nothing per extra image, since nothing is per-image.
  - Per image, the cheapest styles here are `shapes2-q16` (55.7 B) and `pixels3-q16` (57.4 B), N=25 spread.
- **pixels v2 and palette (beta.5).**
  - Merged cells alone do not make 8-pixel grids cheap: `pixels` 280.9 B and `pixels-q16` 205.0 B per image, because a photo has few equal neighbours.
  - Fewer pixels do: `pixels3-q16` costs 57.4 B.
  - Recolouring to four greys creates equal neighbours, and merging then collapses the grid: 122.2 B at 8 pixels, 72.1 B at 5 pixels.

## 5. Decode, render and JavaScript

| method | JavaScript | decode / render |
|---|---|---|
| LQIP data URI (`<img>` or CSS background) | none | the browser decodes a tiny raster and scales it; AVIF needs a browser with AVIF support (all current engines) |
| blurhash | required: 1 inline script (1982 B raw, 957 B Brotli) | main-thread decode: 25 hashes at 32 px took a median of 5.0 ms (min 4.8, max 16.7) in Node on this Mac; nothing shows before the script runs, and nothing without JS |
| SQIP A (blur) | none | the browser rasterises each SVG with a blur filter |
| SQIP B (shapes, pixels, logo) | none | plain SVG fills; the logo grid paints 40–64 `<use>` per image |

Rendering all 25 placeholders of a method in Chromium (set content until two frames are painted; median of 3 per method) took 23–159 ms, single runs 20–245 ms. Reruns of the same method varied as much as different methods, so this machine (in daily use) cannot rank the methods by render or paint cost. Sizes are the reliable result.

## 6. Recommendation (ranked)

1. **Default for photo grids: LQIP WebP data URI, 16 px.** It costs 90.6 B per image at N=25 (Brotli 11, spread) with SSIM 0.596.
   - Use 12 px (74.2 B, 0.585) or 8 px (57.3 B, 0.575) when bytes matter more than likeness, and 32 px AVIF (208.9 B, 0.639) when likeness matters.
   - WebP beats JPEG and PNG at every size; AVIF only pays at 32 px.
2. **SQIP when its look is wanted:** `shapes` with `colorLevels: 16` and few shapes. With 2–4 shapes it costs 55.7–84.1 B per image, the cheapest SQIP at every similarity level measured. On pages with 10 or more images under Brotli that is about the cost of an 8–16 px LQIP, for a flat-shape look instead of a blur.
   - For a blurred SQIP, use fewer primitives: `primitive3-blur-q16` costs 83.9 B (SSIM 0.564), against 182.8 B (0.578) for the default.
   - Keep `groupPreviews` for gzip or spread layouts.
   - A brand style is cheapest as page-level CSS rather than per image.
3. **blurhash** only where JavaScript is already present and many images share one page. Each extra image costs little (29.4 B at N 10→25), but blurhash needs the script, shows nothing before the script runs, and is below both fronts on similarity.
4. **Do not pick SQIP to save bytes at equal likeness.** In every comparable budget LQIP is closer to the photo. SQIP undercuts the smallest LQIP in 6 of 40 cells, all at N ≥ 10, by at most 5.9 B per image (`pixels3-q16`, adjacent, N=25, Brotli 11: 48.6 vs 54.5 B).

The demo app has one page per curated method (`/placeholders/`), including the reduced SQIP variants, so these results can be checked with PageSpeed Insights once the site is deployed.

## 7. Limitations

- One corpus of 25 photos, one display width (400 px), one card layout. Pages with very different markup, or a different compressor setup on the server, shift the numbers.
  - The default-detail gaps (about 2×) are robust.
  - The reduced-detail cross-overs are within a few bytes and can flip.
- Similarity is SSIM on luma plus the mean RGB difference. It does not model perceived quality and undervalues deliberate styles (section 4).
  - LQIP is scaled by the browser's default filter, without the CSS `filter: blur()` many LQIP setups add, which would make it look smoother at no byte cost.
- Detail levels stop at 2 shapes, 3 primitives and 3 pixels, and LQIP at 8 px. Smaller settings were not measured.
- primitive and triangle output is not deterministic; the numbers are pinned to the checked-in `corpus/`. `--regenerate` rebuilds it, after which the numbers move slightly.
- `--check` recomputes sizes and the librsvg similarity. The Chromium similarity and timings come from `browser.ts` and are not rechecked.
- Timings are from a busy laptop and only indicate order of magnitude.
- The Unsplash downloads are resized by Unsplash's image service. If it changes its encoder, the checksums in `photos.json` stop matching. The committed WebP copies remain the pinned input.
