// SQIP vs LQIP on pages with up to 25 different photos.
//   node benchmark/sqip-vs-lqip/run.ts                 measure the pinned corpus, write results/
//   node benchmark/sqip-vs-lqip/run.ts --check         recompute and compare with results/results.json (exit 1 on drift)
//   node benchmark/sqip-vs-lqip/run.ts --md            rewrite results.md and the demo data from results.json and browser.json
//   node benchmark/sqip-vs-lqip/run.ts --regenerate [generator …]   rebuild corpus/ from the photos, then exit
import { availableParallelism } from 'node:os'
import { isDeepStrictEqual } from 'node:util'
import { Worker } from 'node:worker_threads'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import {
  DISPLAY_WIDTH,
  LAYOUTS,
  NS,
  ORDER_SEEDS,
  PREVIEW_WIDTH
} from './config.ts'
import { loadMethods, METHOD_NAMES } from './corpus.ts'
import { DEMO_DATA, demoData, writeDemoData } from './demo.ts'
import { claims, fillReport } from './claims.ts'
import { factsMd } from './facts.ts'
import { curve, curveSvg, type Results, resultsMd } from './report.ts'
import { contactSheet } from './similarity.ts'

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
const FACTS_PATH = path.join(OUT, 'facts.md')
const REPORT_PATH = path.join(import.meta.dirname, 'REPORT.md')
const writeReport = async (res: Results, browser: Awaited<ReturnType<typeof readBrowser>>) =>
  writeFile(REPORT_PATH, fillReport(await readFile(REPORT_PATH, 'utf8'), claims(res, browser)))
const readBrowser = () =>
  readFile(BROWSER_PATH, 'utf8').then(JSON.parse, (error) => {
    // Optional, but an unreadable file must not silently replace its numbers
    if (error.code !== 'ENOENT') throw error
  })

if (args[0] === '--md') {
  // rewrite results.md from results.json (+ browser.json) without measuring
  const { loadMethods } = await import('./corpus.ts')
  const res = JSON.parse(await readFile(JSON_PATH, 'utf8')) as Results
  const methods = await loadMethods()
  await writeFile(path.join(OUT, 'results.md'), resultsMd(res, methods, await readBrowser()))
  await writeFile(path.join(OUT, 'curve.svg'), curveSvg(curve(res, await readBrowser())))
  await writeFile(FACTS_PATH, factsMd(res, await readBrowser()))
  await writeReport(res, await readBrowser())
  await writeDemoData(methods, await readBrowser())
  process.exit(0)
}

/** Methods are measured in parallel workers (brotli 11 dominates), each pulling the next method; rows keep METHOD_NAMES order. */
async function measureParallel(names: string[]) {
  type Done = { rows: Results['rows']; sim: Results['similarity'][0] }
  const done = new Map<string, Done>()
  const queue = [...names]
  await Promise.all(
    Array.from({ length: Math.min(names.length, availableParallelism()) }, () =>
      new Promise<void>((resolve, reject) => {
        const w = new Worker(new URL('./worker.ts', import.meta.url))
        const next = () => {
          const name = queue.shift()
          if (name) w.postMessage(name)
          else w.terminate().then(() => resolve(), reject)
        }
        w.on('message', (m) => {
          if (!m.ready) {
            done.set(m.name, m)
            log(`measured ${m.name} (${done.size}/${names.length})`)
          }
          next()
        })
        w.on('error', reject)
      })
    )
  )
  return {
    rows: names.flatMap((n) => (done.get(n) as Done).rows),
    similarity: names.map((n) => (done.get(n) as Done).sim)
  }
}

const methods = await loadMethods()
const measured = await measureParallel(METHOD_NAMES)
const results: Results = {
  meta: {
    photos: methods[0].previews.length,
    ns: NS,
    orderSeeds: ORDER_SEEDS,
    layouts: LAYOUTS,
    previewWidth: PREVIEW_WIDTH,
    displayWidth: DISPLAY_WIDTH
  },
  rows: measured.rows,
  similarity: measured.similarity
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
  const report = await readFile(REPORT_PATH, 'utf8')
  if (fillReport(report, claims(fresh, await readBrowser())) !== report) {
    console.error('REPORT.md claims blocks differ from the data: run node benchmark/sqip-vs-lqip/run.ts --md')
    process.exit(1)
  }
  if (factsMd(fresh, await readBrowser()) !== (await readFile(FACTS_PATH, 'utf8'))) {
    console.error('results/facts.md is stale: run node benchmark/sqip-vs-lqip/run.ts --md')
    process.exit(1)
  }
  if ((await demoData(methods, await readBrowser())) !== (await readFile(DEMO_DATA, 'utf8'))) {
    console.error('demo-app/src/data/placeholder-compare.json is stale: run node benchmark/sqip-vs-lqip/run.ts --md')
    process.exit(1)
  }
  console.log(`check ok: ${fresh.rows.length} rows, ${fresh.similarity.length} methods match results/results.json, REPORT claims, facts and demo data up to date`)
  process.exit(0)
}

await mkdir(OUT, { recursive: true })
await writeFile(JSON_PATH, JSON.stringify(results) + '\n')
await writeFile(path.join(OUT, 'results.md'), resultsMd(results, methods, await readBrowser()))
await writeFile(path.join(OUT, 'curve.svg'), curveSvg(curve(results, await readBrowser())))
await writeFile(FACTS_PATH, factsMd(results, await readBrowser()))
await writeReport(results, await readBrowser())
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
  'shapes4-q16',
  'shapes2-q16',
  'primitive3-blur-q16',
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
