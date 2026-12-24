# Multi-preview transfer size: report

> Measured before `1.0.0-beta.3`, which gives each SVG its own id prefix in sqip-plugin-svgo. Chains whose output contains ids (for example blur) have not been re-measured since.

How to shrink the gzip/brotli size of an HTML page that embeds many SQIP previews.

- **Run:** `npm run bench:multi-preview` (= `node benchmark/multi-preview/run.ts`), full mode, 2026-12-23, Node v24.18.0, 1677 s. Raw data: `results/results.json`, tables: `results/results.md`.
- **Pinned corpus:** every number is measured from the checked-in preview snapshot `corpus/<generator>.json.br` (brotli-compressed JSON). The page sizes are deterministic for this snapshot: `__tests__/snapshot.test.ts` recomputes key rows of `results.json` from it, without sqip, a cache or a build. **Generating** previews is not deterministic: primitive and triangle give different SVGs for the same input on every run. `--regenerate` rebuilds the snapshot, and the numbers then change slightly; the earlier report, measured on a different generation, had e.g. 15784 instead of 15727 bytes for primitive/inline-svg/N=100.
- **Sources:** the 11 images in `demo/public/original` plus deterministic 60 % crops, 100 sources. Two generators use checked-in shape fixtures instead of sqip (see Limitations).
- **Generators:** each sqip chain runs once per source. Previews are taken at three points of that same run:
  - **raw:** the shape plugin alone (`primitive-raw`, `triangle-raw`, `pixels-raw`, `potrace-raw`).
  - **chain:** the whole named chain:
    - `primitive` = primitive + blur + svgo, the sqip default;
    - `triangle` = triangle + svgo;
    - `pixels` = pixels + svgo;
    - `potrace` = potrace + svgo;
    - `blurhash` = blurhash, a JPEG.
  - **q16:** the same chain with sqip-plugin-svgo `colorLevels: 16` at its svgo step (`primitive-q16`, `triangle-q16`, `pixels-q16`). Same input, svgo run once.
  - Fixture generators: `shape` (osi-5, 20 uses of one solid sample shape) and `shape-swap` (osi-2, the same shape on a pixel grid), plus `shape-svgo`, `shape-svgo-q16` and `shape-swap-svgo-q16` (the fixtures run through sqip-plugin-svgo).
- **Pages:** N ∈ {1, 10, 50, 100} cards. Three layouts:
  - `adjacent`: cards back to back.
  - `spread`: 3.6–4.4 KB of text after each card. Neighbouring previews are still inside gzip's 32 KiB window; only previews about 8 cards apart are not.
  - `far`: 33.5–35 KB after each card, so no preview is within the window of the previous one. N ∈ {1, 10, 50} and a subset of strategies.
- **Compression:** gzip level 6 and 9, brotli quality 5 and 11 (text mode, size hint, Node zlib). This report quotes **gzip 9 (gz9)** and **brotli 11 (br11)**.
- **Δ** = page bytes minus the same page with zero previews: the isolated cost of the previews, including shared CSS, defs and scripts a strategy needs.
- **Visual diff:** the reference preview and what the page actually delivers, both rasterised with sharp at preview size. Data-URI strategies are decoded from the payload in the page, not taken from the source. The reference is the same generator; for `*-q16` and `shape-svgo*` it is the chain without the option. Mean absolute RGB difference (0–255) / % of pixels off by more than 16, over the first 20 previews.
- **Break-even:** an *estimate* of the smallest N at which a candidate is strictly smaller than the best baseline, interpolated between the measured N (not a bound). The first measured N with a win is given in brackets.
- **Preview overhead vs whole page:** percentages are about the preview overhead Δ unless they say "whole page". The whole-page change (the HTML transfer including the text and markup around the previews) is much smaller and is given next to the key figures.

Numbers below are for **primitive** (the sqip default chain) unless a generator is named. "Best baseline" is the smallest of the baselines for that cell.

## 1. Summary

All percentages are the change of the **preview overhead Δ** against the best baseline; the change of the **whole page** transfer (HTML including the text around the previews) is given next to it.

- **`colorLevels: 16` in sqip-plugin-svgo (built) is the only per-image change that pays everywhere.** Measured at its real chain position, against the same chain without it:
  - primitive Δbr11 −9 % (N=10) and −10 % (N=100) adjacent, −8 % / −10 % spread; Δgz9 −7 % / −10 % adjacent, −7 % / −8 % spread;
  - whole page: −5.2 % / −3.7 % (adjacent N=10), −7.3 % / −6.9 % (adjacent N=100), −1.4 % / −1.3 % (spread N=100), −0.2 % (far N=50);
  - triangle −19 % to −26 %, pixels −22 % to −33 % (whole page up to −20 % and −26 % adjacent N=100);
  - visual diff 2.4 (primitive), 3.9 (triangle), 4.2 (pixels) / at most 0.04 % pixels off;
  - smaller at every measured N.
- **Grouping all previews in one `<style>` pays under gzip once previews are spread or far apart; under brotli 11 it is close to neutral.** Shipped as `groupPreviews` (built, byte-preserving, short index class names by default); the measured prototype `css-class-mini` is smaller in many settings (see below). Shipped `groupPreviews`, primitive, Δbr11 / Δgz9:
  - spread N=100: 17125 / 25482 → 16336 / 19240 (−5 % / −24 %; whole page −0.7 % / −4.1 %);
  - far N=50: 9403 / 24307 → 8717 / 11135 (−7 % / −54 %; whole page 383 459 → 382 773 / 513 581 → 500 409, −0.2 % / −2.6 %).
  - Adjacent it costs +8 % / +10 % at N=10 and +1 % / +3 % at N=100.
  - Break-even estimate, spread: N=20 br11 / 11 gz9 (first measured win at 50 / 50). Far: N=16 / 2 (first win 50 / 10).
  - The default class names are `<prefix>-<index of the distinct preview>` (`sqip-0`, `sqip-1`, …), the shortest form. They restart in every call. For **several calls on one page** (a `<style>` per card, streaming), use a unique `prefix` per call to guarantee separation, or opt in to `hashClassNames: true` (content-hashed `sqip-<8 hex>`) if cross-call collisions are acceptable. Hashed names cost about 12 B raw per distinct preview (two occurrences each, not compressible): +1 % to +6 % of Δ on primitive and up to +8.7 % elsewhere; the per-generator table is in section 3.5. Two different previews share a hashed name only if their hashes share 8 hex digits (odds about n²/2^33 for n distinct previews on a page, e.g. about 1 in 8,600 for 1,000); within one call a hash clash gets a longer name.
  - **Prototype vs shipped encoder, per generator:** see the table in section 3.5. Across the 84 comparisons in that table (seven generators, six layout/N combinations, br11 and gz9), the `css-class-mini` prototype is smaller in 57 and shipped `groupPreviews` in 27. The prototype uses mini-svg-data-uri, rewrites `"` to `'`, and uses sequential class names; the shipped helper preserves markup byte for byte after URL loading. All gains below are for the shipped `groupPreviews`; the prototype is only a measurement.
- **Both together** (the owner-selected combination), against the **original, unquantised** best baseline (`inline-svg` on the primitive chain; `mini-uri-img` at far N=50 br11):
  - primitive spread N=100 −14 % br11 / −30 % gz9 (whole page −2.0 % / −5.1 %);
  - primitive far N=50 −14 % / −58 % (whole page −0.4 % / −2.7 %);
  - pixels spread N=100 −38 % / −55 % (whole page −7.2 % / −16.8 %).
  - Break-even estimate (first measured win), br11 / gz9, **vs the original baselines**: adjacent 9 (10) / 17 (50), spread 5 (10) / 6 (10), far 6 (10) / 2 (10). **Vs the quantised baselines** (`inline-svg` on primitive-q16, i.e. what grouping adds on top of `colorLevels`): adjacent no measured win / no measured win, spread 21 (50) / 12 (50), far 18 (50) / 2 (10). Full table: section 9.
- **A shared shape** (one `<symbol>` per page or per site) helps only the shape generator.
  - Shape adjacent N=10: −20 % / −21 % with a cached external sprite (whole page −14.8 % / −15.4 %), −4 % / −8 % on first visit with one extra request (whole page −3.0 % / −6.0 %).
  - Far N=50, gz9: −48 % (whole page −6.9 %), external sprite and inline sprite alike.
- **Blurhash:** embedding the JPEG as it is (`native-img`) is now the baseline. It is only 1–2 % smaller than the SVG wrapper (whole page 0.4 %). Grouping real raster results: spread N=100 −7 % br11 / −30 % gz9 (whole page −0.8 % / −3.7 %).
- **Do not build:**
  - a JS decoder: +28 % at N=10, about 0 % at N=100;
  - converting all shapes to `<path>`: +57 % on primitive;
  - base64: +36 %.

| primitive: preview overhead Δ br11 / gz9 (whole-page change) | N=10 adjacent | N=100 adjacent | N=10 spread | N=100 spread | N=50 far |
|---|--:|--:|--:|--:|--:|
| best baseline: Δ (whole page bytes) | **1865 / 2186** (page 3248 / 4006) | **15727 / 18655** (page 22682 / 26843) | **2052 / 2631** (page 14472 / 16957) | **17125 / 25482** (page 120003 / 152745) | **9403 / 24307** (page 383459 / 513581) |
| `colorLevels: 16` (primitive-q16, inline) | 1695 / 2036 (page −5.2 % / −3.7 %) | 14081 / 16811 (page −7.3 % / −6.9 %) | 1882 / 2446 (page −1.2 % / −1.1 %) | 15480 / 23432 (page −1.4 % / −1.3 %) | 8445 / 23098 (page −0.2 % / −0.2 %) |
| `groupPreviews` (default index names) | 2019 / 2413 (page +4.7 % / +5.7 %) | 15948 / 19181 (page +1.0 % / +2.0 %) | 2120 / 2679 (page +0.5 % / +0.3 %) | 16336 / 19240 (page −0.7 % / −4.1 %) | 8717 / 11135 (page −0.2 % / −2.6 %) |
| `groupPreviews-hashed` | 2111 / 2477 (page +7.6 % / +7.3 %) | 16571 / 19963 (page +3.7 % / +4.9 %) | 2198 / 2765 (page +1.0 % / +0.8 %) | 17066 / 20256 (page −0.0 % / −3.4 %) | 8942 / 11757 (page −0.1 % / −2.4 %) |
| `groupPreviews` + `colorLevels: 16` | 1848 / 2260 (page −0.5 % / +1.8 %) | 14340 / 17542 (page −6.1 % / −4.1 %) | 1937 / 2502 (page −0.8 % / −0.8 %) | 14778 / 17719 (page −2.0 % / −5.1 %) | 8045 / 10238 (page −0.4 % / −2.7 %) |

## 2. Baselines and generators

Δ at N=100, br11 / gz9 bytes; the best per cell is bold. Mean raw size per preview in brackets (blurhash: JPEG bytes).

| generator (mean raw) | layout | base64-img | mini-uri-img | inline-svg | native-img |
|---|---|--:|--:|--:|--:|
| primitive (839 B) | adjacent | 21321 / 25422 | 16013 / 19312 | **15727** / **18655** | – |
|  | spread | 23568 / 35380 | 17542 / 26534 | **17125** / **25482** | – |
| triangle (1432 B) | adjacent | 35438 / 43961 | 25511 / 32889 | **25159** / **31379** | – |
|  | spread | 39004 / 57299 | 28595 / 42700 | **28005** / **40765** | – |
| pixels (2442 B) | adjacent | 31726 / 64953 | 22139 / 47086 | **21714** / **36830** | – |
|  | spread | 34504 / 77248 | 24407 / 57252 | **23968** / **56014** | – |
| potrace (16890 B) | adjacent | 581730 / 784196 | 492805 / 616900 | **492692** / **614547** | – |
|  | spread | 592484 / 823107 | 505455 / 651572 | **504570** / **648776** | – |
| blurhash (353 B) | adjacent | 14603 / 17065 | 11743 / 13489 | 11557 / 13135 | **11484** / **12958** |
|  | spread | 16030 / 25713 | 12788 / 19542 | 12657 / 18465 | **12463** / **18163** |
| shape (4545 B) | adjacent | 33883 / 67668 | **22756** / **37588** | 25822 / 41003 | – |
|  | spread | 38322 / 94829 | **26336** / 75897 | 28434 / **53925** | – |
| shape-swap (19462 B) | adjacent | 134283 / 341738 | 89988 / 156938 | **85075** / **152147** | – |
|  | spread | 142536 / 374571 | 98207 / 178816 | **92050** / **170954** | – |

- `inline-svg` (svgo, ids prefixed per preview, no `xmlns`) is the best SVG baseline almost everywhere. `mini-uri-img` is within 0–8 %, except pixels gz9 adjacent (+28 %) and shape gz9 spread (+41 %).
- `base64-img` costs +18 % to +58 % br11 and up to +125 % gz9. Never use base64 for SVG previews.
- `native-img` (blurhash JPEG as `<img src="data:image/jpeg;base64,…">`) beats the SVG wrapper by only 0.6–1.6 %.
- Potrace previews are huge (0.8–50 KB): 100 of them cost about 490 KB br11 whatever the encoding.

**Standalone generator vs named chain** (best baseline Δ of the raw stage vs the chain, br11 / gz9; full table in `results.md`):

| raw stage | vs chain | adjacent N=100 | spread N=100 | far N=50 |
|---|---|--:|--:|--:|
| primitive alone | primitive + blur + svgo | +21 % / +21 % | +18 % / +20 % | +13 % / +7 % |
| triangle alone | triangle + svgo | −12 % / −7 % | −10 % / −9 % | −9 % / +12 % |
| pixels alone | pixels + svgo | 0 % / 0 % | 0 % / 0 % | 0 % / 0 % |
| potrace alone | potrace + svgo | +7 % / +6 % | +5 % / +4 % | +1 % / −4 % |

- The blur + svgo steps make primitive previews smaller. For triangle, svgo *increases* the compressed size: the raw output is 1917 B against 1432 B after svgo, but more repetitive, so it compresses better.
- Raw pixels output is 3604 B against 2442 B after svgo, but the best baseline is the same at N ≥ 50 (−4 % / −1 % at N=10). The `inline-svg` baseline runs svgo itself, so raw vs chain differences show mostly in the data-URI baselines; the best-baseline comparison above includes that.

## 3. Candidate families

Percentages are Δ relative to the best baseline of the same generator, layout and N. Full matrix: `results/results.md`.

### 3.1 Canonical form (`canonical-order`, `canonical-inline`, `canonical-uri`)

- **Result:** a fixed attribute order alone (`canonical-order`) is within −1 % to +3 % at N=10, because svgo's `sortAttrs` already does it. The exception is shape at N=100, where `mini-uri-img` is the best baseline and the inline forms sit 9–14 % above it.
- Converting every shape to `<path>` (`canonical-inline`) costs +45 % to +60 % on primitive, because rotated ellipses become longer arc paths. Elsewhere it equals `canonical-order`.
- **Visual diff:** ≤ 0.04 / 0 %.
- **Fit:** per image (svgo options). Not worth building.

### 3.2 Precision and colours (`precision-p0*`, `colors-q16`, `*-q16` generators)

- **Result, precision:** 0-decimal coordinates barely matter for sqip output, which svgo already writes at 1 decimal: primitive −2 % to −3 %, triangle 0 %, pixels 0 % to −2 %. Potrace drops by about 61 %, but with visible damage. Shapes break completely: their path is drawn in 0–1 unit coordinates.
- **Result, colours:** 16 levels per channel (nearest `#rgb`) saves at every N and in every layout:
  - primitive 5–10 %;
  - triangle 19–26 %;
  - pixels 22–33 %;
  - shape-swap 16–39 %.

  The prototype rewrite (`colors-q16`) and the built option at its real chain position (`primitive-q16`, `triangle-q16`, `pixels-q16`) give identical Δ for primitive and triangle in every layout, N and setting. For pixels the raw Δ is identical too, but the compressed Δ differs in 8 of 11 layout/N points per setting (the markup bytes differ in order, not size), by at most 1.8 % (adjacent N=50 br11: 8,151 B prototype vs 8,295 B built; N=100: 14,626 vs 14,516). 8 levels (`q8`) saves more but changes many pixels.
- **Visual diff:**
  - 16 levels: 2.4 / 0 % (primitive), 3.9 / 0 % (triangle), 4.2 / 0.04 % (pixels), 1.9 / 0 % (potrace), 3.0 / 0.01 % (shape), 3.5 / 0 % (shape-swap); worst single preview 5.2 (shape).
  - `precision-p0`: 0.02 / 0 % (primitive), 0 / 0 % (triangle), 0.36 / 0.9 % (pixels), 2.5 / 4.9 % (potrace), 2.8 / 6.2 % (shape-swap), 33 / 67 % (shape).
  - `precision-p0-q8`: 5.4 / 1.5 % (primitive), 9.0 / 23.5 % (triangle), 9.7 / 25 % (pixels), 10.1 / 27 % (shape-swap), 35.9 / 82 % (shape).
- **Constraints:** none beyond the chosen embedding. Works without JS, in `<img>`, CSS backgrounds and inline SVG. Blurhash is unaffected: its colours live inside a JPEG.
- **Fit:** per image. Built as sqip-plugin-svgo `colorLevels`.

### 3.3 Hoisted defs (`hoisted`) = shared shape variant (b)

- **What:** each preview's `<filter>`, `<symbol>` and other id'd defs go once into a hidden `<svg>` at the end of `<body>`. They are deduplicated by content and get page-unique ids (`sq0`, …). sqip's CSS `filter="blur(12px)"` becomes one shared class in `<head>`.
- **Result:**
  - Shape: −4 % / −8 % (adjacent N=10), −4 % / −10 % (N=100), −8 % / −16 % (spread N=100), −14 % / −48 % (far N=50). Break-even N=2.
  - Shape-swap: −1 % to −3 %; far N=50 −3 % / −38 %.
  - Primitive, triangle, pixels, potrace: −2 % to +3 %. Their only shared item is the blur.
- **Visual diff:** ≤ 0.04 / 0 %.
- **Constraints:**
  - Works for **inline SVG only**. A data URI or SVG file in `<img src>` or a CSS background cannot see the page's defs (browser evidence below).
  - Ids must be unique on the page: the fixtures use fixed `id="s"` / `id="sqip-shape"`. Inlined as they are, every preview draws the first preview's shape.
  - The blur class needs `style-src` for its `<style>`.
  - DOM: inline SVG means 1800 elements for 100 primitive previews (617 with `<img>`), and 18 321 for shape-swap.
- **Fit:** page-level. It needs to see every preview of the page. Only id prefixing is per image.

### 3.4 External sprite = shared shape variant (c); (a) is the baselines

- **(a) shape inside every preview** (baselines). Shape adjacent N=10: 3880 / 5175 (inline-svg). N=100: 22756 / 37588 (mini-uri-img).
- **(b) one inline `<symbol>` per page**, `hoisted`. N=10: 3714 / 4771. N=100: 21859 / 33881.
- **(c) external same-origin `/shapes.svg#sq0`**, `external-sprite`. The file is 1279 B raw, 610 B br11, 652 B gz9.
  - Cached visit: N=10 3112 / 4107 (−20 % / −21 %); N=100 21638 / 34152 (−5 % / −9 %); far N=50 13048 / 43094 (−17 % / −48 %).
  - First visit (page + separately compressed file, +1 request): N=10 3722 / 4759 (−4 % / −8 %); N=100 22248 / 34804 (−2 % / −7 %).
  - Break-even: cached N=1; first visit N=4 / 2.
- **Constraints:** as (b), plus:
  - The file must be same-origin.
  - An SVG loaded as an image cannot load it.
  - Filters stay in the page.
- **Fit:** a page or site helper plus a build integration that emits the file. Only useful for generators that repeat one shape.

### 3.5 CSS class grouping (`group-previews`, `css-class-mini`, `css-class-mini-q16`, `css-bg-b64`)

- **What:**
  - `group-previews` is the built `groupPreviews` from sqip core. It puts all previews into one `<style>` in `<head>`, one class per distinct preview, and each card gets an empty `<div>`.
  - It URL-encodes SVG losslessly and turns raster results into base64; for blurhash it is measured on the real JPEG results.
  - `css-class-mini` is the earlier prototype using mini-svg-data-uri (not shipped: it swaps `"` for `'`, so the loaded markup differs from the input). `css-bg-b64` uses a base64 `style` attribute per card.
- **Result:** grouping keeps the previews next to each other however far apart the cards are. Numbers are for the shipped `group-previews` (short index class names) unless the prototype or the `-hashed` variant is named.
  - Spread N=100, preview overhead: −17 % to −2 % br11, −35 % to −7 % gz9 (primitive −5 % / −24 %, blurhash −7 % / −30 %). Whole page: −3.4 % to −0.6 % br11, −10.1 % to −3.7 % gz9.
  - Far N=50, preview overhead: −22 % to −5 % br11, −77 % to −19 % gz9 (primitive −7 % / −54 %). Whole page: −2.5 % to −0.1 % br11, −14.4 % to −2.2 % gz9.
  - Adjacent it is 0 % to +14 % br11 at N=10 and −5 % to +6 % br11 at N=100 (the per-class rule and `"` as `%22`).
  - The two `-raw` chains are the exception: a single preview is already large, so grouping costs them (+8 % `primitive-raw`, +54 % `potrace-raw` at spread N=100 br11).
  - Break-even estimate (br11 / gz9, first measured win in brackets):
    - spread: primitive 20 (50) / 11 (50), pixels 11 (50) / 10 (10), blurhash 5 (10) / 7 (10);
    - far: primitive 16 (50) / 2 (10).
  - With `colorLevels: 16` (group-previews on `*-q16`, vs the original chain): primitive spread N=100 −14 % / −30 % (whole page −2.0 % / −5.1 %), pixels −38 % / −55 % (whole page −7.2 % / −16.8 %).
  - **`hashClassNames: true` (`group-previews-hashed`)**: the same grouping with opt-in content-hashed class names, subject to the cross-call collision caveat in section 1. It costs about 12 B raw per distinct preview (1,220 B at N=100: two occurrences of 8 random hex digits that do not compress), which is +1 % to +6 % of Δ on primitive across all layouts and N, +1 % to +8.7 % on the other generators (potrace about 0 %, a page-size error there); the full per-generator table is below the shipped-vs-prototype one.
  - **Shipped `groupPreviews` vs the `css-class-mini` prototype**, Δ per generator, layout and N (generated by `grouping-table.ts` from `results.json`; checked by `__tests__/report.test.ts`). Each cell is br11 / gz9: `S` = shipped smaller, `P` = prototype smaller, then the shipped Δ relative to the prototype in %.

<!-- grouping-table:start -->
| generator | adjacent N=10 | adjacent N=100 | spread N=10 | spread N=100 | far N=10 | far N=50 |
|---|---|---|---|---|---|---|
| primitive | P +1.5 / P +2.4 | P +1.2 / P +1.6 | P +2.1 / P +1.4 | P +0.5 / P +1.9 | P +4.3 / P +1.5 | P +1.9 / P +1.9 |
| triangle | S −0.4 / S −0.7 | S −0.6 / S −0.6 | S −2.5 / P +0.2 | S −0.5 / S −0.4 | S −2.5 / P +0.5 | S −1.6 / S −0.2 |
| pixels | P +2.6 / P +1.3 | P +2.7 / P +16.4 | P +1.9 / P +2.0 | P +2.1 / P +17.0 | P +1.4 / P +2.0 | P +2.0 / P +17.3 |
| potrace | P +0.0 / P +0.1 | S −0.1 / P +0.0 | S −0.2 / P +0.1 | S −0.1 / P +0.0 | S −0.1 / P +0.1 | P +0.3 / P +0.1 |
| blurhash | S −8.5 / S −9.0 | S −1.9 / S −3.9 | S −8.4 / S −8.7 | S −2.8 / S −3.9 | S −8.6 / S −7.9 | S −2.9 / S −4.6 |
| shape | P +0.1 / P +0.4 | P +0.4 / P +0.2 | P +0.3 / P +0.3 | P +0.2 / P +0.2 | P +0.2 / P +0.2 | S −5.0 / P +0.1 |
| shape-swap | P +1.5 / P +3.0 | P +1.5 / P +3.0 | P +0.3 / P +3.0 | P +0.7 / P +3.0 | P +0.5 / P +2.9 | P +0.7 / P +3.1 |
<!-- grouping-table:end -->

    Across these 84 generator/layout/N/compression comparisons, the prototype is smaller in 57 and the shipped helper in 27. Triangle favours the prototype at spread N=10 gz9 and far N=10 gz9; shape-swap reaches +3.1 % shipped overhead at far N=50 gz9. The prototype rewrites `"` to `'` (so the loaded markup differs from the input), and its sequential class names are not safe across calls; the shipped helper preserves markup byte for byte after URL loading.

  - **`hashClassNames: true` against the default short index names**, same cell form (`D` = default smaller, `H` = hashed smaller). The option costs the 8-hex-digit class names:
<!-- hashed-table:start -->
| generator | adjacent N=10 | adjacent N=100 | spread N=10 | spread N=100 | far N=10 | far N=50 |
|---|---|---|---|---|---|---|
| primitive | D +4.6 / D +2.7 | D +3.9 / D +4.1 | D +3.7 / D +3.2 | D +4.5 / D +5.3 | D +3.2 / D +4.5 | D +2.6 / D +5.6 |
| primitive-raw | D +2.3 / D +2.0 | D +3.0 / D +3.4 | D +2.7 / D +2.6 | D +2.9 / D +4.2 | D +3.0 / D +3.4 | D +2.6 / D +3.9 |
| primitive-q16 | D +5.0 / D +3.0 | D +4.4 / D +5.2 | D +4.1 / D +3.6 | D +4.7 / D +6.1 | D +4.0 / D +5.1 | D +1.6 / D +6.1 |
| triangle | D +3.2 / D +1.8 | D +3.1 / D +3.5 | D +3.4 / D +2.3 | D +3.2 / D +4.1 | D +2.9 / D +3.0 | D +2.7 / D +3.8 |
| triangle-raw | D +3.2 / D +2.0 | D +3.1 / D +3.5 | D +2.9 / D +2.9 | D +3.2 / D +4.3 | D +1.0 / D +3.7 | D +3.6 / D +4.2 |
| triangle-q16 | D +3.1 / D +2.3 | D +3.8 / D +3.8 | D +2.7 / D +2.7 | D +4.0 / D +4.6 | D +2.8 / D +3.7 | D +4.9 / D +4.6 |
| pixels | D +2.5 / D +1.5 | D +2.7 / D +2.8 | D +2.5 / D +1.7 | D +3.7 / D +3.5 | D +0.9 / D +2.3 | D +3.6 / D +3.1 |
| pixels-raw | D +2.2 / D +1.6 | D +3.0 / D +2.4 | D +2.9 / D +1.9 | D +2.4 / D +3.3 | D +3.5 / D +2.4 | D +2.6 / D +3.4 |
| pixels-q16 | D +2.9 / D +1.9 | D +4.8 / D +3.1 | D +2.6 / D +2.6 | D +5.3 / D +4.1 | D +4.4 / D +3.2 | D +3.0 / D +4.5 |
| potrace | D +0.0 / D +0.1 | D +0.2 / D +0.2 | D +0.2 / D +0.2 | D +0.2 / D +0.2 | D +0.3 / D +0.2 | D +0.0 / D +0.3 |
| potrace-raw | D +0.1 / D +0.1 | D +0.0 / D +0.1 | D +0.0 / D +0.1 | D +0.0 / D +0.1 | D +0.1 / D +0.1 | D +0.0 / D +0.1 |
| blurhash | D +5.0 / D +4.0 | D +4.8 / D +6.2 | D +4.2 / D +4.6 | D +6.5 / D +8.4 | D +3.4 / D +6.5 | D +7.2 / D +8.4 |
| shape | D +2.7 / D +1.4 | D +2.7 / D +2.5 | D +1.8 / D +1.7 | D +2.1 / D +3.0 | D +1.7 / D +1.8 | D +4.0 / D +2.7 |
| shape-svgo | D +2.5 / D +1.7 | D +3.7 / D +3.2 | D +2.2 / D +2.4 | D +3.5 / D +4.3 | D +2.3 / D +3.0 | D +4.0 / D +3.5 |
| shape-svgo-q16 | D +4.4 / D +2.1 | D +4.9 / D +3.6 | D +2.1 / D +3.0 | D +4.3 / D +4.7 | D +2.1 / D +3.7 | D +8.7 / D +4.5 |
| shape-swap | D +0.4 / D +0.5 | D +0.8 / D +0.5 | D +0.9 / D +0.5 | D +1.6 / D +0.7 | D +1.4 / D +0.6 | D +0.6 / D +0.7 |
| shape-swap-svgo-q16 | D +0.9 / D +0.9 | D +1.1 / D +1.1 | D +0.5 / D +0.9 | D +1.4 / D +1.3 | D +1.2 / D +1.0 | D +1.4 / D +1.1 |
<!-- hashed-table:end -->

    At N=100 that is 1,220 B raw per page (100 × 12 B) and +1 % to +8.7 % of the preview overhead Δ; at N=10 it is 140 B.
  - `css-bg-b64` costs as much as `base64-img`.
- **Visual diff:** grouping an unchanged payload: 0 / 0 % on every generator whose previews are unchanged (primitive, triangle, pixels, potrace, blurhash, shape, shape-swap and their `-raw` chains), decoded from the generated CSS, so grouping itself loses nothing. Grouping combined with a lossy step, measured against the original chain, shows the loss of that step: `*-q16` 2.43 / 0 % (primitive), 3.92 / 0 % (triangle), 4.21 / 0.04 % (pixels), `shape-swap-svgo-q16` 3.64 / 0.05 %, and the svgo precision damage on `shape-svgo` 6.29 / 17.6 % and `shape-svgo-q16` 8.55 / 18.1 % (identical to `inline-svg` on the same generators).
- **Constraints:**
  - Works without JS.
  - It is a CSS background: no `alt`, no intrinsic size; the box must be reserved.
  - CSP: the `<style>` needs `style-src 'unsafe-inline'` or a nonce/hash, and the data URIs need `img-src data:`. An external `.css` file avoids the first.
  - SSR/streaming: every preview of the page must be known before `<head>` is flushed. Fallback: a `<style>` per card, without the grouping gain. Give each call a unique `prefix` to guarantee separation, or opt in to `hashClassNames: true` if cross-call collisions are acceptable (odds in section 1).
  - DOM: 618 elements at N=100, like `<img>`.
- **Fit:** page-level helper (built: `groupPreviews` in sqip core). Bundler integrations are not wired.

### 3.6 JS decoder (`js-decoder`, `js-decoder-p0-q16`)

- **What:** a compact text format per card in `data-q` plus one decoder script (1220 B raw, 649 B br11) that rebuilds inline SVG.
- **Result:**
  - Primitive N=10: +28 % / +27 %. N=100: 0 % / −2 %. Far N=50: −2 % / −8 %.
  - Break-even, primitive: never (br11) / 67 (gz9) adjacent; 74 / 51 spread; 40 / 16 far.
  - gzip and brotli already compress SVG markup well, so the compact syntax buys little and the script costs more.
- **Visual diff:** `js-decoder` ≤ 0.04 / 0 % (0.04 on shape, the same as `inline-svg`; 0 / 0 % elsewhere); `js-decoder-p0-q16` as `precision-p0-q16`.
- **Constraints:**
  - Nothing renders without JS (confirmed in browsers).
  - CSP: `script-src 'self'` blocks the inline decoder; an external or nonced script works.
  - Previews appear only after the script runs. DOM: same as inline SVG.
  - **Id collisions:** the decoder writes inline SVG, so the same id rules as for inline SVG apply. The benchmark encodes svgo output with ids prefixed per preview (`p0…`, `p1…`), so its ids are unique on the page. A decoder fed with unprefixed previews (e.g. the fixtures' `id="s"`) would reproduce the collision.
- **Fit:** page-level script plus build step. Not worth building.

### 3.7 URL-encoding vs base64

- `mini-uri-img` vs `base64-img`, N=100 primitive adjacent: −25 % br11 (16013 vs 21321), −24 % gz9 (19312 vs 25422). For shape-swap: −33 % / −54 %.
- **Fit:** per image; sqip-plugin-data-uri already produces both forms. Recommend the URL-encoded form.

## 4. Trade-off table

Visual diff: mean abs RGB (0–255) / % pixels off by more than 16, per generator (first 20 previews; see `results.md`).

**Lossless** (visual diff ≤ 0.04 / 0 % on every generator):

| strategy | without JS | id collisions | CSP needs | DOM / render cost | embedding | SSR / streaming | plugin or page helper |
|---|---|---|---|---|---|---|---|
| `base64-img`, `mini-uri-img` | yes | none (isolated document) | `img-src data:` | 1 `<img>` per preview | `<img src>` | per card | per image (data-uri plugin) |
| `native-img` (raster) | yes | none | `img-src data:` | 1 `<img>` | `<img src>` | per card | per image |
| `inline-svg` | yes | **yes**: ids must be unique per page | none | every shape is an element (1800 for 100 primitive, 18 617 for shape-swap) | inline | per card | per image, ids prefixed |
| `canonical-order`, `canonical-inline`, `canonical-uri` | yes | as its embedding | as its embedding | as its embedding | inline or `<img>` | per card | per image; not worth it |
| `hoisted` | yes | needs page-unique ids (the helper assigns them) | `style-src` for the blur class | inline SVG + 1 hidden `<svg>` | **inline only** | sprite needs all previews (or defs streamed at the end) | page helper |
| `external-sprite` | yes | as `hoisted` | same-origin file | inline SVG | **inline only** | file built ahead | site helper + build integration |
| `css-bg-b64` | yes | none | `img-src data:`, `style-src` (attribute) | 1 `<div>` | CSS background | per card | per image |
| `group-previews` (built, byte-preserving `%22`); `css-class-mini` (prototype, rewrites `"` to `'`, sequential class names; smaller in 57 of the 84 comparisons in the table in 3.5) | yes | none | `style-src` for `<style>`, `img-src data:` | 1 `<div>` | CSS background | all previews before `<head>` flush; fallback `<style>` per card | **page helper (built)** |
| `js-decoder` | **no** | as inline SVG (benchmark input is prefixed per preview) | `script-src` (external or nonce) | inline SVG after the script | inline | per card + script at the end | page script + build |

**Lossy** (constraints as the lossless form they build on):

| strategy | builds on | visual diff per generator | note |
|---|---|---|---|
| `colorLevels: 16` (`*-q16` generators), `colors-q16`, `css-class-mini-q16`, `group-previews` on `*-q16` | any embedding | primitive 2.4 / 0 %, triangle 3.9 / 0 %, pixels 4.2 / 0.04 %, potrace 1.9 / 0 %, shape 3.0 / 0.01 % (via `colors-q16`), shape-swap 3.5 / 0 % (3.6 / 0.05 % via svgo); blurhash 0 | **per image (built)**; worst single preview 5.2 (shape) |
| `precision-p0`, `precision-p0-rel` | inline SVG | primitive 0.02 / 0 %, triangle 0 / 0 %, pixels 0.36 / 0.9 %, potrace 2.5 / 4.9 % (`-rel`: 4.5 / 6.7 %), shape-swap 2.8 / 6.2 %, **shape 33 / 67 %** | per image; breaks unit-space paths |
| `precision-p0-q16` | inline SVG | primitive 2.4 / 0 %, triangle 3.9 / 0 %, pixels 4.5 / 0.9 %, potrace 6.3 / 6.7 %, shape-swap 6.0 / 6.6 %, **shape 34 / 76 %** | per image |
| `precision-p0-q8` | inline SVG | primitive 5.4 / 1.5 %, triangle 9.0 / 23.5 %, pixels 9.7 / 25 %, potrace 8.6 / 18 %, shape-swap 10.1 / 27 %, **shape 36 / 82 %** | visibly lossy |
| `js-decoder-p0-q16` | `js-decoder` (no JS = nothing) | same as `precision-p0-q16`: up to **34 / 76 % on shape** | page script + build |
| sqip-plugin-svgo defaults on the shape fixtures (`shape-svgo`, `shape-svgo-q16`) | any | 6.3 / 18 %, 8.6 / 18 % (vs `shape`) | precision damage, see section 9 |

## 5. Where ideas lose or gain too little

- **Converting shapes to paths:** +45 % to +60 % on primitive.
- **Attribute order:** about 0 %; svgo already sorts attributes.
- **0-decimal precision on sqip output:** −3 % at best; it damages shapes and potrace.
- **8 colour levels:** more saving than 16, but 23.5–27 % of pixels off by more than 16 on triangle, pixels and shape-swap (82 % on shape).
- **JS decoder:** loses up to N≈40–100 and breaks without JS.
- **base64** in `<img>` or CSS: always the worst.
- **Hoisting for sqip's own generators:** about ±1 %; nothing big to share.
- **Grouping with adjacent previews:** −4 % to +23 % preview overhead at N=10, −5 % to +13 % at N=100 br11 (`potrace-raw`, one huge preview, is the outlier at +46 % / +56 %).
- **Blurhash:** native JPEG instead of the SVG wrapper gains only 0.6–1.6 %. Only grouping helps, when previews are spread or far.
- **Potrace:** stays at about 490 KB br11 for 100 previews with every lossless option. Its standalone output is even bigger (+1 % to +8 %).
- **svgo on triangle output:** the raw triangle output is 3–12 % *smaller* after compression than triangle + svgo, except gz9 in `far` (see section 2).

## 6. Window effect: adjacent, spread, far; gzip vs brotli

- gzip looks back 32 KiB. In `spread`, neighbouring previews (3.6–4.4 KB apart) are still inside that window; only previews about 8 cards apart fall out. In `far`, every preview is more than 32 KiB from the previous one, so gzip compresses each preview almost alone.
- Primitive inline-svg at N=50, Δbr11 / Δgz9:
  - adjacent 8131 / 9601;
  - spread 8839 / 12808 (+9 % / +33 %);
  - far 9556 / 24307 (+18 % / +153 %).
- Brotli 11 (Node default window 4 MiB) notices far less: +9 % and +18 %.
- Grouping (`group-previews`) removes most of the penalty: primitive 8321 / 10121 adjacent, 8611 / 10611 spread, 8717 / 11135 far. Under gzip that is −54 % preview overhead against the best baseline in `far` (whole page 513 581 → 500 409 bytes, −2.6 %).
- So grouping matters most for long pages, many previews and gzip-only hosting. With brotli 11 its gain is 0.3–19 % of the preview overhead at large N in spread/far (whole page 0.03–3.0 %); for primitive spread N=100 it is −5 %, about neutral.
- Text between previews is the same in all strategies and is excluded from Δ. The far page at N=50 is 1.75 MB raw / 374 KB br11 without previews.

## 7. Browser findings

Chromium 154, Firefox 156 and WebKit 26.6 (Playwright builds). Command: `PLAYWRIGHT_MODULE=… npm run bench:multi-preview -- --browser`. Evidence: `browser/results.json` (expected vs observed per case, CSP violations), screenshots `browser/out/<browser>/<page>.png`, served pages `browser/pages/`. Each case is compared with a same-origin `<img>` of the original preview.

- **Inline `<use>` works.** `<use href="#sq0">` to a hidden page sprite and `<use href="/shapes.svg#sq0">` to a same-origin file render correctly in all three browsers (`out/*/sprite.png`).
- **Not via images.** The same preview as a data-URI `<img>`, a same-origin file `<img>` or a CSS background paints only its background rect; the shapes are missing. All 6 cases, all 3 browsers.
- **Hoisted filter only inline.** An inline preview using the page `<filter>` or the page CSS blur class matches the original. The same markup as a data-URI `<img>` is not blurred (`out/*/filter.png`).
- **Fixed-id collision is real.** Two inline previews with different shapes but the same `id="s"`: the second draws the first one's shape, in all three browsers (`out/*/collision.png`; diff to "second with first's shape" 0–0.3, to its own reference 12.0–12.3).
- **JS decoder** renders correctly with JS (`decoder.png`); with JS disabled nothing renders (`decoder-nojs.png`).
- **CSP:**
  - `default-src 'self'` blocks data-URI `<img>` (`img-src data`), inline `<style>` (`style-src-elem inline`: grouping and the blur class fail) and the inline decoder (`script-src-elem inline`). Inline SVG markup and same-origin file images still render.
  - `img-src 'self'` blocks data-URI `<img>`, data URIs in CSS backgrounds and in `<style>` classes. Inline SVG renders.
  - `script-src 'self'` blocks the inline decoder; an external `/decoder.js` works. `script-src 'nonce-…'` with a nonced script works.
- **WebKit does not apply `filter="blur(12px)"` — needs confirmation in real Safari.** In WebKit 26.6 the sqip default blur (a CSS filter function in the SVG `filter` attribute) is not applied at all: the original preview renders unblurred as `<img>` (difference to the same preview without the filter: 0.34 in WebKit vs 9.9 in Chromium), and the inline CSS-class variant is not blurred either. A real `<filter>` referenced with `url(#…)` does blur in WebKit. This is the cause of the two WebKit "failures" in `browser/results.json` (`notes` field). If real Safari behaves the same, every sqip default preview is shown unblurred in Safari. That is a separate, possibly bigger issue than transfer size.

## 8. Build options for the owner (ranked)

1. **Colour quantisation, per image. Built:** sqip-plugin-svgo option `colorLevels`, CLI `--svgo-colorLevels 16`. API: `sqip({ plugins: ['primitive', 'blur', { name: 'svgo', options: { colorLevels: 16 } }, 'data-uri'] })`.
   - **Measured saving at the real chain position:**
     - preview overhead: primitive −7 % to −10 % (far gz9 −5 %), triangle −19 % to −26 %, pixels −22 % to −33 %;
     - whole page: primitive −3.7 % to −7.3 % adjacent, −1.1 % to −1.4 % spread, −0.2 % far; pixels up to −26 % adjacent N=100;
     - at every N and layout, with gzip and brotli.
   - **Risks:**
     - Slight colour shift: mean 2.4–4.2 / 255, ≤ 0.04 % pixels off by more than 16.
     - Opt-in, so existing output does not change.
     - Not for shape previews whose path uses unit coordinates: sqip-plugin-svgo's own `floatPrecision: 1` breaks them, with or without `colorLevels` (section 9).
   - **Effort:** done (about 120 lines plus tests).
2. **Page-level grouping helper. Built:** `groupPreviews(results) → { css, classFor(i), classNames }` in sqip core. Not built: thin wrappers in the vite and webpack integrations that collect the previews of a page or route and emit an inline `<style>` or an external `.css` asset.
   - **Measured saving of the shipped helper, lossless** (for comparison with the prototype, see section 3.5):
     - spread N=100: preview overhead −5 % br11 / −24 % gz9 (primitive), whole page −0.7 % / −4.1 %;
     - far N=50: −7 % / −54 %, whole page −0.2 % / −2.6 %;
     - with `colorLevels: 16`: −14 % / −30 % (spread; whole page −2.0 % / −5.1 %) and −14 % / −58 % (far; whole page −0.4 % / −2.7 %).
   - **Break-even estimate:** spread N=20 / 11 (first measured win at 50 / 50), far 16 / 2 (first win 50 / 10). No gain when previews sit next to each other (+8 % / +8 % at N=10 br11).
   - **Risks:**
     - CSP needs `style-src` (or an external `.css`) and `img-src data:`.
     - Streaming SSR must know all previews before `<head>` is flushed; fallback is a per-card `<style>` with a unique `prefix` per call to guarantee separation. Opt in to `hashClassNames: true` only if cross-call collisions are acceptable (see section 1).
     - Previews become CSS backgrounds: no `alt`, the box must reserve its size.
     - Value depends on gzip vs brotli hosting.
   - **Effort:** core helper done; integrations and SSR wiring per framework still open.
3. **Unique ids per preview plus an optional shared-shape sprite, for the shape generator.**
   - **Must-have (small, per image):** prefix ids per image when previews are meant to be inlined. At the time of this benchmark, sqip-plugin-svgo's default `prefixIds` used the same `prefix__` for every image; since `1.0.0-beta.3` it derives the prefix from the SVG content.
   - **Optional (page-level):** a `hoistDefs(svgs) → { sprite, previews }` helper (inline `<symbol>` once per page), plus an integration option that writes a same-origin `/sqip-shapes.svg`.
   - **Expected saving, shape generator only:**
     - cached sprite −20 % / −21 % at N=10, −5 % / −9 % at N=100, −17 % / −48 % far N=50;
     - first visit −4 % / −8 % at N=10 plus one request;
     - inline sprite −4 % to −10 % adjacent, −48 % gz9 far.
   - **Risks:** works only with inline SVG; adds DOM nodes (about 180 per shape-swap preview); depends on the shape plugin shipping.
   - **Effort:** id prefixing small; sprite helper and integration medium.
4. **Do not build:** JS decoder (loses up to N≈40–100, needs JS, needs `script-src`), shape-to-path canonical form (+45 % to +60 %), 0-decimal precision (no gain on sqip output, damages shapes), base64 (recommend the URL-encoded `dataURI`).

## 9. Built (options 1 and 2)

- **`sqip-plugin-svgo` option `colorLevels`** (`packages/sqip-plugin-svgo/src/quantize-colors.ts`).
  - It adds a small svgo plugin at the end of the plugin list. That plugin snaps `fill`, `stroke`, `stop-color` and `flood-color` (attributes and declarations in `style` attributes, not `<style>` elements; `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`, CSS colour names) to N levels per channel.
  - `rgb()`/`rgba()` follow the CSS grammar: comma or space syntax, `/ alpha`, signed, decimal, leading-dot and exponent numbers, percentages; out-of-range values are clamped (exact list: sqip-plugin-svgo README). Only red, green and blue are snapped; alpha keeps its value. Anything else (`none`, `url(…)`, `currentColor`, `transparent`, `hsl()`, …) stays. Off by default, and then the output is unchanged byte-for-byte.
  - Measured as the `*-q16` generators: the same sqip run per source, with svgo applied once to the same pre-svgo SVG, with and without the option.
- **`groupPreviews(previews, { prefix })` in `sqip` core** (`packages/sqip/src/group-previews.ts`).
  - It is dependency-free and keeps the SVG markup byte for byte *after URL loading*: `"` is always percent-encoded (`%22`), `'` is kept, and `%`, tabs, newlines, other control characters and leading/trailing spaces (which WHATWG URL parsing drops) are percent-encoded. Regression tests load the data URI with `fetch()`, both directly and from the `url("…")` in the generated CSS, for SVGs with `id="don't"`, a quoted text node, a comment with quotes, markup-like text in CDATA, leading/trailing spaces, tabs, CR/LF, `%`, `?` and non-ASCII text, and check byte equality and identical rendering.
  - Raster results (blurhash) become base64 data URIs. SVG Buffers that are not valid UTF-8 (e.g. ISO-8859-1) are base64-encoded unchanged, so their encoding declaration still applies.
  - Class names default to `<prefix>-<index of the distinct preview>` (`sqip-0`, `sqip-1`, …), the shortest form: identical previews share a class, but the names restart in every call. `hashClassNames: true` uses `<prefix>-<first 8 hex digits of SHA-256 of the data URI>` instead: with the same prefix, different previews can collide across calls if their first 8 hash digits match (within one call, a clash takes more digits). Use a unique `prefix` per call to guarantee separation. Hash names add about 12 B raw per distinct preview.
  - Shipped vs prototype: section 3.5 compares their measured preview overhead by generator, layout, N and compression setting. `hashClassNames` adds 1 % to 6 % on primitive (up to 8.7 % elsewhere) when enabled.
  - The benchmark's visual diff for `group-previews` rasterises the payload decoded from the generated CSS: grouping an unchanged payload: 0 / 0 % on every generator whose previews are unchanged (primitive, triangle, pixels, potrace, blurhash, shape, shape-swap and their `-raw` chains), decoded from the generated CSS, so grouping itself loses nothing. Grouping combined with a lossy step, measured against the original chain, shows the loss of that step: `*-q16` 2.43 / 0 % (primitive), 3.92 / 0 % (triangle), 4.21 / 0.04 % (pixels), `shape-swap-svgo-q16` 3.64 / 0.05 %, and the svgo precision damage on `shape-svgo` 6.29 / 17.6 % and `shape-svgo-q16` 8.55 / 18.1 % (identical to `inline-svg` on the same generators).

**`groupPreviews` + `colorLevels: 16` against both baselines** (break-even estimate (first measured win); the best baseline per measured N is named in `results.md`):

| variant | layout | vs original chain (best baseline) | br11 | gz9 | vs own quantised (best baseline) | br11 | gz9 |
|---|---|---|--:|--:|---|--:|--:|
| primitive-q16 | adjacent | primitive (inline-svg) | 9 (10) | 17 (50) | primitive-q16 (inline-svg) | – | – |
| primitive-q16 | spread | primitive (inline-svg) | 5 (10) | 6 (10) | primitive-q16 (inline-svg) | 21 (50) | 12 (50) |
| primitive-q16 | far | primitive (mini-uri-img, inline-svg) | 6 (10) | 2 (10) | primitive-q16 (inline-svg) | 18 (50) | 2 (10) |
| triangle-q16 | adjacent | triangle (inline-svg) | 2 (10) | 2 (10) | triangle-q16 (inline-svg) | – | – |
| triangle-q16 | spread | triangle (inline-svg) | 2 (10) | 2 (10) | triangle-q16 (inline-svg) | 17 (50) | 11 (50) |
| triangle-q16 | far | triangle (inline-svg) | 2 (10) | 2 (10) | triangle-q16 (mini-uri-img, inline-svg) | 14 (50) | 2 (10) |
| pixels-q16 | adjacent | pixels (inline-svg) | 2 (10) | 2 (10) | pixels-q16 (inline-svg) | 32 (50) | – |
| pixels-q16 | spread | pixels (inline-svg) | 2 (10) | 1 (1) | pixels-q16 (inline-svg) | 11 (50) | 10 (10) |
| pixels-q16 | far | pixels (inline-svg) | 2 (10) | 1 (1) | pixels-q16 (inline-svg) | 8 (10) | 3 (10) |

`colorLevels: 16` alone (`inline-svg` on `*-q16`) is below the original chain's best baseline from the first measured N (1) for primitive, triangle and pixels in every layout, br11 and gz9.

The first measured win depends on the compression level (`results.json` has gzip 6 and brotli 5 too):

- Plain `groupPreviews` on primitive, spread: from N=10 with brotli 5, from N=50 with gzip 6 and gzip 9, from N=50 with brotli 11 (first win at 50, interpolated 20).
- Plain `groupPreviews` on primitive, far: from N=10 with brotli 5, gzip 6 and gzip 9, from N=50 with brotli 11.
- The combination vs the original baselines, adjacent: from N=10 with brotli 11, from N=50 with brotli 5, gzip 6 and gzip 9.

- **Caution for the shape fixtures:** sqip-plugin-svgo itself, without `colorLevels`, already breaks the `shape` fixtures. Their path is drawn in 0–1 unit coordinates and the plugin's `floatPrecision: 1` rounds it.

  | | visual diff vs shape | Δ vs shape |
  |---|---|---|
  | `shape-svgo` | 6.3 / 18 % | −23 % to −30 % (far gz9 −51 %) |
  | `shape-svgo-q16` | 8.6 / 18 % | −37 % to −44 % (far gz9 −55 %) |
  | `colors-q16` on shape, quantisation alone | 3.0 / 0.01 % | — |

  So most of the shape "gain" is precision damage, not quantisation. `shape-swap` (its symbol uses large coordinates) is not affected: `shape-swap-svgo-q16` is −27 % to −40 % at 3.6 / 0.05 %.

## 10. Limitations

- **Break-even** N is linearly interpolated between the measured N (1, 10, 50, 100; far: 1, 10, 50). The first measured win is reported next to it. The interpolated value is an estimate, not a bound: sizes need not change linearly between measured N, so the real break-even can lie on either side of it. What is measured is only that the candidate loses at the N before the first measured win and wins at it.
- **Generation is not deterministic:** primitive and triangle give different SVGs for the same input. The numbers hold for the pinned snapshot (`corpus/`); `--regenerate` gives a new snapshot with slightly different sizes (under 1 % on primitive at N=100 here).
- **Shape generators** (`shape`, `shape-swap` and their svgo variants) are not real sqip runs. They are 4 checked-in fixtures each (`fixtures/shapes/`: `osi-5-*` and `osi-2-*`, drawn with a solid sample shape), extended to 100 by shifting colours (±24 per channel) and moving each `<use>` (±1.5–2 units). Every variant shares the same shape path, so deduplication is maximal; real images with different shapes would share less.
- **Potrace** runs with plugin defaults and produces 0.8–50 KB per preview (2–150 KB standalone). It dominates every total it is part of.
- **The far layout** is measured for N ∈ {1, 10, 50} and a subset of strategies only (page size).
- **WebKit** results come from the Playwright WebKit build, not Safari. The missing `blur(12px)` needs a check in real Safari.
- **Visual diff** uses librsvg (via sharp), not a browser, on the first 20 previews per generator. The browser screenshots cover only the evidence cases.
- **Δ** excludes the page around the previews. The real `<img>` and the lazy-loading behaviour are the same in every strategy.

## Key numbers (machine-readable)

`__tests__/report.test.ts` checks that every number in this block matches `results/results.json`, and `__tests__/snapshot.test.ts` recomputes some of them from the pinned corpus. Entries: `deltas` `[generator, layout, N, strategy, setting, Δ bytes]`, `pages` `[…, whole-page bytes]` `breakEvens` `[generator, layout, candidate, setting, break-even estimate or null, first measured win or null]` and `comparisons` `[variant, strategy, layout, vs generator, setting, best baselines, break-even estimate, first measured win]`.

<!-- report-numbers:start -->
```json
{"source":"results/results.json","deltas":[
  ["primitive","adjacent",10,"inline-svg","br11",1865],
  ["primitive","adjacent",10,"inline-svg","gzip9",2186],
  ["primitive","adjacent",100,"inline-svg","br11",15727],
  ["primitive","adjacent",100,"inline-svg","gzip9",18655],
  ["primitive","spread",10,"inline-svg","br11",2052],
  ["primitive","spread",10,"inline-svg","gzip9",2631],
  ["primitive","spread",100,"inline-svg","br11",17125],
  ["primitive","spread",100,"inline-svg","gzip9",25482],
  ["primitive","far",50,"inline-svg","br11",9556],
  ["primitive","far",50,"inline-svg","gzip9",24307],
  ["primitive","adjacent",10,"mini-uri-img","br11",1957],
  ["primitive","adjacent",10,"mini-uri-img","gzip9",2317],
  ["primitive","adjacent",100,"mini-uri-img","br11",16013],
  ["primitive","adjacent",100,"mini-uri-img","gzip9",19312],
  ["primitive","spread",10,"mini-uri-img","br11",2151],
  ["primitive","spread",10,"mini-uri-img","gzip9",2807],
  ["primitive","spread",100,"mini-uri-img","br11",17542],
  ["primitive","spread",100,"mini-uri-img","gzip9",26534],
  ["primitive","far",50,"mini-uri-img","br11",9403],
  ["primitive","far",50,"mini-uri-img","gzip9",28845],
  ["primitive","adjacent",10,"base64-img","br11",2967],
  ["primitive","adjacent",10,"base64-img","gzip9",3377],
  ["primitive","adjacent",100,"base64-img","br11",21321],
  ["primitive","adjacent",100,"base64-img","gzip9",25422],
  ["primitive","spread",10,"base64-img","br11",3173],
  ["primitive","spread",10,"base64-img","gzip9",3951],
  ["primitive","spread",100,"base64-img","br11",23568],
  ["primitive","spread",100,"base64-img","gzip9",35380],
  ["primitive","far",50,"base64-img","br11",13080],
  ["primitive","far",50,"base64-img","gzip9",47012],
  ["primitive","adjacent",10,"group-previews","br11",2019],
  ["primitive","adjacent",10,"group-previews","gzip9",2413],
  ["primitive","adjacent",100,"group-previews","br11",15948],
  ["primitive","adjacent",100,"group-previews","gzip9",19181],
  ["primitive","spread",10,"group-previews","br11",2120],
  ["primitive","spread",10,"group-previews","gzip9",2679],
  ["primitive","spread",100,"group-previews","br11",16336],
  ["primitive","spread",100,"group-previews","gzip9",19240],
  ["primitive","far",50,"group-previews","br11",8717],
  ["primitive","far",50,"group-previews","gzip9",11135],
  ["primitive","adjacent",10,"js-decoder","br11",2382],
  ["primitive","adjacent",10,"js-decoder","gzip9",2779],
  ["primitive","adjacent",100,"js-decoder","br11",15757],
  ["primitive","adjacent",100,"js-decoder","gzip9",18196],
  ["primitive","spread",10,"js-decoder","br11",2537],
  ["primitive","spread",10,"js-decoder","gzip9",3256],
  ["primitive","spread",100,"js-decoder","br11",16888],
  ["primitive","spread",100,"js-decoder","gzip9",24637],
  ["primitive","far",50,"js-decoder","br11",9224],
  ["primitive","far",50,"js-decoder","gzip9",22328],
  ["primitive","adjacent",10,"canonical-inline","br11",2707],
  ["primitive","adjacent",10,"canonical-inline","gzip9",3200],
  ["primitive","adjacent",100,"canonical-inline","br11",24650],
  ["primitive","adjacent",100,"canonical-inline","gzip9",29772],
  ["primitive","spread",10,"canonical-inline","br11",2891],
  ["primitive","spread",10,"canonical-inline","gzip9",3808],
  ["primitive","spread",100,"canonical-inline","br11",26229],
  ["primitive","spread",100,"canonical-inline","gzip9",38225],
  ["primitive-q16","adjacent",10,"inline-svg","br11",1695],
  ["primitive-q16","adjacent",10,"inline-svg","gzip9",2036],
  ["primitive-q16","adjacent",100,"inline-svg","br11",14081],
  ["primitive-q16","adjacent",100,"inline-svg","gzip9",16811],
  ["primitive-q16","spread",10,"inline-svg","br11",1882],
  ["primitive-q16","spread",10,"inline-svg","gzip9",2446],
  ["primitive-q16","spread",100,"inline-svg","br11",15480],
  ["primitive-q16","spread",100,"inline-svg","gzip9",23432],
  ["primitive-q16","far",50,"inline-svg","br11",8445],
  ["primitive-q16","far",50,"inline-svg","gzip9",23098],
  ["primitive-q16","adjacent",10,"group-previews","br11",1848],
  ["primitive-q16","adjacent",10,"group-previews","gzip9",2260],
  ["primitive-q16","adjacent",100,"group-previews","br11",14340],
  ["primitive-q16","adjacent",100,"group-previews","gzip9",17542],
  ["primitive-q16","spread",10,"group-previews","br11",1937],
  ["primitive-q16","spread",10,"group-previews","gzip9",2502],
  ["primitive-q16","spread",100,"group-previews","br11",14778],
  ["primitive-q16","spread",100,"group-previews","gzip9",17719],
  ["primitive-q16","far",50,"group-previews","br11",8045],
  ["primitive-q16","far",50,"group-previews","gzip9",10238],
  ["primitive-raw","adjacent",100,"inline-svg","br11",18990],
  ["primitive-raw","adjacent",100,"inline-svg","gzip9",22526],
  ["primitive-raw","spread",100,"inline-svg","br11",20122],
  ["primitive-raw","spread",100,"inline-svg","gzip9",30466],
  ["triangle-raw","adjacent",100,"inline-svg","br11",25253],
  ["triangle-raw","adjacent",100,"inline-svg","gzip9",31793],
  ["triangle-raw","spread",100,"inline-svg","br11",28078],
  ["triangle-raw","spread",100,"inline-svg","gzip9",41194],
  ["triangle","adjacent",100,"inline-svg","br11",25159],
  ["triangle","adjacent",100,"inline-svg","gzip9",31379],
  ["triangle","spread",100,"inline-svg","br11",28005],
  ["triangle","spread",100,"inline-svg","gzip9",40765],
  ["blurhash","adjacent",10,"native-img","br11",1538],
  ["blurhash","adjacent",10,"native-img","gzip9",1664],
  ["blurhash","adjacent",100,"native-img","br11",11484],
  ["blurhash","adjacent",100,"native-img","gzip9",12958],
  ["blurhash","spread",10,"native-img","br11",1677],
  ["blurhash","spread",10,"native-img","gzip9",2011],
  ["blurhash","spread",100,"native-img","br11",12463],
  ["blurhash","spread",100,"native-img","gzip9",18163],
  ["blurhash","far",50,"native-img","br11",6637],
  ["blurhash","far",50,"native-img","gzip9",21749],
  ["blurhash","adjacent",10,"inline-svg","br11",1572],
  ["blurhash","adjacent",10,"inline-svg","gzip9",1718],
  ["blurhash","adjacent",100,"inline-svg","br11",11557],
  ["blurhash","adjacent",100,"inline-svg","gzip9",13135],
  ["blurhash","spread",10,"inline-svg","br11",1697],
  ["blurhash","spread",10,"inline-svg","gzip9",2070],
  ["blurhash","spread",100,"inline-svg","br11",12657],
  ["blurhash","spread",100,"inline-svg","gzip9",18465],
  ["blurhash","far",50,"inline-svg","br11",6526],
  ["blurhash","far",50,"inline-svg","gzip9",24234],
  ["blurhash","adjacent",10,"group-previews","br11",1553],
  ["blurhash","adjacent",10,"group-previews","gzip9",1735],
  ["blurhash","adjacent",100,"group-previews","br11",11495],
  ["blurhash","adjacent",100,"group-previews","gzip9",12839],
  ["blurhash","spread",10,"group-previews","br11",1601],
  ["blurhash","spread",10,"group-previews","gzip9",1984],
  ["blurhash","spread",100,"group-previews","br11",11591],
  ["blurhash","spread",100,"group-previews","gzip9",12785],
  ["blurhash","far",50,"group-previews","br11",5984],
  ["blurhash","far",50,"group-previews","gzip9",7814],
  ["pixels","adjacent",10,"inline-svg","br11",3344],
  ["pixels","adjacent",10,"inline-svg","gzip9",4697],
  ["pixels","adjacent",100,"inline-svg","br11",21714],
  ["pixels","adjacent",100,"inline-svg","gzip9",36830],
  ["pixels","spread",10,"inline-svg","br11",3569],
  ["pixels","spread",10,"inline-svg","gzip9",5440],
  ["pixels","spread",100,"inline-svg","br11",23968],
  ["pixels","spread",100,"inline-svg","gzip9",56014],
  ["pixels","far",50,"inline-svg","br11",13102],
  ["pixels","far",50,"inline-svg","gzip9",36990],
  ["pixels","adjacent",10,"group-previews","br11",3457],
  ["pixels","adjacent",10,"group-previews","gzip9",4948],
  ["pixels","adjacent",100,"group-previews","br11",22149],
  ["pixels","adjacent",100,"group-previews","gzip9",42325],
  ["pixels","spread",10,"group-previews","br11",3586],
  ["pixels","spread",10,"group-previews","gzip9",5437],
  ["pixels","spread",100,"group-previews","br11",22350],
  ["pixels","spread",100,"group-previews","gzip9",42635],
  ["pixels","far",50,"group-previews","br11",12050],
  ["pixels","far",50,"group-previews","gzip9",22230],
  ["pixels-q16","adjacent",10,"group-previews","br11",2696],
  ["pixels-q16","adjacent",10,"group-previews","gzip9",3631],
  ["pixels-q16","adjacent",100,"group-previews","br11",14609],
  ["pixels-q16","adjacent",100,"group-previews","gzip9",25069],
  ["pixels-q16","spread",10,"group-previews","br11",2802],
  ["pixels-q16","spread",10,"group-previews","gzip9",3903],
  ["pixels-q16","spread",100,"group-previews","br11",14795],
  ["pixels-q16","spread",100,"group-previews","gzip9",25194],
  ["pixels-q16","far",50,"group-previews","br11",8468],
  ["pixels-q16","far",50,"group-previews","gzip9",14331],
  ["shape","adjacent",10,"inline-svg","br11",3880],
  ["shape","adjacent",10,"inline-svg","gzip9",5175],
  ["shape","adjacent",100,"inline-svg","br11",25822],
  ["shape","adjacent",100,"inline-svg","gzip9",41003],
  ["shape","spread",10,"inline-svg","br11",4115],
  ["shape","spread",10,"inline-svg","gzip9",6034],
  ["shape","spread",100,"inline-svg","br11",28434],
  ["shape","spread",100,"inline-svg","gzip9",53925],
  ["shape","far",50,"inline-svg","br11",16129],
  ["shape","far",50,"inline-svg","gzip9",82430],
  ["shape","adjacent",10,"mini-uri-img","br11",4444],
  ["shape","adjacent",10,"mini-uri-img","gzip9",5846],
  ["shape","adjacent",100,"mini-uri-img","br11",22756],
  ["shape","adjacent",100,"mini-uri-img","gzip9",37588],
  ["shape","spread",10,"mini-uri-img","br11",4732],
  ["shape","spread",10,"mini-uri-img","gzip9",8431],
  ["shape","spread",100,"mini-uri-img","br11",26336],
  ["shape","spread",100,"mini-uri-img","gzip9",75897],
  ["shape","far",50,"mini-uri-img","br11",15629],
  ["shape","far",50,"mini-uri-img","gzip9",109680],
  ["shape","adjacent",10,"hoisted","br11",3714],
  ["shape","adjacent",10,"hoisted","gzip9",4771],
  ["shape","adjacent",100,"hoisted","br11",21859],
  ["shape","adjacent",100,"hoisted","gzip9",33881],
  ["shape","spread",10,"hoisted","br11",3860],
  ["shape","spread",10,"hoisted","gzip9",5622],
  ["shape","spread",100,"hoisted","br11",24112],
  ["shape","spread",100,"hoisted","gzip9",45367],
  ["shape","far",50,"hoisted","br11",13462],
  ["shape","far",50,"hoisted","gzip9",43177],
  ["shape","adjacent",10,"external-sprite","br11",3112],
  ["shape","adjacent",10,"external-sprite","gzip9",4107],
  ["shape","adjacent",100,"external-sprite","br11",21638],
  ["shape","adjacent",100,"external-sprite","gzip9",34152],
  ["shape","spread",10,"external-sprite","br11",3372],
  ["shape","spread",10,"external-sprite","gzip9",4897],
  ["shape","spread",100,"external-sprite","br11",23698],
  ["shape","spread",100,"external-sprite","gzip9",45035],
  ["shape","far",50,"external-sprite","br11",13048],
  ["shape","far",50,"external-sprite","gzip9",43094],
  ["shape","adjacent",10,"external-sprite+asset","br11",3722],
  ["shape","adjacent",10,"external-sprite+asset","gzip9",4759],
  ["shape","adjacent",100,"external-sprite+asset","br11",22248],
  ["shape","adjacent",100,"external-sprite+asset","gzip9",34804],
  ["shape","spread",10,"external-sprite+asset","br11",3982],
  ["shape","spread",10,"external-sprite+asset","gzip9",5549],
  ["shape","spread",100,"external-sprite+asset","br11",24308],
  ["shape","spread",100,"external-sprite+asset","gzip9",45687],
  ["shape","far",50,"external-sprite+asset","br11",13658],
  ["shape","far",50,"external-sprite+asset","gzip9",43746],
  ["shape-svgo","adjacent",100,"inline-svg","br11",19813],
  ["shape-svgo","adjacent",100,"inline-svg","gzip9",32256],
  ["pixels-raw","adjacent",100,"inline-svg","br11",21714],
  ["pixels-raw","adjacent",100,"inline-svg","gzip9",36830],
  ["pixels-raw","spread",100,"inline-svg","br11",23968],
  ["pixels-raw","spread",100,"inline-svg","gzip9",56014],
  ["pixels-raw","adjacent",100,"mini-uri-img","br11",23243],
  ["pixels-raw","adjacent",100,"mini-uri-img","gzip9",45372],
  ["pixels-raw","spread",100,"mini-uri-img","br11",26380],
  ["pixels-raw","spread",100,"mini-uri-img","gzip9",56349]],
"pages":[
  ["primitive","adjacent",10,"inline-svg","br11",3248],
  ["primitive","adjacent",10,"inline-svg","gzip9",4006],
  ["primitive","adjacent",100,"inline-svg","br11",22682],
  ["primitive","adjacent",100,"inline-svg","gzip9",26843],
  ["primitive","spread",10,"inline-svg","br11",14472],
  ["primitive","spread",10,"inline-svg","gzip9",16957],
  ["primitive","spread",100,"inline-svg","br11",120003],
  ["primitive","spread",100,"inline-svg","gzip9",152745],
  ["primitive","far",50,"inline-svg","br11",383612],
  ["primitive","far",50,"inline-svg","gzip9",513581],
  ["primitive","adjacent",10,"mini-uri-img","br11",3340],
  ["primitive","adjacent",10,"mini-uri-img","gzip9",4137],
  ["primitive","adjacent",100,"mini-uri-img","br11",22968],
  ["primitive","adjacent",100,"mini-uri-img","gzip9",27500],
  ["primitive","spread",10,"mini-uri-img","br11",14571],
  ["primitive","spread",10,"mini-uri-img","gzip9",17133],
  ["primitive","spread",100,"mini-uri-img","br11",120420],
  ["primitive","spread",100,"mini-uri-img","gzip9",153797],
  ["primitive","far",50,"mini-uri-img","br11",383459],
  ["primitive","far",50,"mini-uri-img","gzip9",518119],
  ["primitive","adjacent",10,"group-previews","br11",3402],
  ["primitive","adjacent",10,"group-previews","gzip9",4233],
  ["primitive","adjacent",100,"group-previews","br11",22903],
  ["primitive","adjacent",100,"group-previews","gzip9",27369],
  ["primitive","spread",10,"group-previews","br11",14540],
  ["primitive","spread",10,"group-previews","gzip9",17005],
  ["primitive","spread",100,"group-previews","br11",119214],
  ["primitive","spread",100,"group-previews","gzip9",146503],
  ["primitive","far",50,"group-previews","br11",382773],
  ["primitive","far",50,"group-previews","gzip9",500409],
  ["primitive-q16","adjacent",10,"inline-svg","br11",3078],
  ["primitive-q16","adjacent",10,"inline-svg","gzip9",3856],
  ["primitive-q16","adjacent",100,"inline-svg","br11",21036],
  ["primitive-q16","adjacent",100,"inline-svg","gzip9",24999],
  ["primitive-q16","spread",10,"inline-svg","br11",14302],
  ["primitive-q16","spread",10,"inline-svg","gzip9",16772],
  ["primitive-q16","spread",100,"inline-svg","br11",118358],
  ["primitive-q16","spread",100,"inline-svg","gzip9",150695],
  ["primitive-q16","far",50,"inline-svg","br11",382501],
  ["primitive-q16","far",50,"inline-svg","gzip9",512372],
  ["primitive-q16","adjacent",10,"group-previews","br11",3231],
  ["primitive-q16","adjacent",10,"group-previews","gzip9",4080],
  ["primitive-q16","adjacent",100,"group-previews","br11",21295],
  ["primitive-q16","adjacent",100,"group-previews","gzip9",25730],
  ["primitive-q16","spread",10,"group-previews","br11",14357],
  ["primitive-q16","spread",10,"group-previews","gzip9",16828],
  ["primitive-q16","spread",100,"group-previews","br11",117656],
  ["primitive-q16","spread",100,"group-previews","gzip9",144982],
  ["primitive-q16","far",50,"group-previews","br11",382101],
  ["primitive-q16","far",50,"group-previews","gzip9",499512],
  ["pixels-q16","spread",100,"group-previews","br11",117673],
  ["pixels-q16","spread",100,"group-previews","gzip9",152457],
  ["pixels","spread",100,"inline-svg","br11",126846],
  ["pixels","spread",100,"inline-svg","gzip9",183277]],
"comparisons":[
  ["primitive-q16","group-previews","adjacent","primitive","br11",["inline-svg"],9,10],
  ["primitive-q16","group-previews","adjacent","primitive","gzip9",["inline-svg"],17,50],
  ["primitive-q16","group-previews","adjacent","primitive-q16","br11",["inline-svg"],null,null],
  ["primitive-q16","group-previews","adjacent","primitive-q16","gzip9",["inline-svg"],null,null],
  ["primitive-q16","group-previews","spread","primitive","br11",["inline-svg"],5,10],
  ["primitive-q16","group-previews","spread","primitive","gzip9",["inline-svg"],6,10],
  ["primitive-q16","group-previews","spread","primitive-q16","br11",["inline-svg"],21,50],
  ["primitive-q16","group-previews","spread","primitive-q16","gzip9",["inline-svg"],12,50],
  ["primitive-q16","group-previews","far","primitive","br11",["inline-svg","mini-uri-img"],6,10],
  ["primitive-q16","group-previews","far","primitive","gzip9",["inline-svg"],2,10],
  ["primitive-q16","group-previews","far","primitive-q16","br11",["inline-svg"],18,50],
  ["primitive-q16","group-previews","far","primitive-q16","gzip9",["inline-svg"],2,10],
  ["triangle-q16","group-previews","adjacent","triangle","br11",["inline-svg"],2,10],
  ["triangle-q16","group-previews","adjacent","triangle","gzip9",["inline-svg"],2,10],
  ["triangle-q16","group-previews","adjacent","triangle-q16","br11",["inline-svg"],null,null],
  ["triangle-q16","group-previews","adjacent","triangle-q16","gzip9",["inline-svg"],null,null],
  ["triangle-q16","group-previews","spread","triangle","br11",["inline-svg"],2,10],
  ["triangle-q16","group-previews","spread","triangle","gzip9",["inline-svg"],2,10],
  ["triangle-q16","group-previews","spread","triangle-q16","br11",["inline-svg"],17,50],
  ["triangle-q16","group-previews","spread","triangle-q16","gzip9",["inline-svg"],11,50],
  ["triangle-q16","group-previews","far","triangle","br11",["inline-svg"],2,10],
  ["triangle-q16","group-previews","far","triangle","gzip9",["inline-svg"],2,10],
  ["triangle-q16","group-previews","far","triangle-q16","br11",["inline-svg","mini-uri-img"],14,50],
  ["triangle-q16","group-previews","far","triangle-q16","gzip9",["inline-svg"],2,10],
  ["pixels-q16","group-previews","adjacent","pixels","br11",["inline-svg"],2,10],
  ["pixels-q16","group-previews","adjacent","pixels","gzip9",["inline-svg"],2,10],
  ["pixels-q16","group-previews","adjacent","pixels-q16","br11",["inline-svg"],32,50],
  ["pixels-q16","group-previews","adjacent","pixels-q16","gzip9",["inline-svg"],null,null],
  ["pixels-q16","group-previews","spread","pixels","br11",["inline-svg"],2,10],
  ["pixels-q16","group-previews","spread","pixels","gzip9",["inline-svg"],1,1],
  ["pixels-q16","group-previews","spread","pixels-q16","br11",["inline-svg"],11,50],
  ["pixels-q16","group-previews","spread","pixels-q16","gzip9",["inline-svg"],10,10],
  ["pixels-q16","group-previews","far","pixels","br11",["inline-svg"],2,10],
  ["pixels-q16","group-previews","far","pixels","gzip9",["inline-svg"],1,1],
  ["pixels-q16","group-previews","far","pixels-q16","br11",["inline-svg"],8,10],
  ["pixels-q16","group-previews","far","pixels-q16","gzip9",["inline-svg"],3,10],
  ["primitive-q16","inline-svg","adjacent","primitive","br11",["inline-svg"],1,1],
  ["primitive-q16","inline-svg","adjacent","primitive","gzip9",["inline-svg"],1,1],
  ["primitive-q16","inline-svg","spread","primitive","br11",["inline-svg"],1,1],
  ["primitive-q16","inline-svg","spread","primitive","gzip9",["inline-svg"],1,1],
  ["primitive-q16","inline-svg","far","primitive","br11",["inline-svg","mini-uri-img"],1,1],
  ["primitive-q16","inline-svg","far","primitive","gzip9",["inline-svg"],1,1]],
"breakEvens":[
  ["primitive","spread","group-previews","br11",20,50],
  ["primitive","spread","group-previews","gzip9",11,50],
  ["primitive","far","group-previews","br11",16,50],
  ["primitive","far","group-previews","gzip9",2,10],
  ["primitive","adjacent","js-decoder","br11",null,null],
  ["primitive","adjacent","js-decoder","gzip9",67,100],
  ["primitive","spread","js-decoder","br11",74,100],
  ["primitive","spread","js-decoder","gzip9",51,100],
  ["primitive","far","js-decoder","br11",40,50],
  ["primitive","far","js-decoder","gzip9",16,50],
  ["pixels","spread","group-previews","br11",11,50],
  ["pixels","spread","group-previews","gzip9",10,10],
  ["blurhash","spread","group-previews","br11",5,10],
  ["blurhash","spread","group-previews","gzip9",7,10],
  ["shape","adjacent","external-sprite","br11",1,1],
  ["shape","adjacent","external-sprite","gzip9",1,1],
  ["shape","adjacent","external-sprite+asset","br11",4,10],
  ["shape","adjacent","external-sprite+asset","gzip9",2,10],
  ["shape","adjacent","hoisted","br11",2,10],
  ["shape","adjacent","hoisted","gzip9",2,10],
  ["primitive-q16","spread","group-previews","br11",21,50],
  ["primitive-q16","spread","group-previews","gzip9",12,50]]}
```
<!-- report-numbers:end -->
