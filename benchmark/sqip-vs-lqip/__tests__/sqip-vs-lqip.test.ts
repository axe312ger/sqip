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
import { STRATEGIES, withViewBox } from '../strategies.ts'
import { claims, fillReport } from '../claims.ts'
import { curve, equalBytes } from '../report.ts'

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
    ['sqip-default', 'inline-svg-vb', 'spread', 25],
    ['sqip-default-q16', 'group-previews', 'spread', 25],
    ['logo-grid', 'hoisted-vb', 'adjacent', 5],
    ['pixels3-q16', 'inline-svg-vb', 'spread', 25],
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

describe('inline embeddings scale', () => {
  test('withViewBox adds a viewBox only where the root has none', () => {
    expect(withViewBox('<svg width="300" height="225"><rect/></svg>', 300, 225)).toBe('<svg viewBox="0 0 300 225" width="300" height="225"><rect/></svg>')
    const has = '<svg width="300" height="225" viewBox="0 0 64 48"><path/></svg>'
    expect(withViewBox(has, 300, 225)).toBe(has)
  })

  test('every inline SVG measured in results has a root viewBox', async () => {
    for (const name of ['sqip-default', 'pixels3-q16', 'primitive3-blur-q16', 'logo-grid']) {
      const m = await loadMethod(name)
      for (const s of STRATEGIES.svg.filter((x) => x.name.endsWith('-vb'))) {
        const r = s.render(m.previews, { layout: 'adjacent', n: m.previews.length })
        for (const html of r.perPreview) expect(html.slice(0, html.indexOf('>'))).toMatch(/viewBox=/)
      }
    }
  })
})

describe('REPORT.md', () => {
  const read = (p: string) => readFileSync(path.join(import.meta.dirname, '..', p), 'utf8')
  const report = read('REPORT.md')

  test('its claims blocks are exactly what the pinned results give', () => {
    const browser = JSON.parse(read('results/browser.json'))
    expect(report.match(/<!-- claims:\w+ -->/g)?.length).toBeGreaterThanOrEqual(7)
    expect(fillReport(report, claims(results, browser))).toBe(report)
  })

  test('equal-bytes comparisons never give LQIP a bigger budget than the SQIP point', () => {
    const pts = curve(results, JSON.parse(read('results/browser.json')))
    const lqip = pts.filter((p) => p.family === 'LQIP')
    const pairs = equalBytes(pts)
    expect(pairs.length).toBe(pts.filter((p) => p.family === 'SQIP' && p.front).length)
    for (const { s, l } of pairs) {
      const fit = lqip.filter((x) => x.bytes <= s.bytes)
      if (!l) expect(fit).toEqual([])
      else {
        expect(l.bytes).toBeLessThanOrEqual(s.bytes)
        expect(l.ssim).toBe(Math.max(...fit.map((x) => x.ssim)))
      }
    }
  })

  test('no measured number appears outside the generated blocks', () => {
    const prose = report.replace(/<!-- claims:\w+ -->[\s\S]*?<!-- \/claims -->/g, '')
    // tool versions in the run line are not measurements
    const versions = new Set(['24.18', '0.35', '8.18', '2.63'])
    expect([...new Set(prose.match(/\d+\.\d+/g))].filter((n) => !versions.has(n))).toEqual([])
    expect(prose).not.toMatch(/\d+(\.\d+)? ?(B|ms|%)\b/)
  })
})
