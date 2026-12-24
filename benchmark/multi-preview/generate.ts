// Preview generation: sqip families (only for --regenerate) and fixture generators.
import { availableParallelism } from 'node:os'
import path from 'node:path'

import { sqip } from 'sqip'
import SvgoPlugin from 'sqip-plugin-svgo'

import type { Source } from './corpus.ts'
import { fixturePreviews } from './fixtures.ts'
import { captureStore } from './sqip-plugin-capture.ts'
import {
  readSnapshot,
  type SnapshotEntry,
  snapshotPreviews,
  writeSnapshot
} from './snapshot.ts'
import type { Generator, Preview, SqipFamily, Stage } from './types.ts'

const CAPTURE = path.resolve(import.meta.dirname, 'sqip-plugin-capture.ts')

const svgo = (options: Record<string, unknown>) =>
  new SvgoPlugin({
    pluginOptions: options,
    options: {},
    sqipConfig: { input: '-', plugins: ['svgo'] }
  })

async function pool<T>(items: T[], fn: (item: T, i: number) => Promise<void>) {
  let next = 0
  const workers = Math.max(
    1,
    Math.min(4, Math.floor(availableParallelism() / 2))
  )
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) {
        const i = next++
        await fn(items[i], i)
      }
    })
  )
}

/**
 * Run each family once per source and write one snapshot per generator stage:
 * raw = after the first plugin, chain = whole chain, q16 = the same chain with
 * svgo `colorLevels: 16` applied at the svgo step to the same input.
 */
export async function regenerate(
  families: SqipFamily[],
  generators: Generator[],
  sources: Source[],
  log: (m: string) => void,
  /** Only (re)write these generators' snapshots; the others are compared with their pinned snapshot. */
  only?: string[]
) {
  for (const family of families) {
    const gens = generators.filter(
      (g) => 'family' in g.source && g.source.family === family.name
    )
    if (gens.length === 0) continue
    if (only && !gens.some((g) => only.includes(g.name))) continue
    log(`regenerating ${family.name} (${sources.length} sources)`)
    const out: Record<Stage, SnapshotEntry[]> = { raw: [], chain: [], q16: [] }
    await pool(sources, async (source, i) => {
      const key = `${family.name}:${source.id}`
      const [first, ...rest] = family.plugins
      const result = await sqip({
        input: await source.load(),
        outputFileName: source.id,
        width: family.width,
        plugins: [first, { name: CAPTURE, options: { key } }, ...rest]
      })
      if (Array.isArray(result))
        throw new Error('Expected a single sqip result')
      const { width, height, mimeType } = result.metadata
      const raw = captureStore().get(key) as Buffer
      const pre = result.content
      const entry = (
        content: Buffer,
        mime = 'image/svg+xml'
      ): SnapshotEntry => ({
        sourceId: source.id,
        mimeType: mime,
        content: content.toString('base64'),
        width,
        height
      })
      out.raw[i] = entry(raw)
      out.chain[i] = family.svgo
        ? entry(svgo(family.svgo).apply(pre))
        : entry(pre, mimeType)
      out.q16[i] = family.svgo
        ? entry(svgo({ ...family.svgo, colorLevels: 16 }).apply(pre))
        : entry(pre, mimeType)
    })
    for (const g of gens) {
      if (!('family' in g.source)) continue
      const previews = out[g.source.stage]
      if (only && !only.includes(g.name)) {
        // determinism evidence: does a fresh run reproduce the pinned snapshot?
        const pinned = (await readSnapshot(g.name)).previews
        const same = previews.filter(
          (p, i) => p.content === pinned[i]?.content
        ).length
        log(
          `kept corpus/${g.name}.json.br (fresh run identical for ${same}/${previews.length} previews)`
        )
        continue
      }
      await writeSnapshot({ generator: g.name, label: g.label, previews })
      log(`wrote corpus/${g.name}.json.br`)
    }
  }
}

/** Previews of a generator: the pinned snapshot, or fixtures (+ optional svgo) computed on the fly. */
export async function previewsFor(
  gen: Generator,
  count: number
): Promise<Preview[]> {
  if ('family' in gen.source) return snapshotPreviews(gen.name, count)
  const previews = await fixturePreviews(
    { name: gen.name, fixture: gen.source.fixture },
    count
  )
  const options = gen.source.svgo
  if (!options) return previews
  const plugin = svgo(options)
  return previews.map((p) => ({
    ...p,
    svg: plugin.apply(Buffer.from(p.svg)).toString()
  }))
}
