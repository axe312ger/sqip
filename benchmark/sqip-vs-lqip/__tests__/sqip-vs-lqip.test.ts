// The published numbers must be reproducible from the pinned corpus alone (no sqip run, no network).
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

import { ssim } from '../../../scripts/benchmark/metrics.ts'
import { NS, ORDER_SEEDS } from '../config.ts'
import { loadMethod, METHOD_NAMES } from '../corpus.ts'
import { measureRow, order, perImage, type Row, spread } from '../measure.ts'
import { PHOTOS } from '../photos.ts'
import type { Results } from '../report.ts'
import { STRATEGIES } from '../strategies.ts'

const results = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../results/results.json'), 'utf8')
) as Results

describe('corpus', () => {
  test('25 photos, at least 14 from Unsplash with credits and checksums', () => {
    expect(PHOTOS).toHaveLength(25)
    const unsplash = PHOTOS.filter((p) => p.origin === 'unsplash')
    expect(unsplash.length).toBeGreaterThanOrEqual(14)
    for (const p of unsplash) {
      expect(p.photographer).toBeTruthy()
      expect(p.page).toMatch(/^https:\/\/unsplash\.com\/photos\//)
      expect(p.licence).toMatch(/Unsplash License/)
      expect(p.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(p.download).toMatch(/^https:\/\/images\.unsplash\.com\//)
    }
    for (const p of PHOTOS.filter((x) => x.origin === 'demo')) {
      expect(p.sha256).toMatch(/^[0-9a-f]{64}$/)
      expect(p.provenance).toBeTruthy()
      expect(p.licence).toBeTruthy()
    }
  })

  test('every method has one preview per photo, in photos.json order', async () => {
    for (const name of METHOD_NAMES) {
      const m = await loadMethod(name)
      expect(m.previews.map((p) => p.sourceId)).toEqual(PHOTOS.map((p) => p.id))
    }
  })
})

describe('measurement', () => {
  test('order() is a seeded permutation', () => {
    const o = order(3, 25)
    expect([...o].sort((a, b) => a - b)).toEqual([...Array(25).keys()])
    expect(order(3, 25)).toEqual(o)
    expect(order(4, 25)).not.toEqual(o)
  })

  test('spread() gives min, median and max', () => {
    expect(spread([3, 1, 2])).toEqual({ min: 1, median: 2, max: 3 })
    expect(spread([4, 1, 2, 3])).toEqual({ min: 1, median: 2.5, max: 4 })
  })

  test('results.json covers every method, embedding, layout, N and order', () => {
    const expected = METHOD_NAMES.reduce(
      (n, name) => n + STRATEGIES[name.startsWith('lqip-') ? 'lqip' : name === 'blurhash' ? 'blurhash' : 'svg'].length * 2 * NS.length,
      0
    )
    expect(results.rows).toHaveLength(expected)
    for (const r of results.rows) expect(r.delta.br11).toHaveLength(ORDER_SEEDS.length)
  })

  test.each([
    ['lqip-16-webp', 'native-img', 'adjacent', 25],
    ['blurhash', 'canvas-js', 'spread', 10],
    ['sqip-default', 'inline-svg', 'spread', 25],
    ['sqip-default-q16', 'group-previews', 'spread', 25],
    ['logo-grid', 'hoisted', 'adjacent', 5],
    ['shapes3-q16', 'group-previews', 'spread', 25],
    ['primitive4-blur', 'mini-uri-img', 'adjacent', 10],
    ['lqip-12-webp', 'native-img', 'spread', 25]
  ] as const)('%s / %s / %s / N=%i is recomputed from the snapshot', async (name, strategy, layout, n) => {
    const m = await loadMethod(name)
    const s = STRATEGIES[m.kind].find((x) => x.name === strategy)
    if (!s) throw new Error(strategy)
    const pinned = results.rows.find(
      (r) => r.method === name && r.strategy === strategy && r.layout === layout && r.n === n
    ) as Row
    expect(measureRow(m, s, layout, n)).toEqual(pinned)
    expect(perImage(pinned, 'br11').median).toBeGreaterThan(0)
  }, 60_000) // brotli 11 on 6 pages; slow when the other benchmark suites run in parallel
})

describe('ssim', () => {
  const flat = (v: number, n = 16 * 16 * 3) => new Uint8Array(n).fill(v)
  test('identical images score 1, different ones less', () => {
    expect(ssim(flat(120), flat(120), 16, 16)).toBeCloseTo(1, 10)
    expect(ssim(flat(120), flat(30), 16, 16)).toBeLessThan(0.5)
  })
})
