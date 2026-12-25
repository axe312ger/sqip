// SQIP vs LQIP on pages with up to 25 different photos.
//   node benchmark/sqip-vs-lqip/run.ts                 measure the pinned corpus, write results/
//   node benchmark/sqip-vs-lqip/run.ts --check         recompute and compare with results/results.json (exit 1 on drift)
//   node benchmark/sqip-vs-lqip/run.ts --md            rewrite results.md and the demo data from results.json and browser.json
//   node benchmark/sqip-vs-lqip/run.ts --regenerate [generator …]   rebuild corpus/ from the photos, then exit
import { isDeepStrictEqual } from 'node:util'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import {
  DISPLAY_WIDTH,
  LAYOUTS,
  NS,
  ORDER_SEEDS,
  PREVIEW_WIDTH
} from './config.ts'
import { loadMethods } from './corpus.ts'
import { DEMO_DATA, demoData, writeDemoData } from './demo.ts'
import { measureAll } from './measure.ts'
import { type Results, resultsMd } from './report.ts'
import { contactSheet, similarity } from './similarity.ts'

const args = process.argv.slice(2)
const OUT = path.join(import.meta.dirname, 'results')
const JSON_PATH = path.join(OUT, 'results.json')
const log = (m: string) => console.error(m)

if (args[0] === '--regenerate') {
  const { regenerate } = await import('./generate.ts')
  await regenerate(args.slice(1), log)
  process.exit(0)
}

const BROWSER_PATH = path.join(OUT, 'browser.json')
const readBrowser = () =>
  readFile(BROWSER_PATH, 'utf8').then(JSON.parse, () => undefined)

if (args[0] === '--md') {
  // rewrite results.md from results.json (+ browser.json) without measuring
  const { loadMethods } = await import('./corpus.ts')
  const res = JSON.parse(await readFile(JSON_PATH, 'utf8')) as Results
  const methods = await loadMethods()
  await writeFile(path.join(OUT, 'results.md'), resultsMd(res, methods, await readBrowser()))
  await writeDemoData(methods, await readBrowser())
  process.exit(0)
}

const round = (v: number) => Math.round(v * 1e4) / 1e4
const roundSim = <T>(v: T): T =>
  JSON.parse(JSON.stringify(v), (_, x) => (typeof x === 'number' ? round(x) : x))

const methods = await loadMethods()
const results: Results = {
  meta: {
    photos: methods[0].previews.length,
    ns: NS,
    orderSeeds: ORDER_SEEDS,
    layouts: LAYOUTS,
    previewWidth: PREVIEW_WIDTH,
    displayWidth: DISPLAY_WIDTH
  },
  rows: measureAll(methods, log),
  similarity: []
}
for (const m of methods) {
  log(`similarity ${m.name}`)
  results.similarity.push(roundSim(await similarity(m)))
}

if (args[0] === '--check') {
  const pinned = JSON.parse(await readFile(JSON_PATH, 'utf8')) as Results
  const fresh = JSON.parse(JSON.stringify(results)) as Results
  if (!isDeepStrictEqual(pinned, fresh)) {
    for (const [i, r] of fresh.rows.entries())
      if (!isDeepStrictEqual(r, pinned.rows[i]))
        console.error('drift', r.method, r.strategy, r.layout, r.n)
    for (const [i, s] of fresh.similarity.entries())
      if (!isDeepStrictEqual(s, pinned.similarity[i]))
        console.error('drift similarity', s.method)
    console.error('results differ from results/results.json')
    process.exit(1)
  }
  if ((await demoData(methods, await readBrowser())) !== (await readFile(DEMO_DATA, 'utf8'))) {
    console.error('demo-app/src/data/placeholder-compare.json is stale: run node benchmark/sqip-vs-lqip/run.ts --md')
    process.exit(1)
  }
  console.log(`check ok: ${fresh.rows.length} rows, ${fresh.similarity.length} methods match results/results.json, demo data up to date`)
  process.exit(0)
}

await mkdir(OUT, { recursive: true })
await writeFile(JSON_PATH, JSON.stringify(results) + '\n')
await writeFile(path.join(OUT, 'results.md'), resultsMd(results, methods, await readBrowser()))
const SHEET = [
  'lqip-8-webp',
  'lqip-16-webp',
  'lqip-32-webp',
  'lqip-16-avif',
  'blurhash',
  'sqip-default',
  'sqip-default-q16',
  'primitive-noblur',
  'triangle',
  'shapes',
  'pixels',
  'pixels-palette',
  'logo-grid',
  'logo-shapes'
]
const ids = methods[0].previews.map((p) => p.sourceId)
await contactSheet(
  SHEET.map((n) => methods.find((m) => m.name === n) as (typeof methods)[0]),
  [0, 3, 6, 8, 11, 15, 19, 22].map((i) => ids[i]),
  path.join(OUT, 'contact-sheet.webp')
)
await writeDemoData(methods, await readBrowser())
console.log(`wrote results/ (${results.rows.length} rows)`)
