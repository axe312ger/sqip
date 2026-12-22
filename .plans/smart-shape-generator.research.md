# Research: placement approaches for `sqip-plugin-shapes`

Task 3 of lane `bau/smart-shape-generator` (base 28bc630). Code: `.plans/experiments/` (committed; judge = `scripts/benchmark/metrics.ts`, run e.g. `node .plans/experiments/run.mjs --N 8 --reps 1 --approaches A64,B64,C64 --images beach.jpg`):
`lib.mjs` (rasterizer, closed-form eval, approaches, SVG serializer), `run.mjs` (harness), `tune.mjs`, `custom.mjs`. Plain JS, integer params, no deps beyond sharp; ports to TS directly. Raw results: `main{8,16}.json`, `pol{8,16}.json`, `prim{8,16}.json`.

## Setup (all approaches share it)
- Judge: `scripts/benchmark/metrics.ts` (rasterize/rmse/ssim/svgMetrics), SVG rendered by sharp, scored at 128 px longer side against the original, flattened on white — same as `benchmark.mjs`. 14 images (11 demo + 3 fixtures incl. CMYK and the transparent PNG). N = 8 and 16 shapes (+ background rect = 9/17 elements).
- Working image: sharp resize to 32/64/128 px longer side, RGB floats. Canvas starts as mean colour of the image (background).
- Shapes: triangle, rect (rotated), ellipse (rotated); optional polygon (custom unit-box path). All params are integers at working resolution, so the SVG is exactly what was optimised (`viewBox="0 0 w h"`, integer coordinates; rect/polygon corners rounded before rasterisation).
- Software scanline rasterizer (pixel-centre sampling, even-odd polygon fill, analytic rotated-ellipse spans).
- Closed-form colour per candidate: one pass over covered pixels collects sums of D=T−C, C, D², D·C, C² per channel; for any alpha `a`, R=T−(1−a)C, optimal c = clamp(round(ΣR/(a·n))) and the new error follows in closed form, so the error delta only touches covered pixels and **auto-alpha costs ~nothing** (alpha tried from {0.3,0.5,0.8,1} in one pass).
- Seeded PRNG: mulberry32, seed = hash(image path)+N. Deterministic output; timing = median over 3 reps (primitive 2 reps), approach order rotated per rep, machine loaded.
- Time = generate+serialize only (decode/resize excluded; not tiny: ≈10–30 ms). Primitive time is the real `sqip` pipeline incl. spawning the Go binary (`/Users/bene/go/bin/primitive`) — not strictly like-for-like, but is what users pay.
- Reference: real primitive plugin (`numberOfPrimitives: N`, same harness run, alpha 128).

## Approaches
- **A** random candidates (K=300, uniform position, log-uniform size) → hill climb best (mutate one param, age 100). Primitive-style, same harness.
- **B** error-guided seeding: candidate centre sampled from the cumulative residual-error map (K=150), log-uniform size → hill climb (age 60).
- **C** moment fit: seed from error CDF (30 seeds), blob = pixels in a window (3 radii: 7/14/28 % of long side) whose residual colour points the same way as the seed residual, 3 mean-shift iterations, weighted mean/covariance → ellipse (radii 2σ), rect (√3σ), triangle (equilateral scaled by σ·√8, 4 orientations) → best by delta → hill climb (age 60).
- **D** coarse-to-fine: A search at 32 px (age 80), then scale up (×2 / ×4) and climb only briefly (age 20 at 64; 20+10 for 32→64→128). **BD**, **CD** = B or C at the coarse level.
- **BC** = B and C candidate pools together.
- **+a** auto-alpha; **+p** polish pass: 3 rounds, each shape in turn removed, canvas re-rendered without it, shape re-optimised as top layer (climb from itself and from a fresh C search, keep better), re-appended. `o` = opaque only (alpha 1).
Suffix 64/128 = working resolution.

## Results — mean over all 14 images (fixed alpha 0.5 unless noted)
Primitive's mean is dragged by the transparent PNG (see "Caveats"): SSIM 0.056 / RMSE high there vs ≥0.5 for shapes flattened on white. The second table excludes it.

### N = 8
| approach | SSIM | RMSE | median ms | raw B | gzip B | elements |
|---|--:|--:|--:|--:|--:|--:|
| **primitive (real)** | 0.4718 | 42.64 | 1362 | 1395 | 518 | 9 |
| A64 | 0.5104 | 31.26 | 7 | 663 | 354 | 9 |
| A128 | 0.5103 | 31.27 | 25 | 688 | 363 | 9 |
| B64 | 0.5054 | 31.77 | 4 | 654 | 352 | 9 |
| B128 | 0.5058 | 31.25 | 13 | 673 | 364 | 9 |
| C64 | 0.5197 | 30.82 | 19 | 613 | 335 | 9 |
| C128 | 0.5361 | 29.94 | 60 | 654 | 355 | 9 |
| BC64 | 0.5108 | 30.92 | 19 | 631 | 343 | 9 |
| D64 (A, 32→64) | 0.4953 | 32.05 | 3 | 661 | 355 | 9 |
| D128 (A, 32→128) | 0.4973 | 31.93 | 6 | 676 | 364 | 9 |
| BD64 | 0.4915 | 32.14 | 2 | 682 | 352 | 9 |
| BD128 (32→64→128) | 0.4952 | 31.92 | 3 | 706 | 367 | 9 |
| CD64 | 0.5019 | 31.40 | 8 | 615 | 338 | 9 |
| CD128 (32→64→128) | 0.5188 | 30.94 | 10 | 635 | 349 | 9 |
| C64 + auto-alpha | 0.5298 | 29.41 | 20 | 721 | 350 | 9 |
| C64 + a + polish | 0.5449 | 28.15 | 93 | 703 | 350 | 9 |
| BC64 + a + polish | 0.5489 | 28.07 | 96 | 735 | 347 | 9 |
| CD64 + a + polish | 0.5410 | 28.11 | 81 | 711 | 345 | 9 |
| C64 opaque + polish | 0.5369 | 28.61 | 87 | 624 | 335 | 9 |
| **C128 + a + polish** | **0.5633** | **27.61** | 288 | 724 | 356 | 9 |

### N = 16
| approach | SSIM | RMSE | median ms | raw B | gzip B | elements |
|---|--:|--:|--:|--:|--:|--:|
| **primitive (real)** | 0.5283 | 37.88 | 2025 | 2428 | 767 | 17 |
| A64 | 0.5537 | 26.79 | 12 | 1148 | 496 | 17 |
| A128 | 0.5686 | 26.06 | 33 | 1167 | 512 | 17 |
| B64 | 0.5501 | 26.68 | 7 | 1158 | 503 | 17 |
| B128 | 0.5748 | 25.66 | 23 | 1196 | 523 | 17 |
| C64 | 0.5727 | 25.70 | 40 | 1069 | 480 | 17 |
| C128 | 0.5929 | 24.83 | 119 | 1077 | 490 | 17 |
| BC64 | 0.5785 | 25.41 | 41 | 1070 | 479 | 17 |
| D64 | 0.5489 | 27.44 | 6 | 1159 | 500 | 17 |
| D128 | 0.5504 | 27.19 | 9 | 1166 | 515 | 17 |
| BD64 | 0.5355 | 27.77 | 4 | 1185 | 505 | 17 |
| BD128 | 0.5505 | 27.39 | 6 | 1170 | 513 | 17 |
| CD64 | 0.5524 | 27.01 | 17 | 1035 | 472 | 16.9 |
| CD128 | 0.5604 | 26.52 | 19 | 1058 | 487 | 16.9 |
| C64 + auto-alpha | 0.5890 | 24.65 | 43 | 1260 | 491 | 17 |
| C64 + a + polish | 0.6064 | 23.66 | 194 | 1284 | 497 | 17 |
| BC64 + a + polish | 0.6166 | 23.11 | 204 | 1272 | 496 | 17 |
| CD64 + a + polish | 0.6071 | 23.32 | 167 | 1273 | 491 | 16.9 |
| C64 opaque + polish | 0.6074 | 23.97 | 172 | 1049 | 478 | 17 |
| **C128 + a + polish** | **0.6316** | **22.52** | 575 | 1284 | 510 | 17 |

### Same, excluding the transparent PNG (13 images) — SSIM / RMSE
| approach | N=8 | N=16 |
|---|--:|--:|
| primitive | 0.5038 / 31.01 | 0.5673 / 25.33 |
| A64 / A128 | 0.4943 / 32.10, 0.4948 / 32.08 | 0.5395 / 27.49, 0.5550 / 26.78 |
| B64 / B128 | 0.4894 / 32.62, 0.4905 / 32.07 | 0.5353 / 27.36, 0.5598 / 26.33 |
| C64 / C128 | 0.5059 / 31.63, 0.5238 / 30.69 | 0.5592 / 26.30, 0.5813 / 25.43 |
| BC64 | 0.4961 / 31.66 | 0.5664 / 26.00 |
| D64 / D128 | 0.4798 / 32.89, 0.4816 / 32.76 | 0.5347 / 28.17, 0.5362 / 27.92 |
| CD64 / CD128 | 0.4871 / 32.20, 0.5041 / 31.76 | 0.5369 / 27.74, 0.5453 / 27.22 |
| C64+a / C64+a+p | 0.5162 / 30.25, 0.5310 / 28.94 | 0.5770 / 25.26, 0.5922 / 24.31 |
| BC64+a+p | 0.5360 / 28.83 | 0.6028 / 23.72 |
| C128+a+p | **0.5494 / 28.43** | **0.6186 / 23.14** |

Per-image: C64+a+p beats primitive on SSIM for 11/14 images (N=8 and N=16), on RMSE for 14/14 (N=8) and 10/14 (N=16); C128+a+p wins SSIM on 14/14 and RMSE on 13/14 (N=8), 14/14 both (N=16).

## Findings
1. **Plain greedy search saturates.** A at K=300/age 100 ≈ A at K=1000/age 300 (SSIM 0.499 vs 0.494 at 64 px; 0.508 vs 0.510 at 128 px). Extra random budget does not help; seeding/placement quality and global re-optimisation do. Without polish, A/B ≈ primitive on 13 non-transparent images (A loses by 0.01 SSIM at N=8): the win over primitive on the unfiltered mean is partly the transparent image.
2. **B (error-guided sampling) ≈ A.** Hill climbing already finds the error blob; B is 1.5–2× cheaper, equal quality. Only useful as the second pool next to C (BC64 +0.005–0.01 over C64 at N=16 after polish, +0.004 at N=8).
3. **C (moment fit) is the best single placement**: +0.01–0.02 SSIM / −1 RMSE over A at equal or lower bytes (fewer-vertex fits; rect/ellipse favoured) and still ~7–60 ms.
4. **D (coarse-to-fine) is the fastest (2–10 ms) but loses 0.01–0.03 SSIM**: at 32 px small residual structure is gone, and the brief fine-climb does not recover it. Good as a "fast mode"; not the default. CD128 (32→64→128) is the best D variant, ≈C64 quality at 10 ms.
5. **Polish pass is the biggest quality lever** (+0.015 SSIM, −1.2 RMSE; needs the *fresh candidate* alt — climbing only from the current params gave +0.000). 3 rounds ≈ 4× the cost of C64 but still 7–10× faster than primitive.
6. **Auto-alpha (closed form) helps**: +0.01 SSIM, −1.4 RMSE, but costs bytes (per-element `fill-opacity`, +100 raw B at N=8) and removes the shared-`<g>` trick. **Opaque only (alpha 1)** gives most of that gain with the *smallest* SVG (N=8: 624 B raw / 335 gzip).
7. **128 px working res** beats 64 px by +0.015–0.025 SSIM (after polish) at 3× time; coordinates cost one more digit (raw +20 B/8 shapes, gzip +6 B). 64→128 gain is real; recommend as the quality setting.
8. Shape-kind ablation (C64, N=8): tri 0.487, rect 0.503, ell 0.514, rect+ell 0.510, mixed tri+rect+ell 0.522. Triangles are smallest bytes (513 B raw), ellipses largest (831 B, transform attr). Mixed set is best.

## SVG compactness (C64 N=8 / N=16 means; SSIM unchanged unless noted)
| variant | raw B N=8 | gzip N=8 | raw N=16 | gzip N=16 |
|---|--:|--:|--:|--:|
| baseline: integer working-res coords, `<path d="M..z">`, shared `<g fill-opacity=".5">`, short hex where lossless, width/height + viewBox | 613 | 335 | 1069 | 480 |
| `<polygon points="x,y …">` instead of path | 647 | 343 | 1138 | 493 |
| no shared `<g>` (per-element `fill-opacity`) | 732 | 333 | 1332 | 482 |
| `viewBox` only, no width/height | 588 | 328 | 1044 | 472 |
| bg rect `100%` instead of w/h | 617 | 338 | 1073 | 482 |
| `#rrggbb` always (no `#rgb`) | 617 | 336 | 1076 | 480 |
| all naive (polygon, no group, long hex) | 771 | 340 | 1408 | 491 |
| colours quantised to 4 bit during search (`#rgb` always) | 610 / SSIM −0.002 | 329 | 1009 / SSIM −0.007 | 448 |
| + polish + auto-alpha, q=4 bit (N=16) | – | – | 1268 / SSIM +0.004 | 465 |
- Small-viewBox integer coordinates are the main saver (vs float 0–300 coords like primitive: primitive 1395 B/9 el at N=8 → ~620 B here, gzip 518 → 335). Remaining wins are small: path tag −35/−70 B raw, `viewBox`-only −25 B, shared group −120/−260 B raw (gzip hides it ~0), 4-bit colour −5 % gzip at ≤0.007 SSIM (noise-level after polish).
- Rect rotation 0 → `<rect>`; otherwise 4 rounded corners as path. Rotated ellipse: `<ellipse … transform="rotate(r cx cy)">`.
- Final bytes vs primitive: N=8 ≈ 0.45–0.51× raw, 0.65–0.68× gzip; N=16 ≈ 0.43–0.53× raw, 0.62–0.67× gzip. Elements identical (N+1) — we do not reduce element count, only bytes/render cost per element (integer coords).

## Custom unit-box path (heart / star, flattened polygon, C64+a+polish, 14 images mean)
| config | N | SSIM | RMSE | ms | raw B (inline path/shape) | raw B (`<defs>`+`<use>`) | gzip B |
|---|--:|--:|--:|--:|--:|--:|--:|
| heart only | 8 | 0.5264 | 29.31 | 88 | 4586 | 1521 | 529 / 521 |
| heart only | 16 | 0.5796 | 24.95 | 157 | 9035 | 2426 | 685 / 648 |
| heart + tri/rect/ell | 8 | 0.5470 | 28.05 | 113 | 1252 | 1085 | 473 / 488 |
| heart + tri/rect/ell | 16 | 0.6113 | 23.52 | 220 | 2190 | 1813 | 678 / 697 |
| star only | 8 | 0.4904 | 31.45 | 62 | 1769 | 1182 | 385 / 402 |
| star only | 16 | 0.5443 | 27.28 | 126 | 3399 | 2100 | 515 / 526 |
| star + tri/rect/ell | 8 | 0.5429 | 28.26 | 97 | 711 | 713 | 350 / 352 |
| star + tri/rect/ell | 16 | 0.6084 | 23.76 | 190 | 1325 | 1333 | 510 / 516 |
- Custom path works with the same machinery (polygon of the path used for the search; params same as rect: centre, half-size, rotation). Mixed with built-ins it matches the built-in-only result (the search picks the custom shape only 12–13 % (heart) / 1 % (star) of the time — a user-forced path needs `only` semantics, which costs SSIM: −0.02 heart, −0.05 star at N=8).
- Inline path per element is expensive (4.5–9 kB for a 40-point heart); put it once in `<defs>` and `<use href>` (raw −65 %); gzip already deduplicates, so gzip gets slightly worse (+0–30 B). `svgMetrics` does not count `<use>` as an element and strips `<defs>`, so element counts for use-based output under-report; the benchmark metric needs `<use>` added if that path is shipped.
- Caveat: we rasterise a flattened polygon (40 pts for heart); a real cubic path would render slightly differently (round curves, not scored here).

## Chosen approach
**C (moment-fit seeding) at 128 px working resolution, + closed-form auto-alpha, + polish pass (3 rounds, fresh C candidate vs climb), optionally BC (add B pool) and a fast preset.** Presets proposed:
- `fast`: CD128 (32→64→128), alpha 0.5 shared `<g>`: ~10–20 ms, SSIM ≈ primitive at 1/100 of the time and ~½ the bytes.
- `default`: C64 + auto-alpha + polish (~100–200 ms): +0.027/+0.025 SSIM over primitive (13 imgs), −2/−1 RMSE, 7–10× faster.
- `best`: C128 + a + polish (~300–600 ms): +0.046/+0.051 SSIM, RMSE −2.6/−2.2, 4–5× faster.
Output: `viewBox` = working res, integer coords, `<path d="Mx y …z">`, `<ellipse>` with `rotate`, shared `<g fill-opacity>` when alpha is fixed (opaque option: smallest bytes), `#rgb` when lossless.
Why: best quality at equal/ lower bytes; deterministic; cheap; no new deps; custom paths drop in as one more kind.

## Where it loses / caveats (honest)
- Beating primitive is **not** free: without polish, A/B (primitive-like) are ≈ primitive or 0.01 worse on 13 images; wins come from moment seeding + polish + closed-form alpha + higher working res.
- Aggregate "beats primitive" is inflated on all-14 mean by the transparent PNG (primitive 0.056 SSIM there since it ignores/flattens differently; we flatten on white). Excluding it, gains are +0.027..+0.046 (N=8), +0.025..+0.051 (N=16).
- aaron-burden (SSIM 0.12 for all) and quino-al: scene is mostly bokeh/flat; ours 0.39 vs primitive 0.25 on quino, ≈ on aaron. beach (demo) primitive 0.640 vs ours 0.617 at N=8 (C64p) – 3 of 14 images still lose at SSIM (anthony, beach, aaron ≈).
- Element count is not reduced vs primitive (N+1 both). Render cost per element is cheaper (integer coords, no `<use>` except custom paths).
- Polish cost grows ~N²; 128 px + polish at N=16 is ≈600 ms. Large N (>64) needs a cheaper polish (bbox-local re-render, not done).
- Hard-edge integer-pixel rasteriser vs sharp's anti-aliased render: small unquantified mismatch; rendered score is what is reported.
- Timing: machine loaded; medians over 3 reps; excludes image decode for shapes, includes it for primitive.
- Transparency policy for the real plugin (preserve alpha vs flatten) is undecided — experiments flatten on white like the judge.
- Not tried: SSIM-direct objective, joint (all-shape) simulated annealing, palette backgrounds (mean only), Voronoi/smart blob extraction beyond moments.

## Rerun from committed harness (audit round 2)
`node .plans/experiments/run.mjs --N 8 --reps 1 --approaches A64,B64,C64 --images beach.jpg` (judge `metrics.ts`) → `.plans/experiments/rerun-beach-n8.md`: C64 0.6613 SSIM / 25.46 RMSE vs A64 0.6226 / 27.32 and B64 0.6002 / 28.66 — same ordering as the full tables above (C > A ≈ B).
