// Shipped `groupPreviews` (group-previews) vs the mini-svg-data-uri prototype
// (css-class-mini), per generator, layout and N, from results.json.
// `node benchmark/multi-preview/grouping-table.ts` prints the table that
// REPORT.md embeds; __tests__/report.test.ts checks the embedded copy.
import { readFileSync } from 'node:fs'
import path from 'node:path'

interface Row {
  generator: string
  strategy: string
  layout: string
  n: number
  delta: Record<string, number>
}

const POINTS: [string, number][] = [
  ['adjacent', 10],
  ['adjacent', 100],
  ['spread', 10],
  ['spread', 100],
  ['far', 10],
  ['far', 50]
]
const SETTINGS = ['br11', 'gzip9']

/** `<who first smaller> <first vs second in %>`; `who` defaults to shipped (`S`) vs prototype (`P`). */
const cell = (
  first: number,
  second: number,
  who: [string, string] = ['S', 'P']
) => {
  const pct = (100 * (first - second)) / second
  const tag = first < second ? who[0] : first > second ? who[1] : '='
  return `${tag} ${pct > 0 ? '+' : pct < 0 ? '−' : '±'}${Math.abs(pct).toFixed(1)}`
}

/** Rows of generators present in `rows` for `strategy`. */
const generatorsWith = (rows: Row[], strategy: string) => [
  ...new Set(
    rows.filter((r) => r.strategy === strategy).map((r) => r.generator)
  )
]

export function groupingTable(rows: Row[]): string {
  const find = (g: string, s: string, l: string, n: number) =>
    rows.find(
      (r) =>
        r.generator === g && r.strategy === s && r.layout === l && r.n === n
    )
  const generators = generatorsWith(rows, 'css-class-mini')
  const head = `| generator | ${POINTS.map(([l, n]) => `${l} N=${n}`).join(' | ')} |`
  const lines = [head, `|---|${POINTS.map(() => '---').join('|')}|`]
  for (const g of generators) {
    const cells = POINTS.map(([l, n]) => {
      const s = find(g, 'group-previews', l, n)
      const p = find(g, 'css-class-mini', l, n)
      if (!s || !p) return '–'
      return SETTINGS.map((k) => cell(s.delta[k], p.delta[k])).join(' / ')
    })
    lines.push(`| ${g} | ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}

/**
 * The `hashClassNames: true` option against the default short index names,
 * per generator, layout and N. Same cell form: `H` = hashed smaller (never),
 * `D` = default smaller, then the hashed Δ relative to the default in %.
 */
export function hashedTable(rows: Row[]): string {
  const find = (g: string, s: string, l: string, n: number) =>
    rows.find(
      (r) =>
        r.generator === g && r.strategy === s && r.layout === l && r.n === n
    )
  const head = `| generator | ${POINTS.map(([l, n]) => `${l} N=${n}`).join(' | ')} |`
  const lines = [head, `|---|${POINTS.map(() => '---').join('|')}|`]
  for (const g of generatorsWith(rows, 'group-previews-hashed')) {
    const cells = POINTS.map(([l, n]) => {
      const d = find(g, 'group-previews', l, n)
      const h = find(g, 'group-previews-hashed', l, n)
      if (!d || !h) return '–'
      return SETTINGS.map((k) => cell(h.delta[k], d.delta[k], ['H', 'D'])).join(
        ' / '
      )
    })
    lines.push(`| ${g} | ${cells.join(' | ')} |`)
  }
  return lines.join('\n')
}

if (process.argv[1] === import.meta.filename) {
  const file = path.resolve(import.meta.dirname, 'results/results.json')
  const rows = JSON.parse(readFileSync(file, 'utf8')).rows
  console.log(groupingTable(rows))
  console.log('\n' + hashedTable(rows))
}
