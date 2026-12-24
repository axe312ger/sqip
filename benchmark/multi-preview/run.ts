// Multi-preview HTML transfer-size benchmark.
// Usage: node benchmark/multi-preview/run.ts [--quick] [--browser] [--regenerate]
//   (default)     full run, measured from the pinned corpus snapshot (corpus/*.json.br)
//   --quick       small run (< 1 min), stdout only
//   --regenerate [gen …]  rebuild the corpus snapshot (or only the named generators) from sqip, then exit
//   --browser     real-browser checks (browser/check.ts)
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { bestOf, breakEven, firstWin } from './breakeven.ts'
import {
  BASELINES,
  CANDIDATES,
  CORE,
  FAMILIES,
  FAR,
  FULL,
  GENERATORS,
  QUICK,
  VISUAL_SAMPLE
} from './config.ts'

/** Strategies of a variant generator compared against the original chain's baselines. */
const COMPARE = ['inline-svg', 'group-previews']
import { corpus } from './corpus.ts'
import { previewsFor, regenerate } from './generate.ts'
import { buildPage } from './page.ts'
import { measure, SIZE_KEYS, subtract } from './sizing.ts'
import { countElements } from './svg-tools.ts'
import type {
  Generator,
  Layout,
  Preview,
  SizeKey,
  Sizes,
  Strategy
} from './types.ts'
import { visualDiff } from './visual.ts'

const started = performance.now()
const log = (msg: string) =>
  process.stderr.write(
    `[${((performance.now() - started) / 1000).toFixed(1)}s] ${msg}\n`
  )

if (process.argv.includes('--browser')) {
  await import('./browser/check.ts')
  process.exit(0)
}
if (process.argv.includes('--regenerate')) {
  // --regenerate [generator …]: only those snapshots are rewritten
  const only = process.argv
    .slice(process.argv.indexOf('--regenerate') + 1)
    .filter((a) => !a.startsWith('--'))
  await regenerate(
    FAMILIES,
    GENERATORS,
    await corpus(FULL.corpus),
    log,
    only.length ? only : undefined
  )
  log('done; now run the full benchmark')
  process.exit(0)
}

export interface Row {
  generator: string
  strategy: string
  layout: Layout
  n: number
  page: Sizes
  zero: Sizes
  delta: Sizes
  /** Separately fetched files (external sprite), compressed separately. */
  assets?: Sizes
  requests: number
  domNodes: number
}

const add = (a: Sizes, b: Sizes): Sizes =>
  subtract(a, subtract({ raw: 0, gzip6: 0, gzip9: 0, br5: 0, br11: 0 }, b))

const quick = process.argv.includes('--quick')
const mode = quick ? QUICK : FULL
const count = Math.max(mode.corpus, ...mode.ns)
const generators = GENERATORS.filter((g) => mode.generators.includes(g.name))
const baselineNames = BASELINES.map((b) => b.name)

const previewCache = new Map<string, Preview[]>()
async function previews(name: string): Promise<Preview[]> {
  let p = previewCache.get(name)
  if (!p) {
    const gen = GENERATORS.find((g) => g.name === name) as Generator
    p = await previewsFor(gen, count)
    previewCache.set(name, p)
  }
  return p
}

const strategiesFor = (gen: Generator, ps: Preview[]): Strategy[] =>
  [...BASELINES, ...CANDIDATES]
    .filter(
      (s) =>
        gen.strategies === 'all' ||
        baselineNames.includes(s.name) ||
        CORE.includes(s.name)
    )
    .filter((s) => !s.applies || s.applies(ps))

const rows: Row[] = []
const previewStats: Record<
  string,
  { label: string; count: number; min: number; max: number; mean: number }
> = {}
const visual: Record<
  string,
  Record<
    string,
    { reference: string; meanAbs: number; maxMeanAbs: number; overPct: number }
  >
> = {}

for (const gen of generators) {
  const ps = await previews(gen.name)
  const lens = ps.map((p) =>
    p.raster
      ? Buffer.from(p.raster.base64, 'base64').length
      : Buffer.byteLength(p.svg)
  )
  previewStats[gen.name] = {
    label: gen.label,
    count: lens.length,
    min: Math.min(...lens),
    max: Math.max(...lens),
    mean: Math.round(lens.reduce((a, b) => a + b, 0) / lens.length)
  }
  const strategies = strategiesFor(gen, ps)

  // visual diff of what each strategy delivers vs the reference preview (same source, unoptimised)
  const reference = gen.visualReference ?? gen.name
  const refs = (await previews(reference)).slice(
    0,
    Math.min(VISUAL_SAMPLE, mode.corpus)
  )
  const sample = ps.slice(0, refs.length)
  visual[gen.name] = {}
  for (const strategy of strategies) {
    const { standalone } = strategy.render(sample, {
      layout: 'adjacent',
      n: sample.length
    })
    const diffs = await Promise.all(
      refs.map((r, i) => visualDiff(r.svg, standalone[i], r.width, r.height))
    )
    const mean = (k: 'meanAbs' | 'overPct') =>
      diffs.reduce((a, d) => a + d[k], 0) / diffs.length
    visual[gen.name][strategy.name] = {
      reference,
      meanAbs: +mean('meanAbs').toFixed(2),
      maxMeanAbs: +Math.max(...diffs.map((d) => d.meanAbs)).toFixed(2),
      overPct: +mean('overPct').toFixed(2)
    }
  }
  log(`visual diff ${gen.name}`)

  for (const layout of mode.layouts) {
    const far = layout === 'far'
    const ns = far ? FAR.ns : mode.ns
    const strats = far
      ? strategies.filter(
          (s) =>
            baselineNames.includes(s.name) || FAR.strategies.includes(s.name)
        )
      : strategies
    for (const n of ns) {
      const subset = ps.slice(0, n)
      const zero = measure(
        buildPage({ previews: subset, layout, rendered: null })
      )
      for (const strategy of strats) {
        const rendered = strategy.render(subset, { layout, n })
        const html = buildPage({ previews: subset, layout, rendered })
        const page = measure(html)
        const runtime = rendered.runtimeDom ?? []
        // a decoder replaces one placeholder per preview with its SVG
        const domNodes =
          countElements(html) +
          runtime.reduce((a, m) => a + countElements(m), 0) -
          runtime.length
        const row: Row = {
          generator: gen.name,
          strategy: strategy.name,
          layout,
          n,
          page,
          zero,
          delta: subtract(page, zero),
          requests: 1,
          domNodes
        }
        rows.push(row)
        if (rendered.assets?.length) {
          const assets = rendered.assets
            .map((a) => measure(a.content))
            .reduce(add)
          row.assets = assets
          // first visit: page + separately compressed asset files (+ requests); the row above is the cached visit
          rows.push({
            ...row,
            strategy: `${strategy.name}+asset`,
            page: add(page, assets),
            delta: add(row.delta, assets),
            requests: 1 + rendered.assets.length
          })
        }
      }
    }
    log(`measured ${gen.name}/${layout}`)
  }
}

// Break-even of each candidate vs the best baseline, per generator/layout/compression setting.
const breakEvens: {
  generator: string
  layout: Layout
  candidate: string
  setting: SizeKey
  n: number | null
  firstWin: number | null
}[] = []
const series = (
  generator: string,
  layout: Layout,
  strategy: string,
  key: SizeKey
) =>
  rows
    .filter(
      (r) =>
        r.generator === generator &&
        r.layout === layout &&
        r.strategy === strategy
    )
    .map((r) => ({ n: r.n, bytes: r.delta[key] }))
for (const generator of Object.keys(previewStats)) {
  for (const layout of mode.layouts) {
    const present = new Set(
      rows
        .filter((r) => r.generator === generator && r.layout === layout)
        .map((r) => r.strategy)
    )
    for (const candidate of [...present].filter(
      (s) => !baselineNames.includes(s)
    )) {
      for (const setting of SIZE_KEYS) {
        const best = bestOf(
          baselineNames
            .filter((b) => present.has(b))
            .map((b) => series(generator, layout, b, setting))
        )
        const c = series(generator, layout, candidate, setting)
        breakEvens.push({
          generator,
          layout,
          candidate,
          setting,
          n: breakEven(c, best),
          firstWin: firstWin(c, best)
        })
      }
    }
  }
}

// Variants (colorLevels, svgo on fixtures) against BOTH their own baselines and the
// baselines of the unchanged reference chain, with the baselines named.
interface Comparison {
  generator: string
  strategy: string
  layout: Layout
  setting: SizeKey
  /** Generator whose baselines are compared against. */
  vs: string
  /** Best baseline per measured N, e.g. { 10: 'inline-svg', 100: 'inline-svg' }. */
  baselines: Record<number, string>
  n: number | null
  firstWin: number | null
}
const comparisons: Comparison[] = []
const bestBy = (generator: string, layout: Layout, key: SizeKey) => {
  const byN = new Map<number, Row>()
  for (const r of rows) {
    if (
      r.generator !== generator ||
      r.layout !== layout ||
      !baselineNames.includes(r.strategy)
    )
      continue
    const cur = byN.get(r.n)
    if (!cur || r.delta[key] < cur.delta[key]) byN.set(r.n, r)
  }
  return byN
}
for (const gen of generators.filter((g) => g.visualReference)) {
  const ref = gen.visualReference as string
  if (!previewStats[ref]) continue
  for (const strategy of COMPARE) {
    for (const layout of mode.layouts) {
      for (const setting of SIZE_KEYS) {
        const c = series(gen.name, layout, strategy, setting)
        if (c.length === 0) continue
        // a baseline against its own baselines says nothing
        const against = baselineNames.includes(strategy)
          ? [ref]
          : [ref, gen.name]
        for (const vs of against) {
          const best = bestBy(vs, layout, setting)
          const points = [...best.values()].map((r) => ({
            n: r.n,
            bytes: r.delta[setting]
          }))
          comparisons.push({
            generator: gen.name,
            strategy,
            layout,
            setting,
            vs,
            baselines: Object.fromEntries(
              [...best].map(([n, r]) => [n, r.strategy])
            ),
            n: breakEven(c, points),
            firstWin: firstWin(c, points)
          })
        }
      }
    }
  }
}

const elapsedSeconds = Math.round((performance.now() - started) / 100) / 10
const row = (g: string, l: Layout, n: number, s: string) =>
  rows.find(
    (r) => r.generator === g && r.layout === l && r.n === n && r.strategy === s
  )
const bestBaseline = (g: string, l: Layout, n: number, k: SizeKey) =>
  baselineNames
    .map((b) => row(g, l, n, b))
    .filter((r): r is Row => !!r)
    .reduce((a, b) => (b.delta[k] < a.delta[k] ? b : a))
/** Preview overhead (Δ) as % of the best baseline, and in brackets the change of the whole page transfer. */
const pct = (r: Row | undefined, best: Row, k: SizeKey) => {
  if (!r) return '–'
  const page = (100 * r.page[k]) / best.page[k] - 100
  return `${Math.round((100 * r.delta[k]) / best.delta[k])}% (${page > 0 ? '+' : ''}${page.toFixed(1)}%)`
}

// Markdown
const chainGens = generators
  .filter((g) => g.strategies === 'all')
  .map((g) => g.name)
const variantGens = generators
  .filter((g) => g.strategies === 'core')
  .map((g) => g.name)
const maxN = Math.max(...mode.ns)
const farN = Math.max(...FAR.ns)
const allStrategies = [...new Set(rows.map((r) => r.strategy))]
const md: string[] = []
md.push(`# Multi-preview transfer size (${quick ? 'quick' : 'full'} mode)`, '')
md.push(
  `Generated by \`node benchmark/multi-preview/run.ts${quick ? ' --quick' : ''}\` in ${elapsedSeconds} s (Node ${process.version}) from the pinned corpus snapshot (\`corpus/\`).`,
  ''
)
md.push(
  "Δ = bytes of the page minus the same page with zero previews (isolated preview cost). gz = gzip level, br = brotli quality (text mode). `<name>+asset` = first visit incl. the separately compressed external file; `<name>` alone = cached visit. Layouts: adjacent (cards back to back), spread (3.6–4.4 KB text after each card), far (33.5–35 KB after each card: every preview outside gzip's window of the previous one).",
  ''
)
md.push(
  '## Generators (raw bytes per preview)',
  '',
  '| generator | produced by | count | min | mean | max |',
  '|---|---|--:|--:|--:|--:|'
)
for (const [g, s] of Object.entries(previewStats))
  md.push(
    `| ${g} | ${s.label} | ${s.count} | ${s.min} | ${s.mean} | ${s.max} |`
  )

const matrix = (k: SizeKey, layout: Layout, n: number) => {
  md.push(
    '',
    `## Δ${k} at N=${n}, ${layout}: preview overhead as % of best baseline (whole-page change in brackets)`,
    ''
  )
  md.push(
    `| strategy | ${chainGens.join(' | ')} |`,
    `|---|${chainGens.map(() => '--:').join('|')}|`
  )
  md.push(
    `| *best baseline: Δ / whole page bytes* | ${chainGens.map((g) => `${bestBaseline(g, layout, n, k).delta[k]} / ${bestBaseline(g, layout, n, k).page[k]} (${bestBaseline(g, layout, n, k).strategy})`).join(' | ')} |`
  )
  for (const s of allStrategies) {
    if (!chainGens.some((g) => row(g, layout, n, s))) continue
    md.push(
      `| ${s} | ${chainGens.map((g) => pct(row(g, layout, n, s), bestBaseline(g, layout, n, k), k)).join(' | ')} |`
    )
  }
}
for (const k of ['br11', 'gzip9'] as const) {
  for (const layout of mode.layouts)
    matrix(k, layout, layout === 'far' ? farN : maxN)
}

if (variantGens.length) {
  md.push(
    '',
    '## Generator variants vs their chain (best baseline Δ, br11 / gz9)',
    ''
  )
  md.push(
    'Each variant comes from the same sqip run per source as its reference chain (raw = output of the first plugin; q16 = the chain with sqip-plugin-svgo `colorLevels: 16` at the svgo step).',
    ''
  )
  const cols: [Layout, number][] = mode.layouts.flatMap(
    (l): [Layout, number][] =>
      l === 'far'
        ? [[l, farN]]
        : mode.ns.filter((n) => n >= 10).map((n): [Layout, number] => [l, n])
  )
  md.push(
    `| generator | vs | ${cols.map(([l, n]) => `${l} N=${n}`).join(' | ')} | visual diff vs reference |`,
    `|---|---|${cols.map(() => '--:').join('|')}|--:|`
  )
  for (const g of variantGens) {
    const gen = generators.find((x) => x.name === g) as Generator
    const ref =
      gen.visualReference ?? ('family' in gen.source ? gen.source.family : g)
    const cells = cols.map(([l, n]) => {
      const a = bestBaseline(g, l, n, 'br11')
      const b = bestBaseline(g, l, n, 'gzip9')
      const ra = row(ref, l, n, 'inline-svg')
        ? bestBaseline(ref, l, n, 'br11')
        : null
      const rb = row(ref, l, n, 'inline-svg')
        ? bestBaseline(ref, l, n, 'gzip9')
        : null
      const rel =
        ra && rb
          ? ` (${Math.round((100 * a.delta.br11) / ra.delta.br11 - 100)}% / ${Math.round((100 * b.delta.gzip9) / rb.delta.gzip9 - 100)}%)`
          : ''
      return `${a.delta.br11} / ${b.delta.gzip9}${rel}`
    })
    const v = visual[g]['inline-svg']
    md.push(
      `| ${g} | ${ref} | ${cells.join(' | ')} | ${gen.visualReference ? `${v.meanAbs} / ${v.overPct}%` : '–'} |`
    )
  }
}

md.push(
  '',
  `## Visual diff vs unoptimised preview (mean abs RGB 0–255 / % pixels off by > 16; first ${Math.min(VISUAL_SAMPLE, mode.corpus)} previews; payload decoded from the page)`,
  ''
)
md.push(
  `| strategy | ${chainGens.join(' | ')} |`,
  `|---|${chainGens.map(() => '--:').join('|')}|`
)
for (const s of allStrategies.filter((s) => !s.endsWith('+asset'))) {
  if (!chainGens.some((g) => visual[g]?.[s])) continue
  md.push(
    `| ${s} | ${chainGens.map((g) => (visual[g][s] ? `${visual[g][s].meanAbs} / ${visual[g][s].overPct}%` : '–')).join(' | ')} |`
  )
}

md.push(
  '',
  `## DOM elements per page (N=${maxN}, adjacent; decoder counts the SVG it inserts)`,
  ''
)
md.push(
  `| strategy | ${chainGens.join(' | ')} |`,
  `|---|${chainGens.map(() => '--:').join('|')}|`
)
for (const s of allStrategies.filter((s) => !s.endsWith('+asset'))) {
  if (!chainGens.some((g) => row(g, 'adjacent', maxN, s))) continue
  md.push(
    `| ${s} | ${chainGens.map((g) => row(g, 'adjacent', maxN, s)?.domNodes ?? '–').join(' | ')} |`
  )
}

const be = (g: string, l: Layout, c: string, k: SizeKey) => {
  const b = breakEvens.find(
    (x) =>
      x.generator === g &&
      x.layout === l &&
      x.candidate === c &&
      x.setting === k
  )
  if (!b) return ''
  return b.n === null ? '–' : `${b.n} (${b.firstWin})`
}
for (const layout of mode.layouts) {
  md.push(
    '',
    `## Break-even N vs best baseline, ${layout} (Δbr11 / Δgz9; interpolated estimate (first measured win))`,
    ''
  )
  md.push(
    `| candidate | ${chainGens.join(' | ')} |`,
    `|---|${chainGens.map(() => '--:').join('|')}|`
  )
  for (const c of allStrategies.filter((s) => !baselineNames.includes(s))) {
    if (!chainGens.some((g) => be(g, layout, c, 'br11'))) continue
    md.push(
      `| ${c} | ${chainGens.map((g) => `${be(g, layout, c, 'br11') || '·'} / ${be(g, layout, c, 'gzip9') || '·'}`).join(' | ')} |`
    )
  }
}
md.push(
  '',
  '`–` = never below the best baseline within the measured N; `·` = not measured. The interpolated N is an estimate between measured N (see breakeven.ts), not a bound; the first measured win is in brackets. All rows: `results.json`.'
)

if (comparisons.length) {
  md.push(
    '',
    '## Variants vs the original and their own baselines (break-even estimate (first measured win), br11 / gz9)',
    '',
    'Each variant (e.g. `primitive-q16` = the chain with `colorLevels: 16`) is compared with the best baseline of the unchanged chain (`vs` = reference) and with its own quantised baselines. The best baseline per measured N is named.',
    ''
  )
  md.push(
    '| variant | strategy | layout | vs | best baseline | br11 | gz9 |',
    '|---|---|---|---|---|--:|--:|'
  )
  const cell = (c: Comparison | undefined) =>
    c ? (c.n === null ? '–' : `${c.n} (${c.firstWin})`) : '·'
  const names = (c: Comparison) =>
    [...new Set(Object.values(c.baselines))].join(', ')
  for (const c of comparisons.filter((x) => x.setting === 'br11')) {
    const gz = comparisons.find(
      (x) =>
        x.generator === c.generator &&
        x.strategy === c.strategy &&
        x.layout === c.layout &&
        x.vs === c.vs &&
        x.setting === 'gzip9'
    )
    md.push(
      `| ${c.generator} | ${c.strategy} | ${c.layout} | ${c.vs}${c.vs === c.generator ? ' (own)' : ' (original)'} | ${names(c)} | ${cell(c)} | ${cell(gz)} |`
    )
  }
}

const markdown = md.join('\n') + '\n'
process.stdout.write(markdown)

if (!quick) {
  const dir = path.resolve(import.meta.dirname, 'results')
  await mkdir(dir, { recursive: true })
  const json = {
    mode: 'full',
    node: process.version,
    elapsedSeconds,
    ns: mode.ns,
    farNs: FAR.ns,
    previewStats,
    visual,
    rows,
    breakEvens,
    comparisons
  }
  await writeFile(
    path.join(dir, 'results.json'),
    JSON.stringify(json, null, 2) + '\n'
  )
  await writeFile(path.join(dir, 'results.md'), markdown)
  log(`wrote ${path.relative(process.cwd(), dir)}/results.{json,md}`)
}
log('done')
