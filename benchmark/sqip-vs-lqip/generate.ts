// Regenerate the pinned placeholder corpus (corpus/<generator>.json.br) from the
// committed photo copies. Only `run.ts --regenerate` calls this; normal runs
// measure the snapshot (primitive and triangle are not deterministic).
import { writeFile } from 'node:fs/promises'

import { encode } from 'blurhash'
import sharp from 'sharp'
import { sqip } from 'sqip'
import SvgoPlugin from 'sqip-plugin-svgo'

import { captureStore } from '../multi-preview/sqip-plugin-capture.ts'
import { type SnapshotEntry, writeSnapshot } from '../multi-preview/snapshot.ts'
import {
  BLURHASH_COMPONENTS,
  FAMILIES,
  LQIP_FORMATS,
  LQIP_OPTIONS,
  LQIP_WIDTHS,
  lqipName,
  PREVIEW_WIDTH
} from './config.ts'
import { CORPUS_DIR, previewHeight } from './corpus.ts'
import { PHOTOS, photoPath } from './photos.ts'
import { BLURHASH_DECODER_PATH } from './strategies.ts'

const CAPTURE = new URL(
  '../multi-preview/sqip-plugin-capture.ts',
  import.meta.url
).href

const svgo = (q16: boolean) =>
  new SvgoPlugin({
    pluginOptions: q16 ? { colorLevels: 16 } : {},
    options: {},
    sqipConfig: { input: '-', plugins: ['svgo'] }
  })

const write = (generator: string, label: string, previews: SnapshotEntry[]) =>
  writeSnapshot({ generator, label, previews }, CORPUS_DIR)

export async function regenerate(only: string[], log: (m: string) => void) {
  const want = (g: string) => only.length === 0 || only.includes(g)
  const dims = await Promise.all(
    PHOTOS.map(async (p) => {
      const { width, height } = await sharp(photoPath(p.id)).metadata()
      return { width: PREVIEW_WIDTH, height: previewHeight(width, height) }
    })
  )

  for (const w of LQIP_WIDTHS)
    for (const f of LQIP_FORMATS) {
      const name = lqipName(w, f)
      if (!want(name)) continue
      const previews = await Promise.all(
        PHOTOS.map(async (p, i) => {
          const buf = await sharp(photoPath(p.id))
            .resize(w)
            .toFormat(f, LQIP_OPTIONS[f])
            .toBuffer()
          return { sourceId: p.id, mimeType: `image/${f}`, content: buf.toString('base64'), ...dims[i] }
        })
      )
      await write(name, `LQIP ${w} px ${f.toUpperCase()}`, previews)
      log(`wrote ${name}`)
    }

  if (want('blurhash')) {
    const previews = await Promise.all(
      PHOTOS.map(async (p, i) => {
        const { data, info } = await sharp(photoPath(p.id))
          .resize(32)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true })
        const hash = encode(new Uint8ClampedArray(data), info.width, info.height, BLURHASH_COMPONENTS.x, BLURHASH_COMPONENTS.y)
        return { sourceId: p.id, mimeType: 'text/x-blurhash', content: Buffer.from(hash).toString('base64'), ...dims[i] }
      })
    )
    const { build } = await import('esbuild') // transitive (astro/vite); only for --regenerate
    const bundled = await build({
      stdin: {
        contents: `import { decode } from 'blurhash'
document.querySelectorAll('canvas[data-bh]').forEach((c) => {
  const x = c.getContext('2d'), i = x.createImageData(c.width, c.height)
  i.data.set(decode(c.dataset.bh, c.width, c.height))
  x.putImageData(i, 0, 0)
})`,
        resolveDir: import.meta.dirname
      },
      bundle: true,
      minify: true,
      format: 'iife',
      write: false
    })
    await writeFile(BLURHASH_DECODER_PATH, bundled.outputFiles[0].text.trim())
    await write('blurhash', `blurhash ${BLURHASH_COMPONENTS.x}×${BLURHASH_COMPONENTS.y}`, previews)
    log('wrote blurhash')
  }

  for (const family of FAMILIES) {
    const stages = family.stages.filter((s) => want(s.generator))
    if (stages.length === 0) continue
    log(`regenerating ${family.name}`)
    const out = stages.map(() => [] as SnapshotEntry[])
    // sequential: primitive is a native binary and the machine is in daily use
    for (const [i, p] of PHOTOS.entries()) {
      const key = `${family.name}:${p.id}`
      const [first, ...rest] = family.plugins
      const result = await sqip({
        // JPEG buffer like multi-preview: triangle fails on WebP input
        input: await sharp(photoPath(p.id)).jpeg({ quality: 90 }).toBuffer(),
        outputFileName: p.id,
        width: PREVIEW_WIDTH,
        plugins: [first, { name: CAPTURE, options: { key } }, ...rest]
      })
      if (Array.isArray(result)) throw new Error('Expected a single sqip result')
      const raw = captureStore().get(key) as Buffer
      stages.forEach((s, k) => {
        const svg = svgo(s.q16).apply(s.from === 'raw' ? raw : result.content)
        out[k][i] = { sourceId: p.id, mimeType: 'image/svg+xml', content: Buffer.from(svg).toString('base64'), ...dims[i] }
      })
    }
    for (const [k, s] of stages.entries()) {
      await write(s.generator, s.label, out[k])
      log(`wrote ${s.generator}`)
    }
  }
}
