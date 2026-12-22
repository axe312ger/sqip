// usage: node plugin-tune.mjs '<preset overrides json>' '<plugin options json>'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import sharp from 'sharp'
import { sqip } from '../../packages/sqip/dist/sqip.js'
import { PRESETS } from '../../packages/sqip-plugin-shapes/dist/sqip-plugin-shapes.js'
import { rasterize, rmse, ssim } from '../../scripts/benchmark/metrics.mjs'
const over = JSON.parse(process.argv[2] || '{}'), opts = JSON.parse(process.argv[3] || '{}')
Object.assign(PRESETS[opts.quality || 'balanced'], over)
const root = join(import.meta.dirname, '..', '..')
const paths = []
for (const d of ['demo/public/original', '__tests__/fixtures']) for (const e of (await readdir(join(root, d))).sort()) if (/\.(jpe?g|png)$/i.test(e)) paths.push(join(root, d, e))
let s = 0, s13 = 0, r = 0, ms = [], raw = 0; const per = []
for (const p of paths) {
  const input = await readFile(p); const m = await sharp(input).metadata()
  const sc = 128 / Math.max(m.width, m.height), tw = Math.round(m.width * sc), th = Math.round(m.height * sc)
  const orig = await rasterize(input, tw, th)
  const t = performance.now()
  const { content } = await sqip({ input, outputFileName: 'x', width: Math.round(m.width * 300 / Math.max(m.width, m.height)), plugins: [{ name: 'shapes', options: { numberOfShapes: 8, ...opts } }] })
  ms.push(performance.now() - t)
  const out = await rasterize(content, tw, th); const v = ssim(orig, out, tw, th)
  s += v; if (!p.includes('transparent')) s13 += v; r += rmse(orig, out); raw += content.length; per.push(v.toFixed(3))
}
ms.sort((a, b) => a - b)
console.log(`${process.argv[2] || '{}'} ${process.argv[3] || '{}'}: ssim14 ${(s / 14).toFixed(4)} ssim13 ${(s13 / 13).toFixed(4)} rmse ${(r / 14).toFixed(2)} medms ${ms[7].toFixed(0)} raw ${(raw / 14).toFixed(0)} | ${per.join(' ')}`)
