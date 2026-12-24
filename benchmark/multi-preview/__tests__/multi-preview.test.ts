import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

import { describe, expect, test } from 'vitest'

import { bestOf, breakEven } from '../breakeven.ts'
import { toPreview } from '../preview.ts'
import { buildPage, MEDIA_OPEN, SPREAD_FILLER_MIN } from '../page.ts'
import { measure, subtract } from '../sizing.ts'
import { base64Img, inlineSvg, miniUriImg } from '../strategies/baselines.ts'
import type { Preview } from '../types.ts'

const svg = readFileSync(
  path.resolve(
    import.meta.dirname,
    '../../../__tests__/fixtures/beach-sqip.svg'
  ),
  'utf8'
)
const previews: Preview[] = Array.from({ length: 10 }, (_, i) => ({
  sourceId: `src${i}`,
  // vary colour so previews are distinct
  svg: svg.replace('#718d95', `#71${(16 + i).toString(16)}95`),
  width: 1024,
  height: 640
}))

describe('sizing', () => {
  test('measures raw and compressed sizes', () => {
    const html = '<p>hello world</p>'.repeat(200)
    const s = measure(html)
    expect(s.raw).toBe(Buffer.byteLength(html))
    expect(s.gzip6).toBe(gzipSync(html, { level: 6 }).length)
    for (const k of ['gzip6', 'gzip9', 'br5', 'br11'] as const) {
      expect(s[k]).toBeGreaterThan(0)
      expect(s[k]).toBeLessThan(s.raw)
    }
    expect(s.br11).toBeLessThanOrEqual(s.br5)
  })

  test('subtract gives per-key deltas', () => {
    const a = { raw: 10, gzip6: 9, gzip9: 8, br5: 7, br11: 6 }
    expect(
      subtract(a, { raw: 1, gzip6: 1, gzip9: 1, br5: 1, br11: 1 })
    ).toEqual({ raw: 9, gzip6: 8, gzip9: 7, br5: 6, br11: 5 })
  })
})

describe('page builder', () => {
  const count = (html: string, s: string) => html.split(s).length - 1

  test.each(['adjacent', 'spread'] as const)(
    '%s: one card and preview per source',
    (layout) => {
      const rendered = base64Img.render(previews, { layout, n: 10 })
      const html = buildPage({ previews, layout, rendered })
      expect(count(html, MEDIA_OPEN)).toBe(10)
      expect(count(html, 'data:image/svg+xml;base64,')).toBe(10)
      expect(count(html, '<img loading="lazy" src="img/')).toBe(10)
      expect(html.startsWith('<!doctype html>')).toBe(true)
    }
  )

  test('zero-preview page has the same cards without preview markup', () => {
    const html = buildPage({ previews, layout: 'spread', rendered: null })
    expect(count(html, MEDIA_OPEN)).toBe(10)
    expect(count(html, 'data:')).toBe(0)
    const full = buildPage({
      previews,
      layout: 'spread',
      rendered: base64Img.render(previews, { layout: 'spread', n: 10 })
    })
    // only preview markup differs
    expect(full.replace(/<img src="data:[^"]+"[^>]*>/g, '')).toBe(html)
  })

  test('is deterministic', () => {
    const a = buildPage({ previews, layout: 'spread', rendered: null })
    expect(buildPage({ previews, layout: 'spread', rendered: null })).toBe(a)
  })

  test('spread filler pushes previews beyond the gzip window at N = 10', () => {
    const html = buildPage({
      previews,
      layout: 'spread',
      rendered: inlineSvg.render(previews, { layout: 'spread', n: 10 })
    })
    const offsets: number[] = []
    for (
      let i = html.indexOf(MEDIA_OPEN);
      i >= 0;
      i = html.indexOf(MEDIA_OPEN, i + 1)
    )
      offsets.push(i)
    expect(offsets).toHaveLength(10)
    for (let i = 1; i < offsets.length; i++)
      expect(offsets[i] - offsets[i - 1]).toBeGreaterThan(SPREAD_FILLER_MIN)
    expect(offsets[9] - offsets[0]).toBeGreaterThan(32 * 1024)
    // adjacent stays close
    const adj = buildPage({ previews, layout: 'adjacent', rendered: null })
    expect(adj.length).toBeLessThan(html.length / 5)
  })

  test('filler is not trivially compressible', () => {
    const html = buildPage({ previews, layout: 'spread', rendered: null })
    expect(measure(html).gzip9 / html.length).toBeGreaterThan(0.25)
  })
})

describe('break-even', () => {
  test('interpolates the zero crossing and rounds up', () => {
    const best = [1, 10, 50, 100].map((n) => ({ n, bytes: 100 * n }))
    // candidate: 500 fixed + 80/preview → equal at N = 25
    const cand = [1, 10, 50, 100].map((n) => ({ n, bytes: 500 + 80 * n }))
    expect(breakEven(cand, best)).toBe(26)
  })
  test('wins at the first measured N', () => {
    expect(breakEven([{ n: 1, bytes: 5 }], [{ n: 1, bytes: 6 }])).toBe(1)
  })
  test('never wins', () => {
    expect(
      breakEven(
        [
          { n: 1, bytes: 7 },
          { n: 100, bytes: 700 }
        ],
        [
          { n: 1, bytes: 6 },
          { n: 100, bytes: 600 }
        ]
      )
    ).toBeNull()
  })
  test('bestOf takes the pointwise minimum', () => {
    expect(
      bestOf([
        [
          { n: 1, bytes: 5 },
          { n: 10, bytes: 50 }
        ],
        [
          { n: 1, bytes: 6 },
          { n: 10, bytes: 40 }
        ]
      ])
    ).toEqual([
      { n: 1, bytes: 5 },
      { n: 10, bytes: 40 }
    ])
  })
})

describe('baseline encoders', () => {
  test('base64-img decodes back to the svg', () => {
    const [markup] = base64Img.render([previews[0]], {
      layout: 'adjacent',
      n: 1
    }).perPreview
    const b64 = /src="data:image\/svg\+xml;base64,([^"]+)"/.exec(markup)?.[1]
    expect(Buffer.from(b64 as string, 'base64').toString('utf8')).toBe(
      previews[0].svg
    )
  })

  test('mini-uri-img decodes back to the svg', () => {
    const [markup] = miniUriImg.render([previews[0]], {
      layout: 'adjacent',
      n: 1
    }).perPreview
    const uri = /src="data:image\/svg\+xml,([^"]+)"/.exec(markup)?.[1] as string
    const decoded = decodeURIComponent(uri).replace(/'/g, '"')
    // mini-svg-data-uri swaps quotes and shortens colours; compare structure
    expect(decoded).toContain('<feGaussianBlur stdDeviation="55"/>')
    expect(decoded.startsWith('<svg')).toBe(true)
  })

  test('inline-svg makes ids unique per preview', () => {
    const { perPreview } = inlineSvg.render(previews.slice(0, 3), {
      layout: 'adjacent',
      n: 3
    })
    const ids = perPreview.flatMap((m) =>
      [...m.matchAll(/id="([^"]+)"/g)].map((x) => x[1])
    )
    expect(ids.length).toBeGreaterThanOrEqual(3)
    expect(new Set(ids).size).toBe(ids.length)
    perPreview.forEach((m, i) => {
      for (const [, ref] of m.matchAll(/url\(#([^)]+)\)/g))
        expect(m).toContain(`id="${ref}"`)
      expect(m).toContain(`p${i}`)
      expect(m).not.toContain('xmlns=')
    })
  })

  test('raster generator output is wrapped in an svg image', () => {
    const p = toPreview('x', {
      mimeType: 'image/jpeg',
      content: 'AAAA',
      width: 32,
      height: 20
    })
    expect(p.svg).toContain('<image')
    expect(p.svg).toContain('href="data:image/jpeg;base64,AAAA"')
    const s = toPreview('y', {
      mimeType: 'image/svg+xml',
      content: Buffer.from(svg).toString('base64'),
      width: 1,
      height: 1
    })
    expect(s.svg).toBe(svg)
  })
})
