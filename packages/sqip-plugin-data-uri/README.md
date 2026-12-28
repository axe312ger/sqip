# `sqip-plugin-data-uri`

> SQIP plugin to convert SVG output into embeddable Data URI strings

Converts the SVG output into Data URI strings that can be embedded directly in HTML or CSS. This is typically the last plugin in the pipeline.

The plugin produces two variants:

- **`dataURI`** — Uses [mini-svg-data-uri](https://github.com/tigt/mini-svg-data-uri) to produce a URL-safe minified SVG data URI. This encoding is typically **smaller** than Base64 because it avoids the ~33% overhead of Base64 encoding while using optimized URL-safe character escaping.
- **`dataURIBase64`** — Uses standard Node.js Base64 encoding for broader compatibility.

## Installation

```bash
npm install sqip sqip-plugin-data-uri
```

## Options

| Option         | Type    | Default | CLI Flag                  | Description                                           |
| -------------- | ------- | ------- | ------------------------- | ----------------------------------------------------- |
| `encodeQuotes` | Boolean | `false` | `--data-uri-encodeQuotes` | Write the quotes in `dataURI` as `%22` instead of `'` |

**Turn on `encodeQuotes` for Next.js and other React server rendering.** Such pages contain every preview twice: in the HTML, where React writes `'` as `&#x27;`, and in the data for hydration, where it stays `'`. With `%22` both copies are the same and compress as one, which made previews 33 % smaller with brotli in a real Next.js build. [`next-plugin-sqip`](https://github.com/axe312ger/sqip/tree/master/integrations/next-plugin-sqip#readme) does this for you. Pages without a second copy get about 2 % larger.

## Output

The plugin adds two fields to `result.metadata`:

| Field           | Format                          | Description                                  |
| --------------- | ------------------------------- | -------------------------------------------- |
| `dataURI`       | `data:image/svg+xml,...`        | Minified SVG data URI (smaller, URL-encoded) |
| `dataURIBase64` | `data:image/svg+xml;base64,...` | Base64-encoded SVG data URI                  |

### Using in HTML

```html
<!-- As an img src -->
<img src="data:image/svg+xml,..." alt="placeholder" />

<!-- As a CSS background -->
<div style="background-image: url('data:image/svg+xml,...')"></div>
```

## Usage

### Node API

```js
import { sqip } from 'sqip'

const result = await sqip({
  input: 'photo.jpg',
  plugins: [
    'sqip-plugin-shapes',
    'sqip-plugin-blur',
    'sqip-plugin-svgo',
    'sqip-plugin-data-uri'
  ]
})

// Use the data URIs
console.log(result.metadata.dataURI) // data:image/svg+xml,...
console.log(result.metadata.dataURIBase64) // data:image/svg+xml;base64,...
```

### CLI

```bash
sqip -i photo.jpg -p shapes -p blur -p svgo -p data-uri
```

## Part of SQIP

This plugin is part of the [SQIP](https://github.com/axe312ger/sqip) project. See the main README for the full list of plugins and integrations.
