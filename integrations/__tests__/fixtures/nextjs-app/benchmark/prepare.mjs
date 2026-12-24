import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { groupPreviews, sqip } from '../../../../../packages/sqip/dist/sqip.js'

const source = new URL('../public/test.jpg', import.meta.url)
const { content, metadata } = await sqip({
  input: fileURLToPath(source),
  width: 128,
  plugins: [
    { name: 'shapes', options: { numberOfShapes: 4, seed: 1 } },
    'blur',
    'svgo',
    'data-uri'
  ]
})
const out = new URL('../.cache/next-preview/', import.meta.url)
const { css, classNames } = groupPreviews(Array(10).fill(content))
await mkdir(out, { recursive: true })
await writeFile(new URL('preview.css', out), css)
await writeFile(
  new URL('preview.json', out),
  JSON.stringify({
    dataURI: metadata.dataURI,
    blurDataURL: metadata.dataURIBase64,
    classNames
  })
)
