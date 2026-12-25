# SQIP vs LQIP on a page with 25 different photos

**Question:** many different images on one page, each with an inline placeholder. SQIP previews are SVG markup that repeats (the same tags, attributes and, for variant B, the same shape), so compression can reuse it across images. LQIP previews are tiny raster files in base64, whose pixel data neither compresses nor repeats. Does SQIP come out smaller in transferred bytes?

**Answer: not at equal similarity, and not against the smallest LQIP.** At the detail levels measured here, the 8 px WebP LQIP is smaller than every SQIP variant at every N (1, 5, 10, 25), under raw, gzip 6/9 and Brotli 5/11, adjacent and spread, and LQIP is at least as close to the photo at every byte budget. **Reduced-detail SQIP can undercut the common 16 px LQIP in bytes, though:** pixels 5 + a 4-grey palette costs 72 B per image at N=25 (Brotli 11, spread) against 91 B, and is smaller from N=5 on under every compressor and layout, but at clearly lower similarity (SSIM 0.541 vs 0.596) and as a grey style rather than a likeness. Detail levels were not swept (only 5 and 8 pixels, 8 shapes, 8 primitives), so smaller SQIP settings may undercut more LQIP sizes; see section 7. SQIP markup does compress much better than LQIP base64 (Brotli 11 keeps 22 % of the raw SQIP default bytes but 42 % of the raw LQIP 16 px WebP bytes). At the default detail (8 primitives) it starts about 4× larger, though, and still ends about 2× larger. The shared-shape case (variant B with one inline `<symbol>`) is the best case for reuse, and it does not close the gap either.

Run: `node benchmark/sqip-vs-lqip/run.ts`, 2026-12-25, on beta.5 (origin/master fe8f5c3 merged in; the four pixels/palette generators were generated on it, the other 25 are unchanged from the first run and their rows are identical), Node v24.18.0, sharp 0.35.6 (libvips 8.18.8, librsvg 2.63.4), Chromium 154 for the browser cross-check. Tables: `results/results.md`, raw data: `results/results.json`, browser data: `results/browser.json`, side-by-side sheet: `results/contact-sheet.webp`.

## 1. Method

- **Photos (25):** the 11 photos in `demo/public/original` and 14 Unsplash photos picked to vary the subject (face, landscape, food, product, dark night city, bright beach, busy crowd, plain wall, forest, flower close-up, cat, architecture, desert, coffee). Credits, licence and checksums: `CREDITS.md`, `photos.json`. All methods start from the same committed ~1200 px WebP copies (`demo-app/public/compare-photos`). `download.ts` rebuilds them from the pinned Unsplash URLs and checks the sha256 of each download.
- **Methods (29):**
  - **LQIP:** 8, 16 and 32 px wide, in WebP (q50), JPEG (mozjpeg q50), AVIF (q50) and PNG, made with sharp and embedded as `data:` URIs. The base64 overhead is included.
  - **blurhash:** 4×3 components. Decoding needs JavaScript: one inline script (the package's `decode` bundled with esbuild, 1982 B raw) fills a 32 px `<canvas>` per image. The script is counted once per page.
  - **SQIP A (blurred):** `sqip-default` = primitive 8 + blur + svgo (the sqip default chain). `sqip-default-q16` adds `colorLevels: 16`. Combined with the `group-previews` embedding, this is the optimised case of the multi-preview benchmark.
  - **SQIP B (unblurred style):**
    - `primitive-noblur`: the same primitive shapes without blur;
    - `triangle`;
    - `shapes` (sqip-plugin-shapes, 8 combo shapes);
    - `logo-grid`: pixels 8 + shape-transform with `demo-app/shapes/osi-solid.svg`, a grid of one repeated logo;
    - `logo-shapes`: sqip-plugin-shapes fitted with the same logo shape;
    - `pixels`: sqip-plugin-pixels v2 (8 pixels, merged cells, beta.5);
    - `pixels-palette`, `pixels5-palette`: pixels 8 or 5 recoloured by sqip-plugin-palette to four neutral greys (`#2e2e2e #6e6e6e #a9a9a9 #e3e3e3`), a deliberate style.
    - Each of the first five and `pixels` also with `colorLevels: 16` (`*-q16`).
  - All previews come from one sqip run per photo (primitive and its no-blur stage share the same shapes) and are pinned in `corpus/` (same snapshot format as multi-preview).
- **Embeddings:** the multi-preview strategies.
  - SVG: `mini-uri-img`, `inline-svg`, `group-previews` (the shipped helper, one `<style>`) and `hoisted`. `hoisted` puts shared defs once per page, so the logo `<symbol>` is sent once for all 25 images.
  - LQIP: `native-img` (an `<img>` data URI) and `group-previews`.
  - Every table quotes the smallest embedding per method.
- **Pages:** multi-preview's `page.ts` article grid. `adjacent` puts cards back to back; `spread` adds 3.6–4.4 KB of prose after each card. The zero-preview page is 2.6 KB (adjacent) / 28.8 KB (spread) in Brotli 11 at N=25.
- **Cost:** Δ = page with N placeholders minus the same page without them, divided by N (bytes per image). "+1 image" = (Δ25 − Δ10) / 15, the cost of one more image on a page that already has ten.
- **Orders:** 6 seeded orders of the 25 photos; a page with N images takes the first N of an order. Tables give the median and the (min–max) across orders.
- **Similarity:** each placeholder scaled to the displayed width (400 CSS px) and compared with the photo at the same size. SSIM is computed on 8×8 luma windows (`scripts/benchmark/metrics.ts`), next to the mean absolute RGB difference.
  - Two renderers: sharp/librsvg (in `results.json`, deterministic, checked by `--check`) and Chromium screenshots (`browser.ts`, optional).
  - They agree within 0.011 SSIM for every method except the two blurred ones (`sqip-default`, `sqip-default-q16`). librsvg fades the blur filter to transparent at the edges, where Chromium keeps the oversized background rect opaque (0.542 vs 0.578). The table below uses the Chromium value.

## 2. Results at N = 25

Bytes per image, best embedding, median over 6 orders (min–max). SSIM is the Chromium value; higher is closer to the photo.

| group | method | br11 adjacent | br11 spread | gzip9 spread | +1 image (br11, spread) | raw (spread) | SSIM |
|---|---|---:|---:|---:|---:|---:|---:|
| LQIP | lqip-8-webp | **54.5** (54.2–54.8) | **57.3** (57.1–57.8) | **77.2** | 49.3 | 194 | 0.575 |
| LQIP | lqip-8-avif | 63.7 | 65.4 | 87.7 | 50.0 | 504 | 0.576 |
| blurhash | blurhash + decoder script | 67.5 | 70.2 (69.1–71.7) | 90.7 | **29.4** | 159 | 0.544 |
| B | pixels5-palette (4 greys) | 61.1 | 72.1 (71.0–74.1) | 91.7 | 56.1 | 713 | 0.541 |
| LQIP | lqip-16-webp | 89.4 (88.8–89.9) | 90.6 (89.6–92.3) | 122.5 | 83.1 | 239 | 0.596 |
| LQIP | lqip-16-avif | 109.5 | 110.5 | 146.1 | 93.9 | 559 | 0.597 |
| B | pixels-palette (4 greys) | 114.4 | 122.2 (121.6–124.5) | 158.4 | 95.6 | 1150 | 0.537 |
| B | shapes-q16 | 129.4 | 140.3 (139.2–142.6) | 186.3 | 123.8 | 986 | 0.586 |
| B | primitive-noblur-q16 | 152.2 | 163.3 | 212.9 | 144.5 | 1009 | 0.575 |
| A | sqip-default-q16 + group-previews | 156.6¹ | 167.7 (167.2–169.8) | 219.8 | 146.8 | 1146 | 0.578 |
| B | logo-shapes-q16, shared symbol | 162.1 | 180.7 (179.0–182.3) | 247.3 | 140.6 | 1021 | 0.571 |
| A | sqip-default | 173.7 | 182.8 (182.3–184.8) | 238.7 | 161.5 | 1177 | 0.578 |
| B | pixels-q16 | 202.0 | 205.0 (203.3–206.2) | 319.5 | 170.0 | 2698 | 0.546 |
| B | logo-grid-q16, shared symbol | 186.8 | 207.0 (203.5–209.0) | 403.0 | 150.8 | 3550 | 0.306 |
| LQIP | lqip-32-avif | 211.1 | 208.9 | 260.8 | 190.3 | 690 | 0.639 |
| LQIP | lqip-32-webp | 213.8 | 211.8 | 262.8 | 200.2 | 400 | 0.636 |
| B | triangle-q16 | 199.8 | 211.9 | 283.5 | 192.1 | 1370 | 0.517 |

¹ adjacent: `inline-svg` is smallest (156.6); `group-previews` is 165.2. Inline primitive output has no `viewBox`, so it does not scale to the card without one. The complete table, with all 29 methods and embeddings, is in `results/results.md`.

**At equal visual quality.** No SQIP variant is on the size/similarity Pareto front.

| SSIM band | smallest LQIP | smallest SQIP | SQIP / LQIP (br11 spread) |
|---|---|---|---:|
| ≈ 0.57–0.58 | lqip-8-webp 57 B (0.575) | logo-shapes-q16 181 B (0.571), sqip-default-q16 168 B (0.578) | 2.9–3.2× |
| ≈ 0.59–0.60 | lqip-16-webp 91 B (0.596) | shapes-q16 140 B (0.586, still lower) | ≥ 1.5× |
| ≥ 0.63 | lqip-32-avif 209 B (0.639) | none reaches it | – |

blurhash (70 B, 0.544) is cheaper per extra image than anything else (29 B once the 1 KB script is paid). It loses to `lqip-8-webp` on total bytes up to N=25 and is less similar, and it needs JavaScript.

## 3. Does repetition help? By N

br11 bytes per image, spread, best embedding (all compressors, adjacent and spread, by N: `results/results.md`):

| method | N=1 | N=5 | N=10 | N=25 |
|---|---:|---:|---:|---:|
| lqip-8-webp | 98 (88–140) | 77 | 68 | 57 |
| lqip-16-webp | 147 (132–247) | 116 | 102 | 91 |
| blurhash | 1000 | 229 | 131 | 70 |
| sqip-default | 335 (314–357) | 235 | 209 | 183 |
| sqip-default-q16 | 319 | 217 | 190 | 168 |
| shapes-q16 | 260 | 173 | 158 | 140 |
| logo-shapes-q16 | 1012 | 336 | 242 | 181 |
| logo-grid-q16 | 1085 | 387 | 290 | 207 |

- **Repetition helps SQIP more than LQIP:**
  - SQIP default per image: 335 → 183 B (−45 %) from N=1 to N=25;
  - LQIP 16 px WebP: 147 → 91 B (−38 %);
  - the shared-symbol logo variants: −80 %, because the symbol is sent once.
- **It does not change the order.** At N=25 one more SQIP default image still costs 162 B and one more 16 px WebP 83 B. Extrapolating the "+1 image" costs, there is no break-even inside a realistic page.
- **Why:**
  - Each SQIP preview carries unique numbers (coordinates, colours) that do not repeat across images, so its raw size, about 800 B, compresses to about 175 B.
  - A WebP data URI is about 212 B raw, roughly 110 B of pixel data plus header, base64 encoded. Brotli removes most of the base64 expansion and part of the shared RIFF/VP8 header (8 px: 168 → 55 B).
  - AVIF shows the header effect most clearly: 478 B raw per 8 px image, but 64 B after Brotli, because its large container header repeats across the 25 images.
- **gzip vs Brotli:** under gzip 9 the gap widens (spread: 122 vs 239 B for 16 px WebP vs SQIP default), because gzip's 32 KiB window loses the shared context when cards are spread out. `group-previews` recovers some of it for SQIP (238.7 vs 258.2 inline), as multi-preview found.
- **Order:** at N=25, no order moves a method's cost more than 4.2 % from its median, for any embedding or compressor (867 of 890 combinations stay within 2 %; the largest is pixels5-palette, inline-svg, spread, br11: 1757–1905 B for all 25 images, median 1834 B). At N=1 the spread is large (one photo decides), e.g. lqip-16-webp 132–247 B.

## 4. Variant B: a deliberate style

- **One shared shape.** `logo-grid` (40–64 `<use>` of one symbol per image, mostly 48) and `logo-shapes` (8 shapes in the logo form) send the logo `<symbol>` once per page with `hoisted`. That cuts their cost by 15–16 % (grid) and 7 % (shapes) against inline. They still cost 181–207 B per image at N=25, 2–3.6× a 16 px WebP.
  - The grid's cost is the per-cell `<use>` attributes (position and fill per cell), not the shape.
  - The grid shows no background between the logos (pixels without a background rect), which is part of why its similarity is low.
- **Similarity undervalues a style.** A logo grid or flat shapes are meant to look like a brand pattern, not like the photo: SSIM 0.31 for `logo-grid` measures the design choice, not a defect. For variant B, compare bytes against "what else gives a branded look". A shared CSS background or one tiny image would cost almost nothing per extra image, since nothing is per-image. Per image, the cheapest variant B here is `shapes-q16` (140 B, SSIM 0.586).
- **pixels v2 and palette (beta.5).** Merged cells alone do not make pixels cheap: `pixels` costs 281 B and `pixels-q16` 205 B per image (br11 spread), because a photo has few equal neighbours. Recolouring to four greys creates them, and merging then collapses the grid: 122 B at 8 pixels and 72 B at 5 pixels, the smallest SQIP here and below the 16 px WebP LQIP (91 B). Their SSIM (0.54) measures a grey style, not a defect; against the 8 px WebP LQIP (57 B, 0.575) they lose on both axes.

## 5. Decode, render and JavaScript

| method | JavaScript | decode / render |
|---|---|---|
| LQIP data URI (`<img>` or CSS background) | none | the browser decodes a tiny raster and scales it; AVIF needs a browser with AVIF support (all current engines) |
| blurhash | required: 1 inline script (1982 B raw, ~1 KB br) | main-thread decode: 25 hashes at 32 px took 5.0 ms (median of 20; min 4.7, max 9.4) in Node on this Mac; nothing shows before the script runs, and nothing without JS |
| SQIP A (blur) | none | the browser rasterises the SVG with a blur filter; the blur is the most expensive paint here, but render time is below the noise |
| SQIP B (shapes, logo) | none | plain SVG fills; the logo grid paints 40–64 `<use>` per image |

Rendering all 25 placeholders of a method in Chromium (set content until two frames are painted, median of 3) took 83–266 ms (median per method; single runs 18–297 ms). The spread between reruns of the same method was as large as the spread between methods, so this machine (in daily use) cannot rank them by render time. Sizes are the reliable result.

## 6. Recommendation (ranked)

1. **Default for photo grids: LQIP WebP data URI, 16 px** (91 B per image at N=25 under br11, SSIM 0.596). Use **8 px** when bytes matter more than likeness (57 B, 0.575), and **32 px AVIF/WebP** when likeness matters (209 B, 0.64). WebP beats JPEG and PNG at every size. AVIF only pays at 32 px.
2. **SQIP, when it is used, for its look, not for bytes:** the abstract shape style (`shapes`, `colorLevels: 16`, 140 B) or a brand style. A brand style is cheapest as page-level CSS rather than per image. For blurred SQIP, keep `colorLevels: 16` and `groupPreviews` under gzip or spread layouts (multi-preview's finding holds: −8 % to −15 % here).
3. **blurhash** only where JavaScript is already present and many images share one page: it has the lowest cost per extra image (29 B) but needs the script, shows nothing before it runs and is the least similar of the cheap options.
4. **Do not pick SQIP to save transfer at equal likeness.** Repetition across 25 images narrows the gap but does not close it. A reduced, recoloured SQIP (pixels 5 + 4-grey palette, 72 B) is cheaper than a 16 px LQIP (91 B), but only as a style, and an 8 px LQIP (57 B) is cheaper still and closer to the photo.

The demo app has one page per curated method (`/placeholders/`), so these results can be checked with PageSpeed Insights once the site is deployed.

## 7. Limitations

- One corpus of 25 photos, one display width (400 px), one card layout. Pages with very different markup (or a different compressor setup on the server) shift the numbers but not the ranking: the gaps are 1.5–3× at default detail, the order spread at most 4.2 %.
- Similarity is SSIM on luma plus the mean RGB difference. It does not model perceived quality and undervalues deliberate styles (section 4). LQIP is scaled by the browser's default filter, without the CSS `filter: blur()` many LQIP setups add, which would make it look smoother at no byte cost.
- primitive and triangle output is not deterministic; the numbers are pinned to the checked-in `corpus/`. `--regenerate` rebuilds it, after which the numbers move slightly.
- `inline-svg` and `hoisted` are measured as multi-preview renders them. Primitive and logo-grid output has no root `viewBox`, so inline it does not scale to a larger card. A `viewBox` adds about 20 B raw per image (not measured; the demo's logo-grid page adds one). The `<img>` and `group-previews` embeddings scale without it.
- Detail levels are not swept: SQIP is measured at its defaults (8 primitives, 8 shapes, 8 pixels) plus pixels 5 with a palette, LQIP at 8/16/32 px. Fewer shapes or primitives would lower SQIP bytes and similarity; whether a reduced SQIP beats LQIP at equal similarity is not measured here (no LQIP below 8 px or at 12 px either). Statements about "every SQIP variant" mean the variants in this table.
- Timings are from a busy laptop and only indicate order of magnitude.
- The Unsplash downloads are resized by Unsplash's image service. If it changes its encoder, the checksums in `photos.json` stop matching. The committed WebP copies remain the pinned input.
