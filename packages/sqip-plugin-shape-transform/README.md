# `sqip-plugin-shape-transform`

> SQIP plugin to replace generated shapes with a custom SVG shape

Runs after a shape generating plugin like [pixels](../sqip-plugin-pixels#readme), [primitive](../sqip-plugin-primitive#readme) or [triangle](../sqip-plugin-triangle#readme) and replaces every shape they created with one shape of your choice: a heart, a star, your logo. Each replacement keeps the bounding box (size and position), color and opacity of the shape it replaces. The shape is added once as a `<symbol>` and referenced with `<use>`, so the output stays small.

## Installation

```bash
npm install sqip sqip-plugin-shape-transform
```

The examples below also use a generator and the CLI:

```bash
npm install sqip-cli sqip-plugin-pixels sqip-plugin-triangle
```

Run it before `sqip-plugin-svgo`, which writes ellipses in a form this plugin cannot measure.

## Options

| Option   | Type   | Default    | CLI Flag                   | Description                                                                                         |
| -------- | ------ | ---------- | -------------------------- | --------------------------------------------------------------------------------------------------- |
| `shape`  | String | `'circle'` | `--shape-transform-shape`  | A preset name, inline SVG markup, a path to an `.svg` file or raw SVG path data (starting with `M`) |
| `rotate` | Number | `0`        | `--shape-transform-rotate` | Rotates every replacement around its own center [degrees]                                           |
| `scale`  | Number | `1`        | `--shape-transform-scale`  | Scales every replacement around its own center                                                      |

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
    {
      name: 'sqip-plugin-shape-transform',
      options: { shape: 'heart', scale: 1.2 }
    },
    'sqip-plugin-svgo',
    'sqip-plugin-data-uri'
  ]
})

// Your own shape, rotated
const logo = await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'sqip-plugin-shapes', options: { shape: 'ellipse' } },
    {
      name: 'sqip-plugin-shape-transform',
      options: { shape: './osi-solid.svg', rotate: 15 }
    },
    'sqip-plugin-svgo'
  ]
})
```

The example shape is [`osi-solid.svg`](https://github.com/axe312ger/sqip/blob/master/demo-app/shapes/osi-solid.svg) from the demo.

### CLI

```bash
# Stars instead of triangles
sqip -i photo.jpg -p triangle -p shape-transform -p svgo --shape-transform-shape star

# Raw path data, rotated and shrunk
sqip -i photo.jpg -p pixels -p shape-transform --shape-transform-shape "M0 0L10 0L5 8z" --shape-transform-rotate 45 --shape-transform-scale 0.8
```

## What gets replaced

- Every `rect`, `ellipse`, `circle` and `polygon`, plus every `path` with a fill.
- Replacements stay in the same parent group, so transforms of the generator (like primitive's rotated shapes) are kept. The element's own `transform`, `fill`, `fill-opacity`, `opacity` and stroke attributes are copied over.

Left untouched:

- Backgrounds: a `rect` with a `100%` width or height, or one in the root of the SVG that covers the whole image.
- Stroke-only paths (`fill="none"`), like primitive's bezier mode 6.
- Anything inside `<defs>`.

Strokes (triangle outlines its shapes with the fill color to hide seams) use `vector-effect="non-scaling-stroke"`, so they keep their width when the shape is stretched to fit a bounding box.

## Security

The `shape` option is treated as untrusted input. It is parsed and rebuilt from scratch:

- Only `path`, `polygon`, `polyline`, `rect`, `circle` and `ellipse` are kept, with geometry attributes only (`d`, `points`, `x`, `y`, `width`, `height`, `cx`, `cy`, `r`, `rx`, `ry`, `transform`, `fill-rule`), each checked against a strict pattern.
- Parts that are not painted are skipped: `fill="none"`, `display: none` and clip paths. A shape that only has outlines is rejected.
- Hidden or unfilled geometry (`display`, `visibility`, `opacity`, `fill`; also through `<style>` rules) is skipped. Later `<style>` rules win over earlier ones, regardless of specificity.
- Fill, stroke, styles, classes, ids and all other elements are dropped. Transforms of dropped groups are folded into the kept geometry.
- `<script>`, `<foreignObject>`, event handler attributes (`on*`) and external `href` references reject the shape with an error, as do empty input, unparsable markup and input without geometry.

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
