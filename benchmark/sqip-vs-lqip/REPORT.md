# SQIP vs LQIP on a page with 25 different photos

**Question:** many different images on one page, each with an inline placeholder. SQIP previews are SVG markup that repeats (the same tags, attributes and, for variant B, the same shape), so compression can reuse it across images. LQIP previews are tiny raster files in base64, whose pixel data neither compresses nor repeats. Does SQIP come out smaller in transferred bytes?

**Answer: in bytes, reduced SQIP can win; at equal similarity, LQIP wins.**

- **Equal bytes:** at every byte budget LQIP looks closer to the photo. At about 56 B per image (N=25, Brotli 11, spread), `shapes2-q16` scores SSIM 0.566 and the 8 px WebP LQIP 0.575 (57 B). At 70–74 B it is 0.570 (`shapes3-q16`) against 0.585 (12 px WebP). At 84–91 B it is 0.574 (`shapes4-q16`) against 0.596 (16 px WebP).
- **Equal similarity:** SQIP needs more bytes for the same SSIM.
  - Reaching the 8 px WebP's 0.575 takes SQIP 112 B (`shapes6-q16`, 0.580); the next step down, `shapes4-q16`, gets 0.574 for 84 B. That is 1.5–2× the 57 B.
  - The most similar SQIP here, `shapes-q16`, reaches 0.586 for 140 B. LQIP gets 0.585 for 74 B and 0.596 for 91 B.
  - No SQIP setting tested gets above 0.586; LQIP reaches 0.639 (32 px AVIF, 209 B).
- **Smallest overall:** with few enough shapes or pixels, SQIP is the cheapest placeholder, but only on a full page and only under some compressors.
  - `shapes2-q16` (2 shapes, colorLevels 16) is smaller than the 8 px WebP LQIP at N=25 under Brotli 11 (adjacent 49 vs 55 B, spread 56 vs 57 B) and adjacent under Brotli 5 and gzip. It is also smaller adjacent under Brotli 11 at N=10.
  - `pixels3-q16` is smaller under Brotli 11 at N=25 (both layouts), adjacent at N=5 and 10, and adjacent under Brotli 5 at N=25.
  - At N=1 LQIP is smaller in every case (98 B vs 138–155 B, spread br11).
  - Over the 40 cells (5 compressors × 2 layouts × 4 N), the smallest LQIP beats the smallest SQIP in 33.
- **The default SQIP loses clearly:** 183 B per image against 91 B for the 16 px WebP (N=25, br11, spread), at SSIM 0.578 vs 0.596.
- **Compression does favour SQIP.** Brotli 11 keeps 22 % of the raw SQIP default bytes but 42 % of the raw LQIP 16 px WebP bytes. Repetition narrows the gap at default detail (about 4× larger raw, 2× after compression). Only fewer shapes close it, at the cost of likeness.

Plot: `results/curve.svg` (bytes per image against SSIM, both families, fronts joined); table: "Size against similarity" in `results/results.md`.

Run: `node benchmark/sqip-vs-lqip/run.ts`, 2026-12-25.
- Environment: beta.5 (origin/master fe8f5c3 merged in), Node v24.18.0, sharp 0.35.6 (libvips 8.18.8, librsvg 2.63.4), Chromium 154 for the browser cross-check.
- The first 25 methods were generated on beta.4 and their rows are unchanged after the merge; the pixels/palette and detail-sweep generators were generated on beta.5.
- Outputs:
  - tables: `results/results.md`
  - raw data: `results/results.json`
  - browser data: `results/browser.json`
  - side-by-side sheet: `results/contact-sheet.webp`

## 1. Method

- **Photos (25):** the 11 photos in `demo/public/original` and 14 Unsplash photos picked to vary the subject (face, landscape, food, product, dark night city, bright beach, busy crowd, plain wall, forest, flower close-up, cat, architecture, desert, coffee).
  - Credits, provenance, licence and checksums: `CREDITS.md`, `photos.json`.
  - All methods start from the same committed ~1200 px WebP copies (`demo-app/public/compare-photos`). `download.ts` rebuilds them, checking the sha256 of every original and every Unsplash download.
- **Methods (62):**
  - **LQIP:** 8, 12, 16 and 32 px wide, in WebP (q50), JPEG (mozjpeg q50), AVIF (q50) and PNG, made with sharp and embedded as `data:` URIs. The base64 overhead is included.
  - **blurhash:** 4×3 components. Decoding needs JavaScript: one inline script (the package's `decode` bundled with esbuild, 1982 B raw) fills a 32 px `<canvas>` per image. The script is counted once per page.
  - **SQIP A (blurred):**
    - `sqip-default` = primitive 8 + blur + svgo, the sqip default chain;
    - `sqip-default-q16` adds `colorLevels: 16`; combined with the `group-previews` embedding, this is the optimised case of the multi-preview benchmark;
    - detail sweep: `primitive{3,4,6}-blur` (also `-q16`) and `pixels{3,4,5}-blur`.
  - **SQIP B (unblurred style):**
    - `primitive-noblur` (8) and `primitive{3,4,6}`: the same primitive runs without blur;
    - `triangle`;
    - `shapes` (sqip-plugin-shapes, 8 combo shapes) and `shapes{2,3,4,6}`;
    - `pixels` (v2, 8 pixels, merged cells) and `pixels{3,4,5}`;
    - `pixels-palette`, `pixels5-palette`: pixels 8 or 5 recoloured by sqip-plugin-palette to four neutral greys;
    - `logo-grid`: pixels 8 + shape-transform with `demo-app/shapes/osi-solid.svg`, a grid of one repeated logo;
    - `logo-shapes`: sqip-plugin-shapes fitted with the same logo shape.
    - Most also with `colorLevels: 16` (`*-q16`).
  - Blurred and unblurred variants of one detail level come from the same sqip run per photo (the blur is the last step), and all previews are pinned in `corpus/` (same snapshot format as multi-preview).
- **Embeddings:** the multi-preview strategies.
  - SVG: `mini-uri-img`, `inline-svg`, `group-previews` (the shipped helper, one `<style>`) and `hoisted`. `hoisted` puts shared defs once per page, so the logo `<symbol>` is sent once for all 25 images.
  - LQIP: `native-img` (an `<img>` data URI) and `group-previews`.
  - Every table quotes the smallest embedding per method.
- **Pages:** multi-preview's `page.ts` article grid. `adjacent` puts cards back to back; `spread` adds 3.6–4.4 KB of prose after each card.
- **Cost:** Δ = page with N placeholders minus the same page without them, divided by N (bytes per image). "+1 image" = (Δ25 − Δ10) / 15.
- **Orders:** 6 seeded orders of the 25 photos; a page with N images takes the first N of an order. Tables give the median and the (min–max) across orders.
- **Similarity:** each placeholder scaled to the displayed width (400 CSS px) and compared with the photo at the same size. SSIM is computed on 8×8 luma windows (`scripts/benchmark/metrics.ts`), next to the mean absolute RGB difference.
  - Two renderers: sharp/librsvg (in `results.json`, deterministic, checked by `--check`) and Chromium screenshots (`browser.ts`, optional).
  - They agree within 0.011 SSIM for every method without blur.
  - For the 11 blurred SQIP methods librsvg scores 0.029–0.037 lower: it fades the blur filter to transparent at the edges, where Chromium keeps the oversized background rect opaque. The curve and the tables below use the Chromium values.

## 2. Size against similarity at N = 25

Brotli 11, spread, best embedding, median over 6 orders; SSIM in Chromium. Front = no cheaper method of the same family is as similar.

| LQIP front | B/image | SSIM | | SQIP front | B/image | SSIM |
|---|---:|---:|---|---|---:|---:|
| lqip-8-webp | 57.3 | 0.575 | | shapes2-q16 | 55.7 | 0.566 |
| lqip-8-avif | 65.4 | 0.576 | | shapes3-q16 | 70.3 | 0.570 |
| lqip-12-webp | 74.2 | 0.585 | | shapes4-q16 | 84.1 | 0.574 |
| lqip-16-webp | 90.6 | 0.596 | | shapes6-q16 | 112.4 | 0.580 |
| lqip-16-avif | 110.5 | 0.597 | | shapes-q16 (8) | 140.3 | 0.586 |
| lqip-32-avif | 208.9 | 0.639 | | | | |

- The SQIP front consists only of sqip-plugin-shapes. The table lists its `colorLevels: 16` points; `shapes4` and `shapes6` without it tie in SSIM at higher bytes.
- Fewer primitives or pixels land below that front: `pixels3-q16` 55.9 B / 0.542, `primitive3-q16` 78.7 / 0.561, `primitive3-blur-q16` 83.1 / 0.564, `pixels3-blur` 74.2 / 0.554.
- blurhash (70.2 B, 0.544) is below both fronts.

Default detail, for comparison (same columns as the full table in `results/results.md`):

| group | method | br11 adjacent | br11 spread | gzip9 spread | +1 image (br11, spread) | raw (spread) | SSIM |
|---|---|---:|---:|---:|---:|---:|---:|
| LQIP | lqip-8-webp | 54.5 (54.2–54.8) | 57.3 (57.1–57.8) | 77.2 | 49.3 | 194 | 0.575 |
| LQIP | lqip-16-webp | 89.4 (88.8–89.9) | 90.6 (89.6–92.3) | 122.5 | 83.1 | 239 | 0.596 |
| blurhash | blurhash + decoder script | 67.5 | 70.2 (69.1–71.7) | 90.7 | **29.4** | 159 | 0.544 |
| B | shapes-q16 | 129.4 | 140.3 (139.2–142.6) | 186.3 | 123.8 | 986 | 0.586 |
| A | sqip-default-q16 + group-previews | 156.6¹ | 167.7 (167.2–169.8) | 219.8 | 146.8 | 1146 | 0.578 |
| B | logo-shapes-q16, shared symbol | 162.1 | 180.7 (179.0–182.3) | 247.3 | 140.6 | 1021 | 0.571 |
| A | sqip-default | 173.7 | 182.8 (182.3–184.8) | 238.7 | 161.5 | 1177 | 0.578 |
| B | logo-grid-q16, shared symbol | 186.8 | 207.0 (203.5–209.0) | 403.0 | 150.8 | 3550 | 0.306 |
| LQIP | lqip-32-avif | 211.1 | 208.9 | 260.8 | 190.3 | 690 | 0.639 |

¹ adjacent: `inline-svg` is smallest (156.6); `group-previews` is 165.2.

## 3. By N: the reduced variants against LQIP

Bytes per image, median (min–max) over orders, best embedding. All compressors and layouts for all methods: `results/results.md`.

| method | SSIM | N=1 | N=5 | N=10 | N=25 |
|---|---:|---:|---:|---:|---:|
| **Brotli 11, spread** | | | | | |
| lqip-8-webp | 0.575 | 98 (88–140) | 77 | 68 | 57 |
| lqip-12-webp | 0.585 | 126 (107–193) | 98 | 85 | 74 |
| lqip-16-webp | 0.596 | 147 (132–247) | 116 | 102 | 91 |
| shapes2-q16 | 0.566 | 155 (143–163) | 81 | 69 | 56 |
| shapes3-q16 | 0.570 | 177 (143–179) | 100 | 84 | 70 |
| shapes4-q16 | 0.574 | 194 (188–197) | 114 | 100 | 84 |
| pixels3-q16 | 0.542 | 138 (120–174) | 80 | 74 | 56 |
| primitive3-blur-q16 | 0.564 | 184 (174–209) | 113 | 97 | 83 |
| sqip-default | 0.578 | 335 (314–357) | 235 | 209 | 183 |
| **Brotli 11, adjacent** | | | | | |
| lqip-8-webp | | 120 (93–141) | 72 | 62 | 55 |
| shapes2-q16 | | 152 (135–163) | 72 | 58 | 49 |
| pixels3-q16 | | 133 (116–159) | 70 | 61 | 47 |
| **gzip 9, spread** | | | | | |
| lqip-8-webp | | 114 (105–164) | 84 | 80 | 77 |
| shapes2-q16 | | 169 (156–183) | 101 | 88 | 79 |
| pixels3-q16 | | 142 (126–183) | 97 | 91 | 79 |

- **Repetition is what lets SQIP win at all.**
  - Per image, `shapes2-q16` drops from 155 to 56 B (−64 %) between N=1 and N=25, against 98 → 57 B (−42 %) for the 8 px WebP. Under Brotli 11 the cross-over is between N=10 and N=25 when cards are spread out, and by N=10 when they are adjacent.
  - At the default detail the drop is 335 → 183 B: a large relative gain, but from much higher.
- **Why:**
  - Each SQIP preview still carries unique numbers (coordinates, colours) that do not repeat across images, so the bytes scale with the number of shapes; the tags and attributes around them compress away.
  - A WebP data URI is about 170–240 B raw. Brotli removes most of the base64 expansion and part of the shared RIFF/VP8 header (8 px: 168 → 55 B adjacent).
  - AVIF shows the header effect most clearly: 478 B raw per 8 px image, but 64 B after Brotli, because its container header repeats across the 25 images.
- **gzip vs Brotli:**
  - Under gzip 9 spread the reduced SQIP does not win (79 vs 77 B), because gzip's 32 KiB window loses the shared context when cards are spread out.
  - `group-previews` recovers some of it at default detail (238.7 vs 258.2 inline), as multi-preview found.
- **Order:** at N=25, no order moves a method's cost more than 6.5 % from its median, for any embedding or compressor.
  - 2021 of 2130 combinations stay within 2 %.
  - The largest deviation is shapes2-q16, mini-uri-img, spread, br11: 1491–1624 B for all 25 images, median 1524.5 B.
  - At N=1 the spread is large (one photo decides), e.g. lqip-16-webp 132–247 B.

## 4. Variant B: a deliberate style

- **One shared shape.** `logo-grid` and `logo-shapes` send the logo `<symbol>` once per page with `hoisted`.
  - `logo-grid` uses 40–64 `<use>` of one symbol per image, mostly 48; `logo-shapes` uses 8 shapes in the logo form.
  - Sending the symbol once cuts their cost by 15–16 % (grid) and 7 % (shapes) against inline, but they still cost 181–207 B per image at N=25, 2–3.6× a 16 px WebP.
  - The grid's cost is the per-cell `<use>` attributes (position and fill per cell), not the shape. The grid shows no background between the logos (pixels without a background rect), which is part of why its similarity is low.
- **Similarity undervalues a style.** A logo grid, flat shapes or a grey pixel grid are meant to look like a pattern, not like the photo. SSIM 0.31 for `logo-grid` or 0.54 for `pixels5-palette` measures the design choice, not a defect.
  - For variant B, compare bytes against "what else gives a branded look". A shared CSS background or one tiny image would cost almost nothing per extra image, since nothing is per-image.
  - Per image, the cheapest styles here are `shapes2-q16` (56 B) and `pixels3-q16` (56 B).
- **pixels v2 and palette (beta.5).**
  - Merged cells alone do not make 8-pixel grids cheap: `pixels` costs 281 B and `pixels-q16` 205 B per image (br11 spread), because a photo has few equal neighbours.
  - Fewer pixels do: `pixels3-q16` costs 56 B.
  - Recolouring to four greys creates equal neighbours, and merging then collapses the grid: 122 B at 8 pixels, 72 B at 5 pixels.

## 5. Decode, render and JavaScript

| method | JavaScript | decode / render |
|---|---|---|
| LQIP data URI (`<img>` or CSS background) | none | the browser decodes a tiny raster and scales it; AVIF needs a browser with AVIF support (all current engines) |
| blurhash | required: 1 inline script (1982 B raw, ~1 KB br) | main-thread decode: 25 hashes at 32 px took 5.0 ms (median of 20; min 4.9, max 16.2) in Node on this Mac; nothing shows before the script runs, and nothing without JS |
| SQIP A (blur) | none | the browser rasterises the SVG with a blur filter; the blur is the most expensive paint here, but render time is below the noise |
| SQIP B (shapes, pixels, logo) | none | plain SVG fills; the logo grid paints 40–64 `<use>` per image |

Rendering all 25 placeholders of a method in Chromium took 33–145 ms (set content until two frames are painted; median of 3 per method; single runs 20–212 ms). The spread between reruns of the same method was as large as the spread between methods, so this machine (in daily use, load average up to 45 during these runs) cannot rank them by render time. Sizes are the reliable result.

## 6. Recommendation (ranked)

1. **Default for photo grids: LQIP WebP data URI, 16 px.** It costs 91 B per image at N=25 under br11 (SSIM 0.596).
   - Use **12 px** (74 B, 0.585) or **8 px** (57 B, 0.575) when bytes matter more than likeness, and **32 px AVIF** (209 B, 0.639) when likeness matters.
   - WebP beats JPEG and PNG at every size; AVIF only pays at 32 px.
2. **SQIP when its look is wanted:** `shapes` with `colorLevels: 16` and few shapes (2–4: 56–84 B), the cheapest SQIP at every similarity level measured. On pages with 10 or more images under Brotli it costs about as much as an 8–16 px LQIP, while looking like flat shapes instead of a blur.
   - For blurred SQIP, use fewer primitives (`primitive3-blur-q16`: 83 B, 0.564 vs the default's 183 B, 0.578), and keep `groupPreviews` under gzip or spread layouts.
   - A brand style is cheapest as page-level CSS rather than per image.
3. **blurhash** only where JavaScript is already present and many images share one page. It has the lowest cost per extra image (29 B), but it needs the script, shows nothing before the script runs, and it is less similar than LQIP or SQIP at the same bytes.
4. **Do not pick SQIP to save bytes at equal likeness.** At every byte budget LQIP is closer to the photo. SQIP undercuts the smallest LQIP by at most 7.4 B per image (`pixels3-q16`, adjacent, N=25, Brotli 11: 47.1 vs 54.5 B), only on pages with 5 or more images, and mostly under Brotli (gzip only adjacent at N=25).

The demo app has one page per curated method (`/placeholders/`), including the reduced SQIP variants, so these results can be checked with PageSpeed Insights once the site is deployed.

## 7. Limitations

- One corpus of 25 photos, one display width (400 px), one card layout. Pages with very different markup (or a different compressor setup on the server) shift the numbers. The default-detail gaps (1.5–3×) are robust; the reduced-detail cross-overs are within a few bytes and can flip.
- Similarity is SSIM on luma plus the mean RGB difference. It does not model perceived quality and undervalues deliberate styles (section 4). LQIP is scaled by the browser's default filter, without the CSS `filter: blur()` many LQIP setups add, which would make it look smoother at no byte cost.
- Detail levels stop at 2 shapes, 3 primitives and 3 pixels, and LQIP at 8 px. Smaller settings were not measured.
- primitive and triangle output is not deterministic; the numbers are pinned to the checked-in `corpus/`. `--regenerate` rebuilds it, after which the numbers move slightly.
- `inline-svg` and `hoisted` are measured as multi-preview renders them.
  - Primitive, pixels and logo-grid output has no root `viewBox`, so inline it does not scale to a larger card. A `viewBox` adds about 20 B raw per image (not measured; the demo pages add one).
  - shapes output has a `viewBox`, so the SQIP front is not affected.
  - The `<img>` and `group-previews` embeddings scale without it.
- Timings are from a busy laptop and only indicate order of magnitude.
- The Unsplash downloads are resized by Unsplash's image service. If it changes its encoder, the checksums in `photos.json` stop matching. The committed WebP copies remain the pinned input.
