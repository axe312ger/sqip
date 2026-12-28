# `sqip`

> SQIP core library — SVG-Based Image Placeholder

**SQIP** (pronounced \skwɪb\) is a flexible, pluggable image processor available as a Node.js API. By combining plugins, you can generate super-tiny SVG previews, create abstract art from photographs, or quickly process a set of images.

This is the core library. It comes with the plugins for a good default preview, more are listed under [Plugins](#plugins).

## Installation

```bash
npm install sqip
```

This includes the plugins of the default pipeline: `shapes → blur → svgo → data-uri`. Install any [other plugins](#plugins) you want to use.

## Usage

SQIP is async and returns a result object (or an array when processing multiple files).

```js
import { sqip } from 'sqip'

const result = await sqip({
  input: 'path/to/image.jpg',
  plugins: [
    { name: 'sqip-plugin-shapes', options: { numberOfShapes: 8 } },
    'sqip-plugin-blur',
    { name: 'sqip-plugin-svgo', options: { colorLevels: 16 } },
    'sqip-plugin-data-uri'
  ]
})

console.log(result)
```

### Result Object

```js
{
  content: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 188">...</svg>'),
  metadata: {
    originalWidth: 1024,
    originalHeight: 640,
    palette: {
      Vibrant: Vibrant.Swatch,
      DarkVibrant: Vibrant.Swatch,
      LightVibrant: Vibrant.Swatch,
      Muted: Vibrant.Swatch,
      DarkMuted: Vibrant.Swatch,
      LightMuted: Vibrant.Swatch
    },
    width: 300,
    height: 188,
    type: 'svg',
    dataURI: "data:image/svg+xml,...",       // added by sqip-plugin-data-uri
    dataURIBase64: 'data:image/svg+xml;base64,...'  // added by sqip-plugin-data-uri
  }
}
```

Palette colors come from [node-vibrant](https://github.com/akfish/node-vibrant#vibrantswatch). Plugins may add additional metadata fields.

`backgroundColor` is detected from the edges of the image. For the colour the preview is really drawn on, for example as an even lighter placeholder, use `drawnBackgroundColor`: lowercase hex, set by `shapes` and kept up to date by `palette` and the `colorLevels` of `svgo`. It is missing when there is no background.

### Process a Folder

```js
import { sqip } from 'sqip'
import { resolve } from 'path'

const results = await sqip({
  input: resolve('images/originals'),
  output: resolve('images/previews')
})

console.log(results) // Array of result objects
```

### Custom Plugin Config

```js
const result = await sqip({
  input: 'photo.jpg',
  plugins: [
    {
      name: 'sqip-plugin-primitive',
      options: { numberOfPrimitives: 20, mode: 1 }
    },
    'sqip-plugin-svgo',
    'sqip-plugin-data-uri'
  ]
})
```

## Options

| Option    | Type   | Default                                  | Description                                                                                                                    |
| --------- | ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `input`   | String | _(required)_                             | Input file, directory, or glob pattern                                                                                         |
| `output`  | String |                                          | Output file or directory                                                                                                       |
| `width`   | Number | `300`                                    | Width of the resulting SVG (0 or negative = original)                                                                          |
| `plugins` | Array  | `['shapes', 'blur', 'svgo', 'data-uri']` | Array of plugin names or `{ name, options, Plugin }` objects, see [bundled servers](https://github.com/axe312ger/sqip#plugins) |

## Plugins

| Plugin                                                                                                         | Description                                                                  |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [`sqip-plugin-primitive`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-primitive#readme) | Generate SVG shapes using [Primitive](https://github.com/fogleman/primitive) |
| [`sqip-plugin-blur`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-blur#readme)           | Add CSS or SVG blur effects to images                                        |
| [`sqip-plugin-svgo`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-svgo#readme)           | Optimize SVG output with SVGO                                                |
| [`sqip-plugin-data-uri`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-data-uri#readme)   | Convert SVG output into embeddable Data URI strings                          |
| [`sqip-plugin-pixels`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-pixels#readme)       | Create pixelated SVG placeholders                                            |
| [`sqip-plugin-potrace`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-potrace#readme)     | Trace raster images into SVG vector paths                                    |
| [`sqip-plugin-triangle`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-triangle#readme)   | Generate triangulated SVG art                                                |
| [`sqip-plugin-blurhash`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-plugin-blurhash#readme)   | Generate BlurHash previews                                                   |

## Many previews on one page: `groupPreviews`

For the basics of putting previews into HTML (img/data URI, CSS background, inline SVG, alt text, swapping to the real image), see [Embedding previews in a website](https://github.com/axe312ger/sqip#embedding-previews-in-a-website) in the main README.

`groupPreviews(previews, { prefix, hashClassNames })` turns all previews of one page into a single stylesheet with one CSS class per distinct preview (identical previews share a class). Inputs can be SVG strings, Buffers or sqip results. A result that went through `sqip-plugin-data-uri` (on by default) gets the same savings here: short ids and single quotes. Everything else keeps its markup (raster results such as blurhash become base64 data URIs; their content must be a Buffer). SVG Buffers that are valid UTF-8 (with or without BOM) take the text path below; any other bytes, e.g. an ISO-8859-1 SVG with non-ASCII characters, become a `data:image/svg+xml;base64,` URI of the exact bytes, so the encoding declaration still applies. It has no dependencies: SVGs are URL-encoded by a small built-in encoder (`svgToCssDataURI`) that keeps the markup byte for byte when the browser loads the URL: `"` is always percent-encoded (`%22`), `'` is kept, `%`, tabs, newlines, other control characters and leading/trailing spaces (which URL parsing would drop) are percent-encoded, as are characters unsafe in a URL, a CSS string or `<style>`. Other non-ASCII characters stay as text, so serve the page or `.css` file as UTF-8.

```js
import { sqip, groupPreviews } from 'sqip'

// one matching file gives a single result, several give an array
const results = [].concat(await sqip({ input: 'images/*.jpg' }))
const { css, classFor } = groupPreviews(results)

const html = `<style>${css}</style>
${results
  .map(
    (
      r,
      i
    ) => `<div class="${classFor(i)}" style="aspect-ratio:${r.metadata.width}/${r.metadata.height}">
  <img src="images/${r.metadata.filename}.jpg" loading="lazy" alt="…">
</div>`
  )
  .join('\n')}`
```

Returns `{ css, classFor(i), classNames }`. `css` starts with a shared `.sqip{background-size:cover;…}` rule followed by one `.sqip-0{background-image:url("data:…")}` rule per distinct preview (`sqip-0`, `sqip-1`, … in order of first appearance).

**One call per page or several?** Use one call with all previews of the page whenever you can; the default index names are the shortest. Index names restart at `sqip-0` in every call, so if several calls end up on one page (a `<style>` per card, streaming), the second call's `.sqip-0` rule comes later in the document and overrides the first card's: both cards show the second preview. Use a unique `prefix` per call to guarantee separation: Do not mix a prefix with the same prefix plus a number (`card` and `card-0`): their class names overlap.

```js
// one <style> per card, e.g. while streaming; pass a distinct index per page
function renderCard(result, cardIndex) {
  const { css, classFor } = groupPreviews([result], {
    prefix: `card-${cardIndex}`
  })
  return `<style>${css}</style><div class="${classFor(0)}" style="aspect-ratio:${result.metadata.width}/${result.metadata.height}"></div>`
}
```

With `hashClassNames: true` the class is `sqip-` plus the first 8 hex digits of a SHA-256 of the preview's data URI (`sqip-1a2b3c4d`): with the same prefix, different previews can collide across calls if their first 8 hash digits match (odds about n²/2^33 for n distinct previews on a page, about 1 in 8,600 for 1,000; within one call a hash clash gets a longer name). It costs about 12 B more per distinct preview (1–6 % of the compressed preview bytes for 10–100 primitive previews, up to 9 % for very small previews such as blurhash).

When it helps (see `benchmark/multi-preview/REPORT.md`): mainly when previews are **far apart in the HTML and the page is served with gzip**. Grouping keeps them inside gzip's 32 KiB window. Preview bytes with gzip: −24 % at 100 primitive previews 3.6–4.4 KB apart (−30 % together with `sqip-plugin-svgo`'s `colorLevels: 16`, against the unquantised previews) and −54 % at 50 previews more than 32 KiB apart; the whole page transfer drops by 4.1 % (5.1 %) and 2.6 %. With brotli 11 it is only −5 % to −7 % of the preview bytes (whole page under 1 %). With previews already next to each other, or with few previews (estimated break-even: gzip 11 previews spread, 2 far; brotli 11 20 spread, 16 far), it gains nothing or costs a little. These are the numbers of `groupPreviews` with its default index class names. For 100 primitive previews in the spread layout, the benchmark prototype that encodes with mini-svg-data-uri (which rewrites `"` to `'`) is smaller: 16,262 vs 16,336 B at brotli 11 and 18,890 vs 19,240 B at gzip 9; `groupPreviews` keeps `"` as `%22` instead, trading those few hundred bytes for markup that loads back byte for byte.

Constraints:

- **CSP:** an inline `<style>` needs `style-src 'unsafe-inline'` or a nonce/hash (`default-src 'self'` alone blocks it), and the data URIs need `data:` in `img-src`. Serving `css` as an external `.css` file avoids the first requirement.
- **Streaming / SSR:** all previews of the page must be known before `<head>` is flushed. If they are not, emit a small `<style>` per card right before it instead (valid, but without the grouping gain): give each call a unique `prefix` to guarantee separation, as shown above. Opt in to `hashClassNames: true` only if cross-call collisions are acceptable.
- **CSS backgrounds, not images:** no `alt`, no intrinsic size. The element must reserve the box (e.g. `aspect-ratio`, as above); the real `<img>` goes on top.
- **Not wired into the bundler integrations yet:** `sqip-webpack-loader` and `vite-plugin-sqip` do not call `groupPreviews`; collect the results of a page yourself.

## CLI

For command-line usage, install [`sqip-cli`](https://github.com/axe312ger/sqip/tree/master/packages/sqip-cli#readme):

```bash
npm install -g sqip-cli
```

## Bundler Integrations

SQIP integrates with Webpack, Vite, and frameworks built on them. See the [main README](https://github.com/axe312ger/sqip#bundler-integrations) for details on `sqip-webpack-loader` and `vite-plugin-sqip`.

## Part of SQIP

See the [main project README](https://github.com/axe312ger/sqip) for the full documentation, examples, and background research.
