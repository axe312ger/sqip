// Marginal transfer cost: page with N previews minus the same page without.
import { buildPage, rng } from '../multi-preview/page.ts'
import { measure, SIZE_KEYS, subtract } from '../multi-preview/sizing.ts'
import type { Layout, Preview, SizeKey, Sizes, Strategy } from '../multi-preview/types.ts'
import { LAYOUTS, NS, ORDER_SEEDS } from './config.ts'
import type { Method } from './corpus.ts'
import { STRATEGIES } from './strategies.ts'

/** Seeded Fisher–Yates permutation of 0..n-1. */
export function order(seed: number, n: number): number[] {
  const rand = rng(seed)
  const idx = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[idx[i], idx[j]] = [idx[j], idx[i]]
  }
  return idx
}

export interface Row {
  method: string
  strategy: string
  layout: Layout
  n: number
  /** Δ bytes per order seed (ORDER_SEEDS order), per size key. */
  delta: Record<SizeKey, number[]>
}

const emptyDelta = () =>
  Object.fromEntries(SIZE_KEYS.map((k) => [k, [] as number[]])) as Record<
    SizeKey,
    number[]
  >

/** The pages of one (layout, n, seed): previews in the seeded order. */
const pick = (previews: Preview[], seed: number, n: number) =>
  order(seed, previews.length)
    .slice(0, n)
    .map((i) => previews[i])

const baseline = new Map<string, Sizes>()
const base = (layout: Layout, n: number, seed: number, previews: Preview[]) => {
  const key = `${layout}:${n}:${seed}`
  if (!baseline.has(key))
    baseline.set(key, measure(buildPage({ previews, layout, rendered: null })))
  return baseline.get(key) as Sizes
}

/** One row: Δ for every order seed. */
export function measureRow(m: Method, s: Strategy, layout: Layout, n: number): Row {
  const row: Row = { method: m.name, strategy: s.name, layout, n, delta: emptyDelta() }
  for (const seed of ORDER_SEEDS) {
    const previews = pick(m.previews, seed, n)
    const rendered = s.render(previews, { layout, n })
    const d = subtract(
      measure(buildPage({ previews, layout, rendered })),
      base(layout, n, seed, previews)
    )
    for (const k of SIZE_KEYS) row.delta[k].push(d[k])
  }
  return row
}

export function measureAll(
  methods: Method[],
  log: (m: string) => void = () => {}
): Row[] {
  const rows: Row[] = []
  for (const m of methods) {
    log(`measuring ${m.name}`)
    for (const s of STRATEGIES[m.kind])
      for (const layout of LAYOUTS)
        for (const n of NS) rows.push(measureRow(m, s, layout, n))
  }
  return rows
}

export interface Spread {
  min: number
  median: number
  max: number
}

export function spread(values: number[]): Spread {
  const v = [...values].sort((a, b) => a - b)
  const mid = v.length >> 1
  const median = v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
  return { min: v[0], median, max: v[v.length - 1] }
}

/** Bytes per image (Δ / N) across orders. */
export const perImage = (row: Row, k: SizeKey): Spread =>
  spread(row.delta[k].map((d) => d / row.n))
