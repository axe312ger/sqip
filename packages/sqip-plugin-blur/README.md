# `sqip-plugin-blur`

> SQIP plugin to add CSS or SVG blur effects to images

Adds a blur effect to SVG output using pure SVG/CSS generation — no external image processing dependencies. Works in Chrome, Firefox and Safari. Typically used after a shape-generating plugin (like `shapes` or `pixels`) to smooth the preview image.

## Examples

| Original (59 KB)                                              | Primitive + Blur (962 B)                                            | Primitive only, no blur (2.9 KB)                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| <img src="./examples/beach.jpg" width="300" alt="Original" /> | <img src="./examples/beach-sqip.svg" width="300" alt="With blur" /> | <img src="./examples/beach-sqip-art.svg" width="300" alt="Without blur" /> |

> Try the [interactive demo](https://sqip.vercel.app/) to compare all plugins and configurations side by side.

## Installation

```bash
npm install sqip sqip-plugin-blur
```

## Options

| Option            | Type          | Default  | CLI Flag                 | Description                                                                                                                                                            |
| ----------------- | ------------- | -------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blur`            | Number/String | `12`     | `-b`, `--blur-blur`      | Blur radius: a number of px, a px string (`'12px'`) or another CSS length (`'1rem'`, CSS blur only). Negative values are clamped to 0 (no blur).                       |
| `legacyBlur`      | Boolean       | `false`  | `--blur-legacyBlur`      | The SVG filter of earlier versions, see below. Needs a number or px value.                                                                                             |
| `styleBlur`       | Boolean       | `false`  | `--blur-styleBlur`       | CSS `blur()` in the `style` attribute instead of an SVG filter. Has no effect in Safari.                                                                               |
| `backgroundColor` | String        | `'auto'` | `--blur-backgroundColor` | Color behind the blurred image, so its edges do not fade out. `auto` reuses the background of the preview, or `Muted` if it has none. Hex value or palette color name. |

### Why an SVG filter?

Safari ignores CSS `blur()` on elements inside an SVG. The default is an SVG filter (`feGaussianBlur`), which looks the same in Chrome, Firefox and Safari. The background stays outside of the filter, because Safari mixes transparent shapes with it in a different color space otherwise. Where transparent shapes overlap each other, Safari still shows slightly different colors. Opaque shapes, for example with `compact` or `alpha: 255`, look the same everywhere.

- `styleBlur: true` and lengths like `'1rem'` use CSS `blur()`. Safari shows those without blur.
- `legacyBlur: true` is the SVG filter of earlier versions, without a background and with slightly different colors.

## Usage

### Node API

```js
import { sqip } from 'sqip'

const result = await sqip({
  input: 'photo.jpg',
  plugins: [
    'sqip-plugin-shapes',
    // remove or comment out to disable blur
    { name: 'sqip-plugin-blur', options: { blur: 12 } },
    'sqip-plugin-svgo'
  ]
})
```

### CLI

```bash
# Default blur
sqip -i photo.jpg -p shapes -p blur -p svgo

# Custom blur value
sqip -i photo.jpg -p shapes -p blur -p svgo -b 6

# No blur — just omit the blur plugin
sqip -i photo.jpg -p shapes -p svgo
```

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
