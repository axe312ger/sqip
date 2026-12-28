# `sqip-plugin-shapes`

> SQIP plugin to create shape-based SVG placeholders

Places a small number of shapes so that they resemble the source image, in plain TypeScript on top of sharp (no external binaries). Each shape is fitted to a blob of the remaining error (mean and covariance of the residual), refined by hill climbing, and gets its colour and opacity in closed form. The `balanced` and `best` settings then re-optimise every shape against all others. Output is deterministic for the same input, options and seed.

## Installation

```bash
npm install sqip sqip-plugin-shapes
```

## Options

| Option            | Default    | Description                                                                                                                                                                                                                               |
| ----------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `numberOfShapes`  | `8`        | Number of shapes, plus the background rect. Fewer may be drawn if a shape would not improve the result.                                                                                                                                   |
| `shape`           | `combo`    | `combo` (triangles, rects and rotated ellipses), `triangle`, `rect`, `ellipse`, `rotatedellipse`, `polygon` (4 vertices) or `custom`                                                                                                      |
| `path`            | `''`       | Your shape for `shape: 'custom'`: a path to an `.svg` file, SVG markup or raw SVG path data. It is stretched to fit, so any size works.                                                                                                   |
| `keepProportions` | `false`    | `true` never stretches a custom shape, so a logo stays recognisable. The preview can be a bit less close to the image.                                                                                                                    |
| `compact`         | `false`    | `true` for the smallest web previews: only opaque ellipses, picked so that they need little text. More than a third smaller with blur, but it looks different: rounder, without corners. `shape` and `alpha` still win when you set them. |
| `alpha`           | `0`        | `0` picks the opacity per shape, `1`–`255` uses one fixed opacity for all shapes                                                                                                                                                          |
| `background`      | `auto`     | `auto` (mean image colour), a palette colour name (e.g. `Muted`) or hex; `#rrggbb00` draws no background rect. A transparent color still counts as the color behind the image, so pick one the image does not contain.                    |
| `quality`         | `balanced` | `fast`, `balanced` or `best` (slower, closer to the source)                                                                                                                                                                               |
| `seed`            | `1`        | Seed of the search; change it for a different result                                                                                                                                                                                      |

Transparent input is flattened onto the background colour.

```js
import { sqip } from 'sqip'

const { content } = await sqip({
  input: 'image.jpg',
  plugins: [
    {
      name: 'shapes',
      options: {
        numberOfShapes: 12,
        shape: 'custom',
        path: './osi-solid.svg'
      }
    },
    'svgo',
    'data-uri'
  ]
})
```

## Presets

| `quality`  | Search                                                                        | Typical time (300 px input, N=8) |
| ---------- | ----------------------------------------------------------------------------- | -------------------------------- |
| `fast`     | 32 → 64 → 128 px coarse-to-fine, no polish                                    | ~0.1 s                           |
| `balanced` | 64 px working image, moment-fit plus error-guided candidates, 3 polish rounds | ~0.25 s                          |
| `best`     | as `balanced` on a 128 px working image                                       | ~0.45 s                          |

The SVG uses the working image as its `viewBox` with integer coordinates, so `best` costs a few bytes more per shape.

## Benchmark

Measured with [`scripts/benchmark`](../../scripts/benchmark/README.md) against the other generators. Beating them is the aim, not a given — the results below include where shapes loses.

**Method.** 14 images (`demo/public/original` and `__tests__/fixtures`), each fed through the full `sqip` pipeline with an input long side of about 300 px and one generator plugin; times include that whole pipeline for every generator (primitive also spawns its Go binary). Every SVG is rendered with sharp, flattened on white and compared with the original at 128 px on the longer side: RGB RMSE (lower is better) and mean luminance SSIM over non-overlapping 8×8 windows (higher is better). Size is raw and gzip (level 9) SVG bytes before svgo; elements count drawn shapes and `<use>` references. 3 repetitions with the generator order rotated per repetition; per image the median time and mean metrics, aggregated as median of times and mean of metrics. Budgets: `numberOfPrimitives` = `numberOfShapes` = N, triangle and pixels mapped to a comparable count, potrace has no budget. Shapes ran with default options (`balanced`) unless noted. The machine was loaded by other work while measuring, so times are only comparable within one run.

### N = 8

| Generator         |  Mean SSIM | Mean RMSE | Median ms | Mean raw bytes | Mean gzip bytes | Mean elements |
| ----------------- | ---------: | --------: | --------: | -------------: | --------------: | ------------: |
| primitive         |     0.4739 |     42.65 |      1200 |           1347 |             515 |           9.0 |
| triangle          |     0.2912 |     74.91 |       133 |           1217 |             449 |           8.0 |
| pixels            |     0.3628 |     48.46 |       129 |            702 |             249 |           7.6 |
| potrace           |     0.6122 |     82.80 |       159 |          35653 |           14494 |           1.0 |
| shapes            | **0.5344** | **32.98** |       238 |            739 |             365 |           9.0 |
| shapes (`best`)\* | **0.5522** | **32.14** |       445 |            761 |             376 |           9.0 |

\* separate run of primitive and shapes only (`--shapes-quality best`); primitive scored 0.4748 / 42.70 / 1032 ms there.

### N = 16

| Generator |  Mean SSIM | Mean RMSE | Median ms | Mean raw bytes | Mean gzip bytes | Mean elements |
| --------- | ---------: | --------: | --------: | -------------: | --------------: | ------------: |
| primitive |     0.5400 |     37.62 |      1488 |           2485 |             782 |          17.0 |
| triangle  |     0.3016 |     70.12 |       140 |           2143 |             608 |          16.0 |
| pixels    |     0.3941 |     45.17 |       124 |           1060 |             310 |          12.9 |
| potrace   |     0.6122 |     82.80 |       157 |          35653 |           14494 |           1.0 |
| shapes    | **0.6053** | **28.21** |       323 |           1314 |             512 |          17.0 |

### Without the transparent PNG (13 images), SSIM / RMSE

The aggregate above is flattered by `transparent-background.png`: the judge flattens the original on white, while primitive and shapes paint transparent areas with their background colour (primitive 0.05 SSIM, shapes 0.61–0.65). Neither is wrong for a placeholder, so here is the comparison without it:

| Generator       | N = 8          | N = 16         |
| --------------- | -------------- | -------------- |
| primitive       | 0.5063 / 31.10 | 0.5775 / 25.24 |
| shapes          | 0.5288 / 28.93 | 0.6016 / 23.80 |
| shapes (`best`) | 0.5471 / 27.98 | –              |
| potrace         | 0.5997 / 87.64 | 0.5997 / 87.64 |

### Where shapes loses

- **N = 8 (`balanced`)**: lower SSIM than primitive on `anthony-esau` (0.435 vs 0.445) and `eric-marty` (0.457 vs 0.485); slightly higher RMSE on the demo `beach.jpg` (23.56 vs 23.39) while its SSIM is higher. Fixture `beach.jpg` ties on SSIM.
- **N = 16**: within ±0.005 SSIM of primitive, but behind, on `anthony-esau`, `eric-marty` and `ian-dooley` (0.919 vs 0.922, RMSE 10.5 vs 9.9); higher RMSE on fixture `beach.jpg` (18.6 vs 18.3).
- **N = 8 `best`**: `anthony-esau` (0.435 vs 0.453) and `eric-marty` (0.481 vs 0.482).
- **Elements are not reduced**: N shapes plus a background, like primitive. The savings are bytes (integer coordinates in a small `viewBox`, short colours, a shared opacity group) and time.
- **Potrace** has the highest SSIM, but it is a monochrome trace: its RMSE is 2–3× worse and its SVGs are ~35 kB (50× larger).
- **Presets**: `fast` (single ad-hoc run, N=8, not in the tables) scored 0.4969 SSIM on the 13 images, slightly below primitive's 0.5063 — at about half the time of `balanced`; `best` costs about twice the time of `balanced` for +0.02 SSIM. Different seeds move the mean SSIM by about ±0.002.

### Reproduce

```sh
npm run build
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 8
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 16
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 8 --generators primitive,shapes --shapes-quality best
```
