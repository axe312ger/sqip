# Embedding previews

A preview fills the box of an image until the image has loaded. This page has two parts:

- [Easy setup](#easy-setup): copy, paste, done. Enough for most sites.
- [Fully optimized](#fully-optimized): the fewest bytes, for pages with many images.

## Easy setup

### Next.js

[`next-plugin-sqip`](../integrations/next-plugin-sqip#readme) makes a preview for every `?sqip` import. `next/image` shows it and removes it once the photo has loaded.

### HTML

```sh
npm install sqip@beta
```

Save this as `build.mjs` next to a `photo.jpg` and run `node build.mjs`:

```js
import { writeFile } from 'node:fs/promises'
import { sqip } from 'sqip'

const { metadata } = await sqip({ input: 'photo.jpg' })
const { dataURI, originalWidth, originalHeight } = metadata

await writeFile(
  'index.html',
  `<!doctype html>
<style>
  .photo { max-width: 100%; height: auto; background-size: cover }
</style>
<img class="photo" src="photo.jpg" alt="Beach at sunset" loading="lazy"
  width="${originalWidth}" height="${originalHeight}"
  style="background-image: url(&quot;${dataURI}&quot;)">`
)
```

Why it looks like this:

- `width` and `height` reserve the box, so nothing jumps when the photo arrives.
- The preview is the background of the photo itself. The photo covers it once it has loaded, no JavaScript needed. For photos with **transparent areas**, remove the background on `load`, otherwise it shines through.
- `alt` describes the photo. Screen readers ignore the background.
- Use `dataURI`, not `dataURIBase64`. Base64 is a good deal larger, see the tables below.

## Fully optimized

### What is worth it?

| Step                   | Do it when                                                                | Effect                                                                                      |
| ---------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Serve HTML with brotli | always, if your host can                                                  | the biggest win on long pages                                                               |
| `compact: true`        | recommended for the smallest web previews, a different look is fine       | 10 % smaller alone, 25 to 40 % on a page with many previews. Only soft ellipses, no corners |
| `encodeQuotes: true`   | Next.js or other React server rendering. Already on in `next-plugin-sqip` | a third smaller with brotli                                                                 |
| Inline SVG             | many small images close together, such as a grid                          | a few percent smaller than a data URI, but every shape is a DOM element                     |
| `groupPreviews`        | long pages, above all with gzip                                           | up to two thirds smaller with gzip                                                          |
| 16 colour levels       | already on by default                                                     | set it yourself if you list your own `plugins`                                              |

### Complete example

Compact previews, all in one stylesheet. Save it as `build.mjs`, with your photos in `photos/`:

```js
import { readdir, writeFile } from 'node:fs/promises'
import { groupPreviews, sqip } from 'sqip'

const files = (await readdir('photos')).filter((f) =>
  /\.(jpe?g|png|webp)$/i.test(f)
)

const previews = []
for (const file of files) {
  previews.push(
    await sqip({
      input: `photos/${file}`,
      plugins: [
        { name: 'shapes', options: { compact: true } },
        'blur',
        { name: 'svgo', options: { colorLevels: 16 } },
        'data-uri'
      ]
    })
  )
}

const { css, classFor } = groupPreviews(previews)
const images = files.map((file, i) => {
  const { originalWidth, originalHeight } = previews[i].metadata
  return `<img class="photo ${classFor(i)}" src="photos/${encodeURIComponent(file)}" alt="" loading="lazy" width="${originalWidth}" height="${originalHeight}">`
})

await writeFile(
  'index.html',
  `<!doctype html>
<style>
.photo { max-width: 100%; height: auto }
${css}
</style>
${images.join('\n')}`
)
```

Replace `alt=""` with a description of each photo.

To use **inline SVG** instead, put `previews[i].content` into the HTML (you can remove its `xmlns` attribute) with `aria-hidden="true"` on its wrapper, and stack the photo on top of it.

### Measured

Extra bytes per preview after compression, for different photos on one page. Bold is the smallest. "Text between" has about 4 KB of text between two images, "far apart" more than 32 KB.

With **gzip**:

<!-- gzip -->

| Preview  | Embedding        | grid, 10 | grid, 100 | text between, 10 | text between, 100 | far apart, 50 |
| -------- | ---------------- | -------: | --------: | ---------------: | ----------------: | ------------: |
| default  | data URI         |      167 |       134 |              209 |               193 |           504 |
| default  | data URI, base64 |      249 |       176 |              297 |               252 |           823 |
| default  | inline SVG       |  **159** |   **130** |          **195** |               185 |           423 |
| default  | groupPreviews    |      174 |       132 |              199 |           **137** |       **161** |
| 6 shapes | data URI         |      141 |       106 |              175 |               156 |           454 |
| 6 shapes | data URI, base64 |      212 |       138 |              256 |               207 |           740 |
| 6 shapes | inline SVG       |  **131** |   **102** |          **163** |               148 |           373 |
| 6 shapes | groupPreviews    |      148 |       105 |              170 |           **111** |       **135** |

<!-- /gzip -->

With **brotli**:

<!-- brotli -->

| Preview  | Embedding        | grid, 10 | grid, 100 | text between, 10 | text between, 100 | far apart, 50 |
| -------- | ---------------- | -------: | --------: | ---------------: | ----------------: | ------------: |
| default  | data URI         |      143 |       110 |              163 |               124 |           142 |
| default  | data URI, base64 |      219 |       148 |              241 |               166 |           188 |
| default  | inline SVG       |  **137** |       108 |          **154** |               121 |           137 |
| default  | groupPreviews    |      148 |   **107** |              155 |           **111** |       **122** |
| 6 shapes | data URI         |      120 |        87 |              142 |               100 |           114 |
| 6 shapes | data URI, base64 |      187 |       118 |              208 |               132 |           155 |
| 6 shapes | inline SVG       |  **113** |    **85** |          **130** |                97 |           110 |
| 6 shapes | groupPreviews    |      125 |    **85** |              132 |            **89** |        **97** |

<!-- /brotli -->

gzip only looks back 32 KB, so previews far apart are compressed alone. `groupPreviews` moves them next to each other. Brotli looks back much further and gains less.

Run it yourself: `npm run build && node benchmark/embedding/run.ts`. Other embeddings and generators: [multi-preview report](../benchmark/multi-preview/REPORT.md), measured with an older default preview.

### Good to know

- **Content Security Policy:** data URIs need `img-src data:`. The `<style>` of `groupPreviews` needs a nonce or hash, or serve the CSS as a file. `style="…"` attributes need `style-src 'unsafe-inline'`. Inline SVG from the default plugins needs nothing.
- **`groupPreviews` in several calls:** give each call its own `prefix`, the class names start again at 0. It needs all previews before `<head>` is sent. [All options](../packages/sqip#many-previews-on-one-page-grouppreviews).
- **Ids in inline SVG** must be unique on the page. `sqip-plugin-svgo` takes care of that between different images. If you replace its `plugins`, keep `prefixIds`. Ids in data URIs are short and repeat, that is fine: each one is its own document.
- **Shared shapes** (`<use href="#shape">`) work across previews only with inline SVG. A data URI cannot see the page around it.
