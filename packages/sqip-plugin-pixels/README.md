# `sqip-plugin-pixels`

> SQIP plugin to create pixelated SVG placeholders

Creates a pixelated SVG placeholder by downsampling the whole image to a small grid of colored rectangles with [sharp](https://sharp.pixelplumbing.com/). Neighbouring pixels of the same color are merged into one rectangle, and pixels can be square, wide or tall. The result is a tiny SVG that gives a color impression of the original image. It can be combined with the blur plugin for a smoother appearance.

Outer pixels overgrow the image so blurred edges stay filled, and the grid is centered on the image.

## Examples

| Original (59 KB)                                              | Pixels — 8px (1.9 KB)                                                   | Wide pixels — `cellRatio: 2` (3.6 KB)                                             | Pixels 4 + Blur (774 B)                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| <img src="./examples/beach.jpg" width="300" alt="Original" /> | <img src="./examples/beach-sqip-pixels.svg" width="300" alt="Pixels" /> | <img src="./examples/beach-sqip-pixels-wide.svg" width="300" alt="Wide pixels" /> | <img src="./examples/beach-sqip-pixels-placeholder.svg" width="300" alt="Pixels blurred" /> |

> Try the [interactive demo](https://sqip.vercel.app/) to compare all plugins and configurations side by side.

## Installation

```bash
npm install sqip sqip-plugin-pixels
```

## Options

| Option            | Type    | Default    | CLI Flag                   | Description                                                                                                                                   |
| ----------------- | ------- | ---------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pixels`          | Number  | `8`        | `--pixels-pixels`          | Number of pixels on the longer axis, an integer of at least 1                                                                                 |
| `cellRatio`       | Number  | `1`        | `--pixels-cellRatio`       | Width to height ratio of a pixel, from `0.125` to `8`: `2` gives wide pixels, `0.5` tall ones                                                 |
| `merge`           | Boolean | `true`     | `--pixels-merge false`     | Merge neighbouring pixels of the same color into one rectangle. `false` keeps one rectangle per pixel, for plugins that replace single pixels |
| `backgroundColor` | String  | `'DETECT'` | `--pixels-backgroundColor` | Color treated as transparent: pixels with exactly this RGBA color. Hex value with 3, 4, 6 or 8 digits, or palette color name                  |

`pixels` always counts the longer side of the image; `cellRatio` decides how many pixels fit on the shorter side, which gets at least one. A grid above 65536 pixels throws an error: lower `pixels` or bring `cellRatio` closer to `1`.

Pixels are drawn with crisp edges, so no thin lines appear between them when the preview is scaled. To merge rectangles of your own, `mergeRects(rects)` is exported from `sqip`.

## Usage

### Node API

```js
import { sqip } from 'sqip'

// Sharp pixels
const result = await sqip({
  input: 'photo.jpg',
  plugins: ['sqip-plugin-pixels', 'sqip-plugin-svgo', 'sqip-plugin-data-uri']
})

// Soft pixels (with blur)
const soft = await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'sqip-plugin-pixels', options: { pixels: 4 } },
    { name: 'sqip-plugin-blur', options: { blur: 24 } },
    'sqip-plugin-svgo',
    'sqip-plugin-data-uri'
  ]
})

// Wide pixels, two times wider than high
const wide = await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'sqip-plugin-pixels', options: { cellRatio: 2 } },
    'sqip-plugin-svgo'
  ]
})
```

### CLI

```bash
# Default pixels
sqip -i photo.jpg -p pixels -p svgo

# Fewer pixels with blur
sqip -i photo.jpg -p pixels -p blur -p svgo --pixels-pixels 4 -b 24

# Tall pixels, one rectangle per pixel
sqip -i photo.jpg -p pixels -p svgo --pixels-cellRatio 0.5 --pixels-merge false
```

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
