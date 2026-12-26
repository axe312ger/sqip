// Similarity in Chromium with and without one shared blur filter on the placeholders:
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node benchmark/sqip-vs-lqip/soft.ts
// Two scores per method: at the displayed 400 px, and for the overall look with photo and
// placeholder first shrunk to 48 px, where only large areas and colours are left.
// Writes results/soft.json; like browser.ts not part of --check.
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

import sharp from 'sharp'

import { ssim } from '../../scripts/benchmark/metrics.ts'
import { miniUriImg, nativeImg } from '../multi-preview/strategies/baselines.ts'
import { loadMethods, type Method } from './corpus.ts'
import { displaySize, referenceRgb } from './similarity.ts'
import { blurhashCanvas, SOFT_FILTER } from './strategies.ts'

export const LOOK_WIDTH = 48
export interface SoftScores {
  method: string
  plain: { ssim: number; look: number }
  soft: { ssim: number; look: number }
}

function html(m: Method, soft: boolean) {
  const embed = m.kind === 'svg' ? miniUriImg : m.kind === 'lqip' ? nativeImg : blurhashCanvas
  const r = embed.render(m.previews, { layout: 'adjacent', n: m.previews.length })
  const cells = m.previews.map((p, i) => {
    const { width, height } = displaySize(p)
    return `<div class="m" id="m${i}" style="width:${width}px;height:${height}px">${r.perPreview[i]}</div>`
  })
  const blur = soft ? '.m>*{filter:url(#soft)}' : ''
  return `<!doctype html><style>body{margin:0;background:#fff}.m{position:relative;overflow:hidden}.m>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}${blur}</style>${soft ? SOFT_FILTER : ''}${cells.join('')}${r.bodyEnd ?? ''}`
}

const shrink = (rgb: Buffer, width: number, height: number, h: number) =>
  sharp(rgb, { raw: { width, height, channels: 3 } })
    .resize(LOOK_WIDTH, h, { fit: 'fill' })
    .raw()
    .toBuffer()

const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const browser = await pw.chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 420, height: 800 } })

async function score(m: Method, soft: boolean) {
  await page.setContent(html(m, soft), { waitUntil: 'load' })
  const sum = { ssim: 0, look: 0 }
  for (const [i, p] of m.previews.entries()) {
    const { width, height } = displaySize(p)
    const png = await page.locator(`#m${i}`).screenshot()
    const rgb = await sharp(png).resize(width, height, { fit: 'fill' }).removeAlpha().raw().toBuffer()
    const ref = await referenceRgb(p)
    const h = Math.round((LOOK_WIDTH * height) / width)
    sum.ssim += ssim(ref, rgb, width, height)
    sum.look += ssim(await shrink(ref, width, height, h), await shrink(rgb, width, height, h), LOOK_WIDTH, h)
  }
  return { ssim: sum.ssim / m.previews.length, look: sum.look / m.previews.length }
}

const methods: SoftScores[] = []
for (const m of await loadMethods()) {
  methods.push({ method: m.name, plain: await score(m, false), soft: await score(m, true) })
  console.error(m.name)
}
const version = browser.version()
await browser.close()
await writeFile(
  path.join(import.meta.dirname, 'results/soft.json'),
  JSON.stringify({ browser: `Chromium ${version}`, lookWidth: LOOK_WIDTH, methods }, null, 1) + '\n'
)
