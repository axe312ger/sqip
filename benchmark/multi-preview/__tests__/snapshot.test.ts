// The published numbers must be reproducible from the checked-in corpus
// snapshot alone: no sqip run, no .cache, no build.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

import { buildPage } from '../page.ts'
import { measure, subtract } from '../sizing.ts'
import { readSnapshot, snapshotPreviews } from '../snapshot.ts'
import {
  base64Img,
  inlineSvg,
  miniUriImg,
  nativeImg
} from '../strategies/baselines.ts'
import type { Layout, Strategy } from '../types.ts'

const here = (f: string) => path.resolve(import.meta.dirname, '..', f)
const results = JSON.parse(readFileSync(here('results/results.json'), 'utf8'))
const strategies: Record<string, Strategy> = {
  'inline-svg': inlineSvg,
  'base64-img': base64Img,
  'mini-uri-img': miniUriImg,
  'native-img': nativeImg
}

const cases: [string, Layout, number, string][] = [
  ['primitive', 'adjacent', 10, 'inline-svg'],
  ['primitive', 'spread', 10, 'mini-uri-img'],
  ['primitive-q16', 'adjacent', 10, 'inline-svg'],
  ['triangle', 'adjacent', 10, 'base64-img'],
  ['blurhash', 'adjacent', 10, 'native-img'],
  ['blurhash', 'adjacent', 10, 'inline-svg'],
  ['potrace-raw', 'adjacent', 1, 'inline-svg']
]

describe('corpus snapshot reproduces results.json', () => {
  test('does not need the generator cache', () => {
    // the snapshot is checked in; .cache (if any) is not read by snapshot.ts
    expect(existsSync(here('corpus/primitive.json.br'))).toBe(true)
  })

  test.each(cases)('%s %s N=%i %s', async (generator, layout, n, strategy) => {
    const previews = await snapshotPreviews(generator, n)
    const rendered = strategies[strategy].render(previews, { layout, n })
    const page = measure(buildPage({ previews, layout, rendered }))
    const zero = measure(buildPage({ previews, layout, rendered: null }))
    const row = results.rows.find(
      (r: { generator: string; layout: string; n: number; strategy: string }) =>
        r.generator === generator &&
        r.layout === layout &&
        r.n === n &&
        r.strategy === strategy
    )
    expect(row).toBeDefined()
    expect(subtract(page, zero)).toEqual(row.delta)
  })

  test('snapshot metadata', async () => {
    const s = await readSnapshot('blurhash')
    expect(s.previews).toHaveLength(100)
    expect(s.previews[0].mimeType).toBe('image/jpeg')
    expect((await readSnapshot('primitive')).previews[0].mimeType).toBe(
      'image/svg+xml'
    )
  })
})
