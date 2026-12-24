import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, test } from 'vitest'

import { groupingTable, hashedTable } from '../grouping-table.ts'

const here = (f: string) => path.resolve(import.meta.dirname, '..', f)
const report = readFileSync(here('REPORT.md'), 'utf8')
const results = JSON.parse(readFileSync(here('results/results.json'), 'utf8'))

interface Block {
  source: string
  deltas: [string, string, number, string, string, number][]
  breakEvens: [string, string, string, string, number | null, number | null][]
  pages?: [string, string, number, string, string, number][]
  comparisons?: [
    string,
    string,
    string,
    string,
    string,
    string[],
    number | null,
    number | null
  ][]
}
const m =
  /<!-- report-numbers:start -->\s*```json\n([\s\S]*?)\n```\s*<!-- report-numbers:end -->/.exec(
    report
  )

describe('REPORT.md key numbers match results.json', () => {
  const block: Block = m
    ? JSON.parse(m[1])
    : { source: '', deltas: [], breakEvens: [] }
  test('block exists', () => {
    expect(m).not.toBeNull()
    expect(block.deltas.length).toBeGreaterThan(0)
    expect(block.breakEvens.length).toBeGreaterThan(0)
  })

  test.each(block.deltas)(
    '%s %s N=%i %s %s = %i',
    (generator, layout, n, strategy, key, bytes) => {
      const row = results.rows.find(
        (r: {
          generator: string
          layout: string
          n: number
          strategy: string
        }) =>
          r.generator === generator &&
          r.layout === layout &&
          r.n === n &&
          r.strategy === strategy
      )
      expect(row?.delta[key]).toBe(bytes)
    }
  )

  test.each(block.pages ?? [])(
    'whole page %s %s N=%i %s %s = %i',
    (generator, layout, n, strategy, key, bytes) => {
      const row = results.rows.find(
        (r: {
          generator: string
          layout: string
          n: number
          strategy: string
        }) =>
          r.generator === generator &&
          r.layout === layout &&
          r.n === n &&
          r.strategy === strategy
      )
      expect(row?.page[key]).toBe(bytes)
      expect(row.page[key]).toBe(row.zero[key] + row.delta[key])
    }
  )

  test.each(block.comparisons ?? [])(
    '%s %s %s vs %s %s (baselines %j) = %s (first win %s)',
    (generator, strategy, layout, vs, setting, baselines, n, first) => {
      const c = results.comparisons.find(
        (x: {
          generator: string
          strategy: string
          layout: string
          vs: string
          setting: string
        }) =>
          x.generator === generator &&
          x.strategy === strategy &&
          x.layout === layout &&
          x.vs === vs &&
          x.setting === setting
      )
      expect(c).toBeDefined()
      expect([...new Set(Object.values(c.baselines))].sort()).toEqual(baselines)
      expect(c.n).toBe(n)
      expect(c.firstWin).toBe(first)
    }
  )

  test.each(block.breakEvens)(
    'break-even %s %s %s %s = %s (first win %s)',
    (generator, layout, candidate, setting, n, first) => {
      const be = results.breakEvens.find(
        (b: {
          generator: string
          layout: string
          candidate: string
          setting: string
        }) =>
          b.generator === generator &&
          b.layout === layout &&
          b.candidate === candidate &&
          b.setting === setting
      )
      expect(be).toBeDefined()
      expect(be.n).toBe(n)
      expect(be.firstWin).toBe(first)
    }
  )
})

describe('REPORT.md grouping table matches results.json', () => {
  test('embedded table equals grouping-table.ts output', () => {
    const t =
      /<!-- grouping-table:start -->\n([\s\S]*?)\n<!-- grouping-table:end -->/.exec(
        report
      )
    expect(t?.[1]).toBe(groupingTable(results.rows))
  })

  test('embedded hashClassNames table equals grouping-table.ts output', () => {
    const t =
      /<!-- hashed-table:start -->\n([\s\S]*?)\n<!-- hashed-table:end -->/.exec(
        report
      )
    expect(t?.[1]).toBe(hashedTable(results.rows))
    // measured on every generator, and hashed names always cost bytes (D = default smaller)
    const rows = results.rows.filter(
      (r: { strategy: string }) => r.strategy === 'group-previews-hashed'
    )
    expect(rows.length).toBeGreaterThan(0)
    const table = hashedTable(results.rows)
    expect(table).not.toMatch(/\bH /)
    expect(table.match(/\| D /g)?.length).toBeGreaterThan(rows.length / 2)
  })
})
