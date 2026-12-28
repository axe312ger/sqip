# `sqip-plugin-svgo`

> SQIP plugin to optimize SVG output with SVGO

Optimizes SVG output using [SVGO](https://github.com/svg/svgo) for minimal file size. This plugin is typically used after a shape-generating plugin to compress the SVG before embedding or saving.

## Installation

```bash
npm install sqip sqip-plugin-svgo
```

## Options

| Option           | Type    | Default             | Description                                                                                                                                                                   |
| ---------------- | ------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `multipass`      | Boolean | `true`              | Run multiple optimization passes for better compression                                                                                                                       |
| `floatPrecision` | Number  | `1`                 | Decimal precision for floating-point values (lower = smaller SVG)                                                                                                             |
| `plugins`        | Array   | _(built-in preset)_ | Array of SVGO plugin configurations (see [SVGO docs](https://github.com/svg/svgo#built-in-plugins))                                                                           |
| `colorLevels`    | Number  | _(off)_             | Snap every colour to this many levels per channel (2–256). `16` gives the nearest `#rgb`. With 16, opacities get 16 levels too, so both fit into `#rgba`. Not passed to SVGO. |

The built-in plugin preset is tuned for maximum compression of SQIP-generated SVGs. You can override it by passing your own `plugins` array.

### What happens after SVGO

SVGO looks for the shortest text of each file. Many previews on one page get smaller when their text repeats instead, so a last step rewrites the result:

- Polygons always start at the same corner, in relative coordinates.
- Ellipses become one arc with a whole start point. This moves them by up to 0.7 units, so it only happens when the ellipse uses whole numbers and the image is at least 48 units wide or high. Set `floatPrecision` to 2 or more to keep every ellipse exact.
- Custom shapes (`<symbol>`) are scaled once instead of naming a box per use.
- The triangles of `sqip-plugin-triangle` name their color once.

SVGs with `<style>`, scripts or animations are left alone, and so are strokes, gradients and curves.

### `colorLevels`: colour quantisation (opt-in)

With `colorLevels: 16`, every `fill`, `stroke`, `stop-color` and `flood-color` (as attributes and as declarations in `style` attributes; CSS in `<style>` elements is not touched) is snapped to the nearest of 16 levels per channel, so `#4c83ac` becomes `#48a`. Supported forms: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()` and CSS colour names. `rgb()` and `rgba()` are the same function and accept the comma syntax `rgb(R, G, B)` / `rgb(R, G, B, A)` (R, G and B all numbers or all percentages) and the space syntax `rgb(R G B)` / `rgb(R G B / A)` (numbers and percentages may mix); each value is a CSS number (sign, decimals, leading dot and exponent allowed, e.g. `+76`, `.5`, `7.6e1`) or a percentage. Channels are clamped to 0–255 and alpha to 0–1. With exactly 16 levels, a `fill` and its `fill-opacity` become one `#rgba` where possible (`#48a` at `.5` becomes `#48a8`). Everywhere else only red, green and blue are snapped and alpha keeps its value: hex alpha digits stay as written (`#4c83ac80` becomes `#4488aa80`), an `rgb()` alpha below 1 is written as a 0–1 number (`rgb(76 131 172 / 50%)` becomes `rgba(68,136,170,0.5)`), alpha 1 is dropped. Anything else (`none`, `url(…)`, `currentColor`, `transparent`, `hsl()`, …) stays unchanged.

Fewer distinct colours make previews smaller and more alike, which compresses better across many previews on one page. In `benchmark/multi-preview` it saved 5–10 % of the compressed preview bytes (whole page: −4 % to −7 % on a page that is mostly previews, −0.2 % to −1.4 % on long text pages) for the default primitive previews and 19–33 % for triangle and pixels previews (measured with the option in the chain), at a mean colour difference of 2.4–4.2 of 255 per channel. Do not use sqip-plugin-svgo's default precision on previews drawn in 0–1 unit coordinates (some custom-shape output): `floatPrecision: 1` breaks them, with or without this option. Blurhash output is a JPEG and is not affected.

## Usage

### Node API

```js
import { sqip } from 'sqip'

// Default SVGO settings
const result = await sqip({
  input: 'photo.jpg',
  plugins: ['sqip-plugin-shapes', 'sqip-plugin-blur', 'sqip-plugin-svgo']
})

// Custom SVGO settings
const custom = await sqip({
  input: 'photo.jpg',
  plugins: [
    'sqip-plugin-shapes',
    {
      name: 'sqip-plugin-svgo',
      options: {
        multipass: true,
        floatPrecision: 2
      }
    }
  ]
})
```

### CLI

```bash
sqip -i photo.jpg -p shapes -p blur -p svgo

# with colour quantisation
sqip -i photo.jpg -p shapes -p blur -p svgo --svgo-colorLevels 16
```

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
