# `sqip-plugin-shapes`

> SQIP plugin to create shape-based SVG placeholders

Places a small number of shapes so that they resemble the source image, in plain TypeScript on top of sharp (no external binaries). Each shape is fitted to a blob of the remaining error (mean and covariance of the residual), refined by hill climbing, and gets its colour and opacity in closed form. The `balanced` and `best` settings then re-optimise every shape against all others. Output is deterministic for the same input, options and seed.

## Installation

```bash
npm install sqip sqip-plugin-shapes
```

## Options

| Option           | Default    | Description                                                                                                                           |
| ---------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `numberOfShapes` | `8`        | Number of shapes, plus the background rect. Fewer may be drawn if a shape would not improve the result.               |
| `shape`          | `combo`    | `combo` (triangles, rects and rotated ellipses), `triangle`, `rect`, `ellipse`, `rotatedellipse`, `polygon` (4 vertices) or `custom` |
| `path`           | `''`       | SVG path data for `shape: 'custom'`, drawn in a unit box (0..1). M, L, H, V, C, S, Q, T and Z (absolute and relative); no arcs.        |
| `alpha`          | `0`        | `0` picks the opacity per shape, `1`–`255` uses one fixed opacity for all shapes                                                       |
| `background`     | `auto`     | `auto` (mean image colour), a palette colour name (e.g. `Muted`) or hex; `#rrggbb00` draws no background rect                         |
| `quality`        | `balanced` | `fast`, `balanced` or `best` (slower, closer to the source)                                                                           |
| `seed`           | `1`        | Seed of the search; change it for a different result                                                                                  |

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
        path: 'M.5 0 1 1 0 1z'
      }
    },
    'svgo',
    'data-uri'
  ]
})
```
