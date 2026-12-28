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

| Step                   | Do it when                                                                | Effect                                                  |
| ---------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------- |
| Serve HTML with brotli | always, if your host can                                                  | the biggest win on long pages                           |
| `compact: true`        | recommended for the smallest web previews, if a different look is fine    | about a quarter smaller. Only soft ellipses, no corners |
| `encodeQuotes: true`   | Next.js or other React server rendering. Already on in `next-plugin-sqip` | a third smaller with brotli                             |
| Inline SVG             | your Content Security Policy forbids data URIs                            | about the same size, but every shape is a DOM element   |
| `groupPreviews`        | long pages, above all with gzip                                           | up to two thirds smaller with gzip                      |
| 16 colour levels       | already on by default                                                     | set it yourself if you list your own `plugins`          |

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

| Preview | Embedding        | grid, 10 | grid, 100 | text between, 10 | text between, 100 | far apart, 50 |
| ------- | ---------------- | -------: | --------: | ---------------: | ----------------: | ------------: |
| default | data URI         |  **147** |   **116** |              182 |               167 |           477 |
| default | data URI, base64 |      211 |       153 |              254 |               221 |           734 |
| default | inline SVG       |      149 |       125 |              184 |               174 |           405 |
| default | groupPreviews    |      156 |   **116** |          **178** |           **121** |       **144** |
| compact | data URI         |  **111** |    **85** |              138 |               129 |           427 |
| compact | data URI, base64 |      173 |       112 |              209 |               174 |           668 |
| compact | inline SVG       |      114 |        93 |              141 |               137 |           356 |
| compact | groupPreviews    |      119 |    **85** |          **136** |            **90** |       **106** |

<!-- /gzip -->

With **brotli**:

<!-- brotli -->

| Preview | Embedding        | grid, 10 | grid, 100 | text between, 10 | text between, 100 | far apart, 50 |
| ------- | ---------------- | -------: | --------: | ---------------: | ----------------: | ------------: |
| default | data URI         |  **127** |        97 |              144 |               109 |           123 |
| default | data URI, base64 |      191 |       133 |              211 |               149 |           168 |
| default | inline SVG       |      130 |       104 |              148 |               117 |           131 |
| default | groupPreviews    |      134 |    **93** |          **138** |            **97** |       **103** |
| compact | data URI         |   **95** |        71 |              110 |                83 |            89 |
| compact | data URI, base64 |      151 |        95 |              169 |               109 |           120 |
| compact | inline SVG       |       97 |        77 |              112 |                89 |            95 |
| compact | groupPreviews    |      102 |    **66** |          **105** |            **70** |        **75** |

<!-- /brotli -->

gzip only looks back 32 KB, so previews far apart are compressed alone. `groupPreviews` moves them next to each other. Brotli looks back much further and gains less.

Run it yourself: `npm run build && node benchmark/embedding/run.ts`. Other embeddings and generators: [multi-preview report](../benchmark/multi-preview/REPORT.md), measured with an older default preview.

### Good to know

- **Content Security Policy:** data URIs need `img-src data:`. The `<style>` of `groupPreviews` needs a nonce or hash, or serve the CSS as a file. `style="…"` attributes need `style-src 'unsafe-inline'`. Inline SVG from the default plugins needs nothing.
- **`groupPreviews` in several calls:** give each call its own `prefix`, the class names start again at 0. It needs all previews before `<head>` is sent. [All options](../packages/sqip#many-previews-on-one-page-grouppreviews).
- **Ids in inline SVG** must be unique on the page. `sqip-plugin-svgo` takes care of that between different images. If you replace its `plugins`, keep `prefixIds`. Ids in data URIs are short and repeat, that is fine: each one is its own document.
- **Shared shapes** (`<use href="#shape">`) work across previews only with inline SVG. A data URI cannot see the page around it.
