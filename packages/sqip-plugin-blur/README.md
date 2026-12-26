# `sqip-plugin-blur`

> SQIP plugin to add CSS or SVG blur effects to images

Adds a blur effect to SVG output using pure SVG/CSS generation — no external image processing dependencies. Supports modern CSS `filter: blur()` (default) or legacy SVG `feGaussianBlur`. Typically used after a shape-generating plugin (like `primitive` or `pixels`) to smooth the preview image.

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
| `legacyBlur`      | Boolean       | `false`  | `--blur-legacyBlur`      | Use SVG `feGaussianBlur` filter instead of CSS `filter: blur()`. Needs a number or px value.                                                                           |
| `styleBlur`       | Boolean       | `false`  | `--blur-styleBlur`       | Put the CSS blur in the `style` attribute instead of the `filter` attribute.                                                                                           |
| `backgroundColor` | String        | `'auto'` | `--blur-backgroundColor` | Color behind the blurred image, so its edges do not fade out. `auto` reuses the background of the preview, or `Muted` if it has none. Hex value or palette color name. |

### CSS Blur vs Legacy SVG Blur

By default, the blur plugin uses CSS `filter: blur(Npx)` which is lightweight and well-supported in modern browsers. Set `legacyBlur: true` to use an inline SVG `feGaussianBlur` filter instead, which increases SVG size but works in older environments.

## Usage

### Node API

```js
import { sqip } from 'sqip'

const result = await sqip({
  input: 'photo.jpg',
  plugins: [
    'sqip-plugin-primitive',
    // remove or comment out to disable blur
    { name: 'sqip-plugin-blur', options: { blur: 12 } },
    'sqip-plugin-svgo'
  ]
})
```

### CLI

```bash
# Default blur
sqip -i photo.jpg -p primitive -p blur -p svgo

# Custom blur value
sqip -i photo.jpg -p primitive -p blur -p svgo -b 6

# No blur — just omit the blur plugin
sqip -i photo.jpg -p primitive -p svgo
```

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
