# SQIP generator benchmark

From the repository root:

```sh
npm run build
node scripts/benchmark/benchmark.mjs --smoke
node scripts/benchmark/benchmark.mjs
node scripts/benchmark/benchmark.mjs --images beach.jpg,mona-lisa.jpg \
  --generators primitive,triangle,pixels --shapes 12 --reps 5 --json out.json
```

Defaults: eight shapes, three repetitions, and all raster images in
`demo/public/original` and `__tests__/fixtures`. `--images` accepts filenames,
stems or repo-relative paths; use a path to disambiguate duplicate filenames.
`--smoke` runs one repetition on two images (or up to two filtered images).
`--shapes-quality fast|balanced|best` sets the shapes preset (default: the
plugin default). `shapes` is skipped if it hasn't been built. Primitive and triangle need their
usual vendor binaries. See `benchmark.mjs` for comparable budget mappings;
reported element counts reflect actual output, not the requested budget.

Each timed call uses only the selected generator, with SQIP preprocessing and
an input long side of approximately 300 px. Times include SQIP overhead and
exclude disk reads and metric computation. Generator order rotates each
repetition. Quality compares sRGB renders on white at 128 px on the longer
side: RGB RMSE (lower is better) and mean luminance SSIM over 8×8 windows
(higher is better). Size is SVG bytes before postprocessing, raw and gzip
level 9; elements count drawn shapes and `<use>` references, excluding structural wrappers and shapes in `defs`.

Per-image rows report median time and mean metrics over repetitions. Aggregate
rows take the median of image times and mean of image metrics. Markdown goes
to stdout; optional JSON also includes unrounded per-repetition samples and
plugin options. Primitive output can vary between runs, and timings depend on
machine load. Reuse the metrics via `metrics.ts` (plain TypeScript, run natively by Node ≥ 22.18 type stripping) (`rasterize`, `rmse`, `ssim`,
`svgMetrics`).
