# `sqip-plugin-shapes`

> SQIP plugin to create shape-based SVG placeholders

Places a small number of shapes so that they resemble the source image, in plain TypeScript on top of sharp (no external binaries). Each shape is fitted to a blob of the remaining error (mean and covariance of the residual), refined by hill climbing, and gets its colour and opacity in closed form. The `balanced` and `best` settings then re-optimise every shape against all others. Output is deterministic for the same input, options and seed.

## Installation

```bash
npm install sqip sqip-plugin-shapes
```

## Options

| Option            | Default    | Description                                                                                                                                                                                                                                               |
| ----------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `numberOfShapes`  | `8`        | Number of shapes, plus the background rect. Fewer may be drawn if a shape would not improve the result.                                                                                                                                                   |
| `shape`           | `combo`    | `combo` (triangles, rects and rotated ellipses), `triangle`, `rect`, `ellipse`, `rotatedellipse`, `polygon` (4 vertices) or `custom`                                                                                                                      |
| `path`            | `''`       | Your shape for `shape: 'custom'`: a path to an `.svg` file, SVG markup or raw SVG path data. It is stretched to fit, so any size works.                                                                                                                   |
| `keepProportions` | `false`    | `true` never stretches a custom shape, so a logo stays recognisable. The preview can be a bit less close to the image.                                                                                                                                    |
| `compact`         | `false`    | `true` for the smallest web previews: only opaque ellipses, picked so that they need little text. About a quarter smaller with blur, but it looks different: rounder, without corners. Another `shape` than `combo` and an `alpha` above `0` still apply. |
| `alpha`           | `0`        | `0` picks the opacity per shape, `1`–`255` uses one fixed opacity for all shapes                                                                                                                                                                          |
| `background`      | `auto`     | `auto` (mean image colour), a palette colour name (e.g. `Muted`) or hex; `#rrggbb00` draws no background rect. A transparent color still counts as the color behind the image, so pick one the image does not contain.                                    |
| `quality`         | `balanced` | `fast`, `balanced` or `best` (slower, closer to the source)                                                                                                                                                                                               |
| `seed`            | `1`        | Seed of the search; change it for a different result                                                                                                                                                                                                      |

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
| primitive         |     0.4679 |     42.84 |       979 |           1050 |             396 |           9.0 |
| triangle          |     0.3000 |     73.63 |       149 |           1219 |             450 |           8.0 |
| pixels            |     0.3788 |     45.02 |       111 |            625 |             240 |           7.6 |
| potrace           |     0.6090 |     82.81 |       156 |          20072 |            6403 |           1.0 |
| shapes            | **0.5344** | **32.98** |       243 |            739 |             365 |           9.0 |
| shapes (`best`)\* | **0.5522** | **32.14** |       449 |            761 |             376 |           9.0 |

\* separate run of primitive and shapes only (`--shapes-quality best`); primitive scored 0.4709 / 42.60 / 997 ms there.

### N = 16

| Generator |  Mean SSIM | Mean RMSE | Median ms | Mean raw bytes | Mean gzip bytes | Mean elements |
| --------- | ---------: | --------: | --------: | -------------: | --------------: | ------------: |
| primitive |     0.5353 |     37.76 |      1454 |           1883 |             581 |          17.0 |
| triangle  |     0.3026 |     68.51 |       145 |           2143 |             609 |          16.0 |
| pixels    |     0.4071 |     42.96 |       107 |            954 |             299 |          13.0 |
| potrace   |     0.6090 |     82.81 |       158 |          20072 |            6403 |           1.0 |
| shapes    | **0.6053** | **28.21** |       367 |           1314 |             512 |          17.0 |

### Without the transparent PNG (13 images), SSIM / RMSE

The aggregate above is flattered by `transparent-background.png`: the judge flattens the original on white, while primitive and shapes paint transparent areas with their background colour (primitive 0.05 SSIM, shapes 0.61–0.65). Neither is wrong for a placeholder, so here is the comparison without it:

| Generator       | N = 8          | N = 16         |
| --------------- | -------------- | -------------- |
| primitive       | 0.5005 / 31.18 | 0.5730 / 25.31 |
| shapes          | 0.5288 / 28.93 | 0.6016 / 23.80 |
| shapes (`best`) | 0.5471 / 27.98 | –              |
| potrace         | 0.5961 / 87.66 | 0.5961 / 87.66 |

### Where shapes loses

- **N = 8 (`balanced`)**: lower SSIM than primitive on `eric-marty` (0.457 vs 0.479); a tie on the fixture `beach.jpg`.
- **N = 16**: behind on `eric-marty` (0.513 vs 0.528) and `ian-dooley` (0.919 vs 0.928), with an RMSE up to 0.7 higher.
- **N = 8 `best`**: `eric-marty` (0.481 vs 0.485).
- **Elements are not reduced**: N shapes plus a background, like primitive. The savings are bytes (integer coordinates in a small `viewBox`, short colours, a shared opacity group) and time.
- **Potrace** has the highest SSIM, but it is a monochrome trace: its RMSE is 2–3× worse and its SVGs are ~20 kB (27× larger).
- **Presets**: `fast` (single ad-hoc run, N=8, not in the tables) scored 0.4969 SSIM on the 13 images, about the same as primitive's 0.5005 — at about half the time of `balanced`; `best` costs about twice the time of `balanced` for +0.02 SSIM. Different seeds move the mean SSIM by about ±0.002.

### Reproduce

```sh
npm run build
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 8
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 16
node scripts/benchmark/benchmark.mjs --reps 3 --shapes 8 --generators primitive,shapes --shapes-quality best
```
