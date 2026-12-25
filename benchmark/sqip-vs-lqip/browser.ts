// Optional cross-check in a real browser (Playwright is not a dependency):
//   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node benchmark/sqip-vs-lqip/browser.ts
// Renders each method's 25 placeholders at the displayed size in Chromium, scores them
// against the photo like similarity.ts, and times the page render (noisy on a busy machine).
// Writes results/browser.json; not part of --check (browser versions change pixels).
import { writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

import { decode } from 'blurhash'
import sharp from 'sharp'

import { ssim } from '../../scripts/benchmark/metrics.ts'
import { diffPixels } from '../multi-preview/visual.ts'
import { miniUriImg, nativeImg } from '../multi-preview/strategies/baselines.ts'
import { loadMethods, type Method } from './corpus.ts'
import { spread } from './measure.ts'
import { displaySize, referenceRgb } from './similarity.ts'
import { BLURHASH_DECODE_WIDTH, blurhashCanvas } from './strategies.ts'

const require = createRequire(import.meta.url)
const pw = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright')

// SVG as an <img> data URI: inline primitive output has no viewBox and would not scale
const embed = (m: Method) =>
  (m.kind === 'svg' ? miniUriImg : m.kind === 'lqip' ? nativeImg : blurhashCanvas).render(m.previews, { layout: 'adjacent', n: 25 })

function html(m: Method) {
  const r = embed(m)
  const cells = m.previews.map((p, i) => {
    const { width, height } = displaySize(p)
    return `<div class="m" id="m${i}" style="width:${width}px;height:${height}px">${r.perPreview[i]}</div>`
  })
  return `<!doctype html><html><head><style>body{margin:0;background:#fff}.m{position:relative;overflow:hidden}.m>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}</style>${r.head ?? ''}</head><body>${cells.join('')}${r.bodyEnd ?? ''}</body></html>`
}

const browser = await pw.chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 420, height: 800 } })
const out: Record<string, unknown>[] = []
for (const m of await loadMethods()) {
  const doc = html(m)
  const times: number[] = []
  for (let k = 0; k < 3; k++) {
    const t = performance.now()
    await page.setContent(doc, { waitUntil: 'load' })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    times.push(performance.now() - t)
  }
  const s: number[] = []
  const d: number[] = []
  for (const [i, p] of m.previews.entries()) {
    const png = await page.locator(`#m${i}`).screenshot()
    const { width, height } = displaySize(p)
    const rgb = await sharp(png).resize(width, height, { fit: 'fill' }).flatten({ background: '#fff' }).removeAlpha().raw().toBuffer()
    const ref = await referenceRgb(p)
    s.push(ssim(ref, rgb, width, height))
    d.push(diffPixels(ref, rgb).meanAbs)
  }
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  out.push({ method: m.name, ssim: { ...spread(s), mean: mean(s) }, meanAbs: { ...spread(d), mean: mean(d) }, renderMs: spread(times) })
  console.error(`${m.name} ssim ${mean(s).toFixed(3)} render ${spread(times).median.toFixed(0)} ms`)
}
const version = browser.version()
await browser.close()

// blurhash decode cost in Node (same library the page script bundles), 25 canvases at 32 px
const bh = (await loadMethods()).find((m) => m.name === 'blurhash') as Method
const reps: number[] = []
for (let k = 0; k < 20; k++) {
  const t = performance.now()
  for (const p of bh.previews) decode(p.svg, BLURHASH_DECODE_WIDTH, Math.round((BLURHASH_DECODE_WIDTH * p.height) / p.width))
  reps.push(performance.now() - t)
}
await writeFile(
  path.join(import.meta.dirname, 'results/browser.json'),
  JSON.stringify({ browser: `chromium ${version}`, blurhashDecode25Ms: spread(reps), methods: out }, null, 1) + '\n'
)
