# `sqip-plugin-shape`

> SQIP plugin to replace generated shapes with a custom SVG shape

Runs after a shape generating plugin like [pixels](../sqip-plugin-pixels#readme), [primitive](../sqip-plugin-primitive#readme) or [triangle](../sqip-plugin-triangle#readme) and replaces every shape they created with one shape of your choice: a heart, a star, your logo. Each replacement keeps the bounding box (size and position), color and opacity of the shape it replaces. The shape is added once as a `<symbol>` and referenced with `<use>`, so the output stays small.

## Installation

```bash
npm install sqip sqip-plugin-shape
```

## Options

| Option   | Type   | Default    | CLI Flag         | Description                                                                                         |
| -------- | ------ | ---------- | ---------------- | --------------------------------------------------------------------------------------------------- |
| `shape`  | String | `'circle'` | `--shape-shape`  | A preset name, inline SVG markup, a path to an `.svg` file or raw SVG path data (starting with `M`) |
| `rotate` | Number | `0`        | `--shape-rotate` | Rotates every replacement around its own center [degrees]                                           |
| `scale`  | Number | `1`        | `--shape-scale`  | Scales every replacement around its own center                                                      |

### Presets

`circle`, `square`, `triangle`, `heart`, `star`

## Usage

### Node API

```js
import { sqip } from 'sqip'

// Hearts instead of pixels
const result = await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'sqip-plugin-pixels', options: { pixels: 12 } },
    { name: 'sqip-plugin-shape', options: { shape: 'heart', scale: 1.2 } },
    'sqip-plugin-svgo',
    'sqip-plugin-data-uri'
  ]
})

// Your own shape, rotated
const logo = await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'sqip-plugin-primitive', options: { mode: 3 } },
    { name: 'sqip-plugin-shape', options: { shape: './logo.svg', rotate: 15 } },
    'sqip-plugin-svgo'
  ]
})
```

### CLI

```bash
# Stars instead of triangles
sqip -i photo.jpg -p triangle -p shape -p svgo --shape-shape star

# Raw path data, rotated and shrunk
sqip -i photo.jpg -p pixels -p shape --shape-shape "M0 0L10 0L5 8z" --shape-rotate 45 --shape-scale 0.8
```

## What gets replaced

- Every `rect`, `ellipse`, `circle` and `polygon`, plus every `path` with a fill.
- Replacements stay in the same parent group, so transforms of the generator (like primitive's rotated shapes) are kept. The element's own `transform`, `fill`, `fill-opacity`, `opacity` and stroke attributes are copied over.

Left untouched:

- Backgrounds with a `100%` width or height, like primitive's background `rect`.
- Stroke-only paths (`fill="none"`), like primitive's bezier mode 6.
- Anything inside `<defs>`.

Strokes (triangle outlines its shapes with the fill color to hide seams) use `vector-effect="non-scaling-stroke"`, so they keep their width when the shape is stretched to fit a bounding box.

## Security

The `shape` option is treated as untrusted input. It is parsed and rebuilt from scratch:

- Only `path`, `polygon`, `polyline`, `rect`, `circle` and `ellipse` are kept, with geometry attributes only (`d`, `points`, `x`, `y`, `width`, `height`, `cx`, `cy`, `r`, `rx`, `ry`, `transform`), each checked against a strict pattern.
- Fill, stroke, styles, classes, ids and all other elements are dropped. Transforms of dropped groups are folded into the kept geometry.
- `<script>`, `<foreignObject>`, event handler attributes (`on*`) and external `href` references reject the shape with an error, as do empty input, unparsable markup and input without geometry.

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
