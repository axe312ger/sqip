import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, basename } from 'node:path'
import { performance } from 'node:perf_hooks'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { rasterize, rmse, ssim, svgMetrics } from '../../scripts/benchmark/metrics.mjs'
import { loadLevel, generate, resetLevels, toSvg, hashStr, dims } from './lib.mjs'

const root = join(import.meta.dirname, '..', '..')
const KINDS = ['tri', 'rect', 'ell']
const base = { kinds: KINDS, alphas: [0.5], q: 1, K: 100, seeds: 12 }
export const APPROACHES = {
  'A64': { work: [64], cfg: { ...base, methods: ['A'], ages: [100], K: 300 } },
  'A128': { work: [128], cfg: { ...base, methods: ['A'], ages: [100], K: 300 } },
  'B64': { work: [64], cfg: { ...base, methods: ['B'], ages: [60], K: 150 } },
  'B128': { work: [128], cfg: { ...base, methods: ['B'], ages: [60], K: 150 } },
  'C64': { work: [64], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30 } },
  'C128': { work: [128], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30 } },
  'BC64': { work: [64], cfg: { ...base, methods: ['BC'], ages: [60], seeds: 30, K: 100 } },
  'C64a': { work: [64], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30, alphas: [0.3, 0.5, 0.8, 1] } },
  'C64p': { work: [64], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30, alphas: [0.3, 0.5, 0.8, 1], polish: 3, polishAge: 100, polishFresh: true } },
  'BC64p': { work: [64], cfg: { ...base, methods: ['BC'], ages: [60], seeds: 30, K: 100, alphas: [0.3, 0.5, 0.8, 1], polish: 3, polishAge: 100, polishFresh: true } },
  'C128p': { work: [128], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30, alphas: [0.3, 0.5, 0.8, 1], polish: 3, polishAge: 100, polishFresh: true } },
  'CD64p': { work: [32, 64], cfg: { ...base, methods: ['C'], ages: [60, 20], seeds: 30, alphas: [0.3, 0.5, 0.8, 1], polish: 3, polishAge: 100, polishFresh: true } },
  'C64o': { work: [64], cfg: { ...base, methods: ['C'], ages: [60], seeds: 30, alphas: [1], polish: 3, polishAge: 100, polishFresh: true } },
  'D64': { work: [32, 64], cfg: { ...base, methods: ['A'], ages: [80, 20], K: 300 } },
  'D128': { work: [32, 128], cfg: { ...base, methods: ['A'], ages: [80, 20], K: 300 } },
  'BD64': { work: [32, 64], cfg: { ...base, methods: ['B'], ages: [60, 20], K: 150 } },
  'BD128': { work: [32, 64, 128], cfg: { ...base, methods: ['B'], ages: [60, 20, 10], K: 150 } },
  'CD64': { work: [32, 64], cfg: { ...base, methods: ['C'], ages: [60, 20], seeds: 30 } },
  'CD128': { work: [32, 64, 128], cfg: { ...base, methods: ['C'], ages: [60, 20, 10], seeds: 30 } }
}
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length

export async function listImages() {
  const paths = []
  for (const dir of ['demo/public/original', '__tests__/fixtures'])
    for (const e of (await readdir(join(root, dir))).sort()) if (/\.(jpe?g|png)$/i.test(e)) paths.push(`${dir}/${e}`)
  return paths
}
export async function prepare(path, sizes) {
  const input = await readFile(join(root, path))
  const meta = await sharp(input).metadata()
  const [tw, th] = dims(meta.width, meta.height, 128)
  const original = await rasterize(input, tw, th)
  const levels = {}
  for (const s of sizes) levels[s] = await loadLevel(input, s)
  return { input, tw, th, original, levels }
}
export async function score(svg, prep) {
  const out = await rasterize(Buffer.from(svg), prep.tw, prep.th)
  return { ssim: ssim(prep.original, out, prep.tw, prep.th), rmse: rmse(prep.original, out), ...svgMetrics(svg) }
}
export function runApproach(prep, name, N, path, opts = {}) {
  const a = APPROACHES[name]
  const lv = a.work.map((s) => prep.levels[s])
  resetLevels(lv)
  const cfg = { ...a.cfg, ...(opts.cfg || {}) }
  const t0 = performance.now()
  const res = generate(lv, N, cfg, hashStr(path) + N)
  const svg = toSvg(res, opts.svg || {})
  return { res, svg, ms: performance.now() - t0 }
}

async function main() {
  const { values } = parseArgs({ options: { N: { type: 'string', default: '8' }, reps: { type: 'string', default: '2' },
    approaches: { type: 'string' }, images: { type: 'string' }, out: { type: 'string' }, primitive: { type: 'boolean' } } })
  const N = Number(values.N), reps = Number(values.reps)
  const names = values.approaches ? values.approaches.split(',') : Object.keys(APPROACHES)
  let images = await listImages()
  if (values.images) images = images.filter((p) => values.images.split(',').some((t) => p.includes(t)))
  const sizes = [...new Set(names.flatMap((n) => APPROACHES[n]?.work ?? []))]
  const rows = {}
  const all = values.primitive ? [...names, 'primitive'] : names
  const { sqip } = values.primitive ? await import(join(root, 'packages/sqip/dist/sqip.js').replace(/sqip\.js$/, 'sqip.js')) : {}
  for (const path of images) {
    const prep = await prepare(path, sizes)
    const samples = Object.fromEntries(all.map((n) => [n, []]))
    for (let rep = 0; rep < reps; rep++) {
      for (let i = 0; i < all.length; i++) {
        const name = all[(rep + i) % all.length]
        let r
        if (name === 'primitive') {
          const t0 = performance.now()
          const [iw] = dims((await sharp(prep.input).metadata()).width, (await sharp(prep.input).metadata()).height, 300)
          const { content } = await sqip({ input: prep.input, outputFileName: 'x', width: iw, plugins: [{ name: 'primitive', options: { numberOfPrimitives: N } }] })
          r = { svg: content, ms: performance.now() - t0 }
        } else r = runApproach(prep, name, N, path)
        samples[name].push({ ms: r.ms, ...(rep === 0 ? await score(r.svg, prep) : {}) })
      }
    }
    for (const name of all) {
      const s = samples[name]
      ;(rows[name] ??= []).push({ img: basename(path), ...s[0], ms: median(s.map((x) => x.ms)) })
    }
    console.error('done', basename(path))
  }
  const summary = all.map((name) => {
    const r = rows[name]
    return { name, N, ssim: mean(r.map((x) => x.ssim)), rmse: mean(r.map((x) => x.rmse)), ms: median(r.map((x) => x.ms)), raw: mean(r.map((x) => x.rawBytes)), gz: mean(r.map((x) => x.gzipBytes)), el: mean(r.map((x) => x.elements)) }
  })
  console.log('| approach | N | SSIM | RMSE | median ms | raw B | gzip B | elements |\n|---|--:|--:|--:|--:|--:|--:|--:|')
  for (const s of summary) console.log(`| ${s.name} | ${s.N} | ${s.ssim.toFixed(4)} | ${s.rmse.toFixed(2)} | ${s.ms.toFixed(0)} | ${s.raw.toFixed(0)} | ${s.gz.toFixed(0)} | ${s.el.toFixed(1)} |`)
  if (values.out) await writeFile(values.out, JSON.stringify({ summary, rows }, null, 1))
}
if (process.argv[1] === import.meta.filename) main().catch((e) => { console.error(e); process.exitCode = 1 })
