import { readFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import sharp from 'sharp'
import { sqip } from '../../packages/sqip/dist/sqip.js'
import { rasterize, rmse, ssim } from '../../scripts/benchmark/metrics.mjs'
const input = await readFile('demo/public/original/mona-lisa.jpg')
const orig = await rasterize(input, 85, 128)
const heart = 'M.5 .25C.5 .1 .3 0 .2 0 .1 0 0 .1 0 .3 0 .6 .3 .8 .5 1 .7 .8 1 .6 1 .3 1 .1 .9 0 .8 0 .7 0 .5 .1 .5 .25z'
for (const options of [{}, { quality: 'fast' }, { quality: 'best' }, { alpha: 128 }, { shape: 'polygon' }, { shape: 'ellipse' }, { shape: 'custom', path: heart }, { background: '#ffffff00' }]) {
  const t = performance.now()
  const { content } = await sqip({ input, outputFileName: 'x', width: 300, plugins: [{ name: 'shapes', options }] })
  const ms = performance.now() - t
  const out = await rasterize(content, 85, 128)
  console.log(JSON.stringify(options).slice(0, 40), ms.toFixed(0), 'ms', ssim(orig, out, 85, 128).toFixed(3), rmse(orig, out).toFixed(1), content.length)
  if (options.shape === 'custom') { console.log(content.toString().slice(0, 400)); await sharp(content).png().toFile('/tmp/port-heart.png') }
  if (!Object.keys(options).length) console.log(content.toString())
}
