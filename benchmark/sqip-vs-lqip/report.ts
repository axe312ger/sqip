// results.md: generated tables from results.json.
import type { Layout, SizeKey } from '../multi-preview/types.ts'
import { NS } from './config.ts'
import type { Method } from './corpus.ts'
import { perImage, type Row, spread, type Spread } from './measure.ts'
import type { Similarity } from './similarity.ts'

export interface Results {
  meta: Record<string, unknown>
  rows: Row[]
  similarity: Similarity[]
}

const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
const fmt = (s: Spread) => `${r1(s.median)} (${r1(s.min)}–${r1(s.max)})`

/** Strategy with the smallest median per-image cost for (method, layout, n, key). */
export function best(rows: Row[], method: string, layout: Layout, n: number, k: SizeKey): Row {
  const c = rows.filter((r) => r.method === method && r.layout === layout && r.n === n)
  return c.reduce((a, b) => (perImage(b, k).median < perImage(a, k).median ? b : a))
}

/** Bytes per image between N=10 and N=25: the cost of one more image on a page that already has some. */
export function increment(row: Row, rows: Row[], k: SizeKey): number[] {
  const at10 = rows.find((r) => r.method === row.method && r.strategy === row.strategy && r.layout === row.layout && r.n === 10) as Row
  return row.delta[k].map((d, i) => (d - at10.delta[k][i]) / 15)
}

export interface BrowserResults {
  browser: string
  methods: { method: string; ssim: { mean: number } }[]
}

export interface CurvePoint {
  method: string
  family: 'LQIP' | 'blurhash' | 'SQIP'
  strategy: string
  /** br11 bytes per image, spread, N=25, best embedding, median over orders. */
  bytes: number
  /** Chromium SSIM when browser.json has it, else sharp. */
  ssim: number
  /** On its family's size/similarity front: no cheaper method of the family is as similar. */
  front: boolean
}

/** Size against similarity at N = 25 (spread, Brotli 11), sorted by bytes. */
export function curve(res: Results, browser?: BrowserResults): CurvePoint[] {
  const names = [...new Set(res.rows.map((r) => r.method))]
  const pts = names
    .map((n) => {
      const row = best(res.rows, n, 'spread', 25, 'br11')
      const ssim = browser?.methods.find((m) => m.method === n)?.ssim.mean ?? (res.similarity.find((m) => m.method === n) as Similarity).ssim.mean
      const family: CurvePoint['family'] = n.startsWith('lqip-') ? 'LQIP' : n === 'blurhash' ? 'blurhash' : 'SQIP'
      return { method: n, family, strategy: row.strategy, bytes: perImage(row, 'br11').median, ssim, front: false }
    })
    .sort((a, b) => a.bytes - b.bytes || b.ssim - a.ssim)
  const top = new Map<string, number>()
  for (const p of pts) {
    if (p.ssim > (top.get(p.family) ?? -1)) {
      p.front = true
      top.set(p.family, p.ssim)
    }
  }
  return pts
}

/**
 * Equal bytes: for each point on the SQIP front, the most similar LQIP that costs no more
 * (null when no LQIP fits in that budget).
 */
export function equalBytes(pts: CurvePoint[]): { s: CurvePoint; l: CurvePoint | null }[] {
  const lqip = pts.filter((p) => p.family === 'LQIP')
  return pts
    .filter((p) => p.family === 'SQIP' && p.front)
    .map((s) => {
      const fit = lqip.filter((l) => l.bytes <= s.bytes)
      return { s, l: fit.length ? fit.reduce((a, b) => (b.ssim > a.ssim ? b : a)) : null }
    })
}

/** Scatter plot of the curve (bytes on a log axis, 40–400 B, SSIM 0.50–0.66); fronts joined by lines. */
export function curveSvg(all: CurvePoint[]): string {
  const W = 760, H = 460, L = 60, R = 20, T = 20, B = 70
  const [bx0, bx1, y0, y1] = [40, 400, 0.5, 0.66]
  const pts = all.filter((p) => p.bytes <= bx1 && p.ssim >= y0)
  const outside = all.filter((p) => !pts.includes(p)).map((p) => p.method)
  const X = (b: number) => L + (Math.log10(b / bx0) / Math.log10(bx1 / bx0)) * (W - L - R)
  const Y = (v: number) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B)
  const colour = { LQIP: '#1f77b4', SQIP: '#d62728', blurhash: '#555' }
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="sans-serif" font-size="11"><rect width="100%" height="100%" fill="#fff"/>`]
  for (const b of [40, 50, 70, 100, 150, 200, 300, 400])
    out.push(`<line x1="${X(b)}" x2="${X(b)}" y1="${T}" y2="${H - B}" stroke="#eee"/><text x="${X(b)}" y="${H - B + 16}" text-anchor="middle">${b}</text>`)
  for (let v = y0; v <= y1 + 1e-9; v += 0.02)
    out.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#eee"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(2)}</text>`)
  out.push(`<text x="${(L + W - R) / 2}" y="${H - B + 34}" text-anchor="middle">Brotli 11 bytes per image (N = 25, spread layout, best embedding; log scale)</text><text transform="translate(16 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">SSIM vs photo at 400 px (Chromium)</text>`)
  if (outside.length) out.push(`<text x="${L}" y="${H - 8}" fill="#777">Outside the plot: ${outside.join(', ')}</text>`)
  for (const f of ['LQIP', 'SQIP'] as const) {
    const front = pts.filter((p) => p.family === f && p.front)
    out.push(`<polyline fill="none" stroke="${colour[f]}" stroke-width="1.5" points="${front.map((p) => `${X(p.bytes).toFixed(1)},${Y(p.ssim).toFixed(1)}`).join(' ')}"/>`)
  }
  for (const p of pts) {
    out.push(`<circle cx="${X(p.bytes).toFixed(1)}" cy="${Y(p.ssim).toFixed(1)}" r="${p.front ? 4 : 2.5}" fill="${colour[p.family]}" fill-opacity="${p.front ? 1 : 0.4}"><title>${p.method} ${p.bytes.toFixed(1)} B, SSIM ${p.ssim.toFixed(3)}</title></circle>`)
    if (p.front || p.family === 'blurhash') {
      const below = p.family !== 'LQIP'
      out.push(`<text x="${(X(p.bytes) + 5).toFixed(1)}" y="${(Y(p.ssim) + (below ? 14 : -7)).toFixed(1)}" fill="${colour[p.family]}" transform="rotate(${below ? 25 : -25} ${(X(p.bytes) + 5).toFixed(1)} ${(Y(p.ssim) + (below ? 14 : -7)).toFixed(1)})">${p.method}</text>`)
    }
  }
  out.push(`<text x="${W - R}" y="${T + 12}" text-anchor="end" fill="${colour.LQIP}">● LQIP (line: front)</text><text x="${W - R}" y="${T + 26}" text-anchor="end" fill="${colour.SQIP}">● SQIP (line: front)</text><text x="${W - R}" y="${T + 40}" text-anchor="end" fill="${colour.blurhash}">● blurhash</text></svg>`)
  return out.join('\n') + '\n'
}

export function resultsMd(
  res: Results,
  methods: Pick<Method, 'name' | 'label' | 'group'>[],
  browser?: BrowserResults
): string {
  const sim = new Map(res.similarity.map((s) => [s.method, s]))
  const bsim = new Map(browser?.methods.map((s) => [s.method, s.ssim.mean]))
  const out: string[] = [
    '# SQIP vs LQIP: generated tables',
    '',
    'Generated by `node benchmark/sqip-vs-lqip/run.ts` from the pinned corpus. Bytes per image = Δ / N (page with N placeholders minus the same page without), median over the image orders, (min–max) across orders. SSIM / mean abs RGB difference: against the photo at the displayed width, mean over the 25 photos; `SSIM` is rendered with sharp (librsvg), `SSIM Chromium` from `browser.ts` screenshots' + (browser ? ` (${browser.browser})` : ' (not run)') + '.',
    ''
  ]
  out.push('## Size against similarity (N = 25, spread, Brotli 11, best embedding)', '', 'Front = no cheaper method of the same family is as similar. Plot: `curve.svg`.', '', '| bytes/image | SSIM | family | method | embedding | front |', '|---:|---:|---|---|---|---|')
  for (const p of curve(res, browser)) out.push(`| ${r1(p.bytes)} | ${p.ssim.toFixed(3)} | ${p.family} | ${p.method} | ${p.strategy} | ${p.front ? 'yes' : ''} |`)
  out.push('')
  for (const layout of ['adjacent', 'spread'] as Layout[]) {
    out.push(`## N = 25, ${layout}, best embedding per method`, '')
    out.push('| group | method | embedding (br11) | br11 B/image | gzip9 B/image | +1 image at N 10→25, br11 | raw B/image | SSIM | SSIM Chromium | mean abs diff |')
    out.push('|---|---|---|---:|---:|---:|---:|---:|---:|---:|')
    const lines = methods.map((m) => {
      const b = best(res.rows, m.name, layout, 25, 'br11')
      const g = best(res.rows, m.name, layout, 25, 'gzip9')
      const s = sim.get(m.name) as Similarity
      return {
        key: perImage(b, 'br11').median,
        line: `| ${m.group} | ${m.name} | ${b.strategy} | ${fmt(perImage(b, 'br11'))} | ${fmt(perImage(g, 'gzip9'))} (${g.strategy}) | ${r1(spread(increment(b, res.rows, 'br11')).median)} | ${r1(perImage(b, 'raw').median)} | ${s.ssim.mean.toFixed(3)} | ${bsim.get(m.name)?.toFixed(3) ?? '–'} | ${r1(s.meanAbs.mean)} |`
      }
    })
    out.push(...lines.sort((a, b) => a.key - b.key).map((l) => l.line), '')
  }
  for (const layout of ['adjacent', 'spread'] as Layout[])
    for (const k of ['br11', 'br5', 'gzip9', 'gzip6', 'raw'] as SizeKey[]) {
      out.push(`## Bytes per image by N, ${k}, ${layout}, best embedding`, '')
      out.push(`| method | ${NS.map((n) => `N=${n}`).join(' | ')} |`)
      out.push(`|---|${NS.map(() => '---:').join('|')}|`)
      for (const m of methods)
        out.push(`| ${m.name} | ${NS.map((n) => fmt(perImage(best(res.rows, m.name, layout, n, k), k))).join(' | ')} |`)
      out.push('')
    }
  out.push('## Every embedding, N = 25 (br11 / gzip9 bytes per image, median)', '')
  out.push('| method | embedding | adjacent br11 | adjacent gzip9 | spread br11 | spread gzip9 |')
  out.push('|---|---|---:|---:|---:|---:|')
  for (const m of methods) {
    const strategies = [...new Set(res.rows.filter((r) => r.method === m.name).map((r) => r.strategy))]
    for (const s of strategies) {
      const cell = (layout: Layout, k: SizeKey) =>
        r1(perImage(res.rows.find((r) => r.method === m.name && r.strategy === s && r.layout === layout && r.n === 25) as Row, k).median)
      out.push(`| ${m.name} | ${s} | ${cell('adjacent', 'br11')} | ${cell('adjacent', 'gzip9')} | ${cell('spread', 'br11')} | ${cell('spread', 'gzip9')} |`)
    }
  }
  out.push('', '## Methods', '', '| method | group | label |', '|---|---|---|')
  for (const m of methods) out.push(`| ${m.name} | ${m.group} | ${m.label} |`)
  return out.join('\n') + '\n'
}
