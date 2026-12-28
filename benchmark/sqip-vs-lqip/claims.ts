// The numeric parts of REPORT.md, generated from results.json and browser.json.
// REPORT.md keeps them between <!-- claims:<name> --> and <!-- /claims --> markers;
// run.ts rewrites them, and --check fails when they differ from the data.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import type { Layout, SizeKey } from '../multi-preview/types.ts'
import { NS } from './config.ts'
import { perImage, type Row, spread } from './measure.ts'
import { best, type BrowserResults, curve, type CurvePoint, equalBytes, increment, type Results } from './report.ts'
import type { BrowserTimings } from './facts.ts'

const KEYS: SizeKey[] = ['raw', 'gzip6', 'gzip9', 'br5', 'br11']
const LAYOUTS: Layout[] = ['adjacent', 'spread']
const KEY_LABEL: Record<SizeKey, string> = { raw: 'raw', gzip6: 'gzip 6', gzip9: 'gzip 9', br5: 'Brotli 5', br11: 'Brotli 11' }
const f1 = (v: number) => v.toFixed(1)
const f3 = (v: number) => v.toFixed(3).replace(/^-(0\.0+)$/, '$1')
const pct = (v: number) => `${(v * 100).toFixed(1)} %`
/** Default of sqip since 1.0.0-beta.7; `sqip-default` is the one before. */
const DEFAULT = 'shapes8-blur-q16'
const code = (s: string) => `\`${s}\``

interface SoftScore {
  method: string
  plain: { ssim: number; look: number }
  soft: { ssim: number; look: number }
}
const SOFT = JSON.parse(readFileSync(path.join(import.meta.dirname, 'results/soft.json'), 'utf8')) as { browser: string; lookWidth: number; methods: SoftScore[] }

export function claims(res: Results, browser?: BrowserTimings): Record<string, string> {
  const names = [...new Set(res.rows.map((r) => r.method))]
  const isLqip = (n: string) => n.startsWith('lqip-')
  const isSqip = (n: string) => !isLqip(n) && n !== 'blurhash'
  const bestRow = (n: string, l: Layout, N: number, k: SizeKey) => best(res.rows, n, l, N, k)
  const med = (n: string, l: Layout, N: number, k: SizeKey) => perImage(bestRow(n, l, N, k), k).median
  const row = (n: string, s: string, l: Layout, N: number) =>
    res.rows.find((r) => r.method === n && r.strategy === s && r.layout === l && r.n === N) as Row
  const pts = curve(res, browser as BrowserResults | undefined)
  const pt = (n: string) => pts.find((p) => p.method === n) as CurvePoint
  const ssim = (n: string) => pt(n).ssim
  const at = (n: string) => `${f1(pt(n).bytes)} B, SSIM ${f3(ssim(n))}`
  const L = pts.filter((p) => p.family === 'LQIP' && p.front)
  const S = pts.filter((p) => p.family === 'SQIP' && p.front)
  const out: Record<string, string> = {}

  // soft
  const shown = ['lqip-8-webp', 'lqip-12-webp', 'lqip-16-webp', 'blurhash', 'sqip-default', DEFAULT, 'shapes2-q16', 'shapes4-q16', 'shapes6-q16', 'shapes-q16', 'pixels4-q16']
  const f2 = (v: number) => v.toFixed(2)
  const looks = SOFT.methods.map((m) => m.plain.look)
  const sharp = SOFT.methods.filter((m) => /^shapes\d?-q16$/.test(m.method))
  out.soft = [
    `Scores in ${SOFT.browser}. Overall look: photo and placeholder shrunk to ${SOFT.lookWidth} px before SSIM.`,
    '',
    '| method | B/image | similarity | with blur | overall look | with blur |',
    '|---|---:|---:|---:|---:|---:|',
    ...shown.map((n) => { const m = SOFT.methods.find((x) => x.method === n) as SoftScore; return `| ${code(n)} | ${f1(pt(n).bytes)} | ${f3(m.plain.ssim)} | ${f3(m.soft.ssim)} | ${f2(m.plain.look)} | ${f2(m.soft.look)} |` }),
    '',
    `- The overall look separates the methods better: it ranges from ${f2(Math.min(...looks))} to ${f2(Math.max(...looks))}, similarity at 400 px from ${f3(Math.min(...SOFT.methods.map((m) => m.plain.ssim)))} to ${f3(Math.max(...SOFT.methods.map((m) => m.plain.ssim)))}.`,
    `- The blur changes the similarity of the shapes with 16 colour levels by ${f3(Math.min(...sharp.map((m) => m.soft.ssim - m.plain.ssim)))} to ${f3(Math.max(...sharp.map((m) => m.soft.ssim - m.plain.ssim)))} and their overall look by ${f2(Math.min(...sharp.map((m) => m.soft.look - m.plain.look)))} to ${f2(Math.max(...sharp.map((m) => m.soft.look - m.plain.look)))}.`
  ].join('\n')

  // answer
  const eq = equalBytes(pts)
  const pairs = eq.filter((p) => p.l) as { s: CurvePoint; l: CurvePoint }[]
  const alone = eq.filter((p) => !p.l).map((p) => p.s)
  const lqipCloser = pairs.filter((p) => p.l.ssim > p.s.ssim).length
  const sqipAll = pts.filter((p) => p.family === 'SQIP')
  const matches = L.map((l) => ({ l, s: sqipAll.filter((p) => p.ssim >= l.ssim).sort((a, b) => a.bytes - b.bytes)[0] }))
  const matched = matches.filter((m) => m.s)
  const ratios = matched.map((m) => m.s.bytes / m.l.bytes)
  const cells: { k: SizeKey; l: Layout; N: number; a: { n: string; b: number }; b: { n: string; b: number } }[] = []
  for (const k of KEYS) for (const l of LAYOUTS) for (const N of NS) {
    const pick = (f: (n: string) => boolean) => names.filter(f).map((n) => ({ n, b: med(n, l, N, k) })).reduce((a, b) => (b.b < a.b ? b : a))
    cells.push({ k, l, N, a: pick(isLqip), b: pick(isSqip) })
  }
  const sqipWins = cells.filter((c) => c.b.b < c.a.b)
  const ties = cells.filter((c) => c.b.b === c.a.b).length
  const lqipNames = [...new Set(cells.map((c) => c.a.n))]
  const minWinN = Math.min(...sqipWins.map((c) => c.N))
  const ratio = (n: string, l: Layout) => { const r = bestRow(n, l, 25, 'br11'); return perImage(r, 'br11').median / perImage(r, 'raw').median }
  out.summary = [
    `- **Bytes:** ${sqipWins.length ? `reduced SQIP settings (${[...new Set(sqipWins.map((c) => code(c.b.n)))].join(', ')}) are smaller than the smallest LQIP in ${sqipWins.length} of ${cells.length} cells, all at N ≥ ${minWinN}` : 'the smallest LQIP is smaller in every cell'}.`,
    `- **Equal similarity:** ${matched.every((m) => m.s.bytes > m.l.bytes) && matches.some((m) => !m.s) ? 'LQIP wins: SQIP needs more bytes for the same SSIM, and the most similar LQIPs are out of SQIP\'s reach' : 'mixed, see below'}.`,
    `- **Default SQIP:** ${(pt(DEFAULT).bytes / pt('lqip-16-webp').bytes).toFixed(1)}× the bytes of ${code('lqip-16-webp')}, at ${ssim(DEFAULT) < ssim('lqip-16-webp') ? 'lower' : 'higher'} SSIM.`
  ].join('\n')
  out.answer = [
    `- **Equal bytes** (N=25, Brotli 11, spread layout). For each point on the SQIP front, the most similar LQIP that costs no more is closer to the photo in ${lqipCloser} of ${pairs.length} cases:`,
    ...pairs.map((p) => `  - ${code(p.s.method)} ${at(p.s.method)}, against ${code(p.l.method)} ${at(p.l.method)};`),
    ...alone.map((s) => `  - ${code(s.method)} ${at(s.method)} has no LQIP at or below its budget (the cheapest LQIP, ${code(L[0].method)}, costs ${f1(L[0].bytes)} B).`),
    `- **Equal similarity.** Matching an LQIP's SSIM takes SQIP ${ratios.length ? `${Math.min(...ratios).toFixed(2)}–${Math.max(...ratios).toFixed(2)}×` : 'no'} its bytes:`,
    ...matched.map((m) => `  - ${code(m.l.method)} (${at(m.l.method)}): cheapest SQIP at least as similar is ${code(m.s.method)} (${at(m.s.method)});`),
    `  - no SQIP reaches ${matches.filter((m) => !m.s).map((m) => code(m.l.method)).join(', ')}. The highest SQIP SSIM is ${f3(Math.max(...sqipAll.map((p) => p.ssim)))}.`,
    `- **Smallest overall.** Across ${cells.length} cells (5 compressors × 2 layouts × N = ${NS.join(', ')}), the smallest LQIP (${lqipNames.map(code).join(', ')}) beats the smallest SQIP in ${cells.length - sqipWins.length - ties}${ties ? ` and ties in ${ties}` : ''}. ${sqipWins.length ? `SQIP is smaller in ${sqipWins.length}, all at N ≥ ${minWinN}:` : ''}`,
    ...sqipWins.map((c) => `  - ${KEY_LABEL[c.k]}, ${c.l}, N=${c.N}: ${code(c.b.n)} ${f1(c.b.b)} B vs ${code(c.a.n)} ${f1(c.a.b)} B;`),
    `- **The default SQIP still needs more bytes:** ${code(DEFAULT)} ${at(DEFAULT)}, against ${code('lqip-16-webp')} ${at('lqip-16-webp')}. It replaced ${code('sqip-default')} (${at('sqip-default')}) in 1.0.0-beta.7.`,
    `- **Compression favours SQIP.** With its best Brotli 11 embedding, ${code(DEFAULT)} keeps ${pct(ratio(DEFAULT, 'spread'))} of its raw bytes and ${code('lqip-16-webp')} ${pct(ratio('lqip-16-webp', 'spread'))} (spread; adjacent ${pct(ratio(DEFAULT, 'adjacent'))} and ${pct(ratio('lqip-16-webp', 'adjacent'))}).`
  ].join('\n')

  // fronts
  const below = ['pixels3-q16', 'pixels3-blur-q16', 'primitive3-q16', 'primitive3-blur-q16', 'blurhash']
  const defaults = [DEFAULT, 'sqip-default', 'sqip-default-q16', 'logo-shapes-q16', 'logo-grid-q16']
  const rowsN = Math.max(L.length, S.length)
  out.fronts = [
    '| LQIP front | B/image | SSIM | | SQIP front | B/image | SSIM |',
    '|---|---:|---:|---|---|---:|---:|',
    ...Array.from({ length: rowsN }, (_, i) => `| ${L[i] ? `${L[i].method} | ${f1(L[i].bytes)} | ${f3(L[i].ssim)}` : ' | | '} | | ${S[i] ? `${S[i].method} | ${f1(S[i].bytes)} | ${f3(S[i].ssim)}` : ' | | '} |`),
    '',
    `- Methods on the SQIP front: ${[...new Set(S.map((p) => p.method.replace(/\d*(-q16)?$/, '')))].map(code).join(', ')}.`,
    `- Below the fronts: ${below.map((n) => `${code(n)} ${at(n)}`).join('; ')}.`,
    `- Default chains: ${defaults.map((n) => `${code(n)} ${at(n)} (${pt(n).strategy})`).join('; ')}.`
  ].join('\n')

  // by N
  const BY_N = ['lqip-8-webp', 'lqip-12-webp', 'lqip-16-webp', 'shapes2-q16', 'shapes3-q16', 'shapes4-q16', 'pixels3-q16', 'primitive3-blur-q16', 'sqip-default', DEFAULT]
  const cellN = (n: string, l: Layout, N: number) => spread(bestRow(n, l, N, 'br11').delta.br11.map((d) => d / N))
  const fmtCell = (s: { min: number; median: number; max: number }, wide: boolean) => (wide ? `${s.median.toFixed(0)} (${s.min.toFixed(0)}–${s.max.toFixed(0)})` : s.median.toFixed(0))
  const drop = (n: string) => pct(1 - cellN(n, 'spread', 25).median / cellN(n, 'spread', 1).median)
  const cross = (a: string, b: string, l: Layout) => {
    const wins = NS.filter((N) => med(a, l, N, 'br11') < med(b, l, N, 'br11'))
    if (!wins.length) return `never passes ${code(b)}`
    const first = wins[0], prev = NS[NS.indexOf(first) - 1]
    return prev ? `passes ${code(b)} between N=${prev} and N=${first}` : `is smaller from N=1`
  }
  let mx = 0, who = '', within = 0, total = 0
  for (const r of res.rows.filter((x) => x.n === 25)) for (const k of KEYS) {
    const s = spread(r.delta[k]), d = Math.max(...r.delta[k].map((v) => Math.abs(v - s.median) / s.median))
    total++
    if (d <= 0.02) within++
    if (d > mx) { mx = d; who = `${code(r.method)}, ${code(r.strategy)}, ${r.layout}, ${KEY_LABEL[k]}: ${s.min}–${s.max} B for 25 images, median ${s.median} B` }
  }
  const avif = bestRow('lqip-8-avif', 'spread', 25, 'br11')
  out.byN = [
    `| method | SSIM | spread N=${NS.join(' | N=')} | adjacent N=${NS.join(' | N=')} |`,
    `|---|---:|${NS.map(() => '---:').join('|')}|${NS.map(() => '---:').join('|')}|`,
    ...BY_N.map((n) => `| ${n} | ${f3(ssim(n))} | ${NS.map((N, i) => fmtCell(cellN(n, 'spread', N), i === 0)).join(' | ')} | ${NS.map((N, i) => fmtCell(cellN(n, 'adjacent', N), i === 0)).join(' | ')} |`),
    '',
    `- From N=1 to N=25 (Brotli 11, spread) ${code('shapes2-q16')} drops by ${drop('shapes2-q16')}, ${code('lqip-8-webp')} by ${drop('lqip-8-webp')} and ${code('sqip-default')} by ${drop('sqip-default')}.`,
    `- Under Brotli 11 ${code('shapes2-q16')} ${cross('shapes2-q16', 'lqip-8-webp', 'spread')} when cards are spread out, and ${cross('shapes2-q16', 'lqip-8-webp', 'adjacent')} when they are adjacent.`,
    `- Header effect: ${code('lqip-8-avif')} is ${f1(perImage(avif, 'raw').median)} B raw but ${f1(perImage(avif, 'br11').median)} B with Brotli 11 (${pct(perImage(avif, 'br11').median / perImage(avif, 'raw').median)}).`,
    `- gzip with spread cards: the smallest SQIP is smaller than the smallest LQIP in ${cells.filter((c) => c.l === 'spread' && c.k.startsWith('gzip') && c.b.b < c.a.b).length} of ${cells.filter((c) => c.l === 'spread' && c.k.startsWith('gzip')).length} cells (gzip 9, N=25: ${code('shapes2-q16')} ${f1(med('shapes2-q16', 'spread', 25, 'gzip9'))} B vs ${code('lqip-8-webp')} ${f1(med('lqip-8-webp', 'spread', 25, 'gzip9'))} B).`,
    `- Image order at N=25: the largest deviation of one order from the median is ${pct(mx)} (${who}); ${within} of ${total} method × embedding × layout × compressor combinations stay within 2 %. At N=1 one photo decides, e.g. ${code('lqip-16-webp')} ${fmtCell(cellN('lqip-16-webp', 'spread', 1), true)} B.`
  ].join('\n')

  // embeddings
  const EMB = [DEFAULT, 'sqip-default', 'sqip-default-q16', 'primitive3-blur-q16', 'shapes2-q16', 'shapes4-q16', 'lqip-16-webp']
  const strategies = (n: string) => [...new Set(res.rows.filter((r) => r.method === n).map((r) => r.strategy))]
  const win = (n: string, l: Layout, k: SizeKey) => {
    const all = strategies(n).map((s) => ({ s, b: perImage(row(n, s, l, 25), k).median })).sort((a, b) => a.b - b.b)
    return `${all[0].s} ${f1(all[0].b)} (next ${all[1] ? `${all[1].s} ${f1(all[1].b)}` : '–'})`
  }
  out.embeddings = [
    '| method | Brotli 11 spread | gzip 9 spread | Brotli 11 adjacent | gzip 9 adjacent |',
    '|---|---|---|---|---|',
    ...EMB.map((n) => `| ${n} | ${win(n, 'spread', 'br11')} | ${win(n, 'spread', 'gzip9')} | ${win(n, 'adjacent', 'br11')} | ${win(n, 'adjacent', 'gzip9')} |`),
    '',
    ...(['spread', 'adjacent'] as Layout[]).flatMap((l) => (['br11', 'gzip9'] as SizeKey[]).map((k) => {
      const svg = names.filter(isSqip)
      const grouped = svg.filter((n) => bestRow(n, l, 25, k).strategy === 'group-previews')
      return `- ${KEY_LABEL[k]}, ${l}: ${code('group-previews')} is the cheapest embedding for ${grouped.length} of ${svg.length} SQIP methods${grouped.length && grouped.length <= 20 ? ` (${grouped.map(code).join(', ')})` : ''}${grouped.length > 20 ? `; not for ${svg.filter((n) => !grouped.includes(n)).map(code).join(', ')}` : ''}.`
    }))
  ].join('\n')

  // variant B
  const save = (n: string, l: Layout) => 1 - perImage(row(n, 'hoisted-vb', l, 25), 'br11').median / perImage(row(n, 'inline-svg-vb', l, 25), 'br11').median
  const range = (ns: string[]) => { const v = ns.flatMap((n) => LAYOUTS.map((l) => save(n, l))); return `${pct(Math.min(...v))}–${pct(Math.max(...v))}` }
  const logos = ['logo-grid', 'logo-grid-q16', 'logo-shapes', 'logo-shapes-q16']
  const lb = logos.map((n) => pt(n).bytes)
  out.variantB = [
    `- Sending the logo ${code('<symbol>')} once (${code('hoisted-vb')} against ${code('inline-svg-vb')}, Brotli 11, N=25) saves ${range(['logo-grid', 'logo-grid-q16'])} for the grid and ${range(['logo-shapes', 'logo-shapes-q16'])} for the shapes.`,
    `- The logo variants still cost ${f1(Math.min(...lb))}–${f1(Math.max(...lb))} B per image (spread), ${(Math.min(...lb) / pt('lqip-16-webp').bytes).toFixed(1)}–${(Math.max(...lb) / pt('lqip-16-webp').bytes).toFixed(1)}× ${code('lqip-16-webp')}; SSIM ${f3(ssim('logo-grid-q16'))} for ${code('logo-grid-q16')}, ${f3(ssim('logo-shapes-q16'))} for ${code('logo-shapes-q16')}.`,
    `- pixels v2: ${code('pixels')} ${at('pixels')}, ${code('pixels-q16')} ${at('pixels-q16')}, ${code('pixels3-q16')} ${at('pixels3-q16')}; with the 4-grey palette ${code('pixels-palette')} ${at('pixels-palette')}, ${code('pixels5-palette')} ${at('pixels5-palette')}.`
  ].join('\n')

  // renderers and timings
  if (browser) {
    const diffs = res.similarity.map((s) => ({ m: s.method, d: (browser.methods.find((b) => b.method === s.method)?.ssim.mean ?? NaN) - s.ssim.mean }))
    const big = diffs.filter((x) => Math.abs(x.d) > 0.011)
    const r = browser.methods.filter((m) => m.renderMs).map((m) => m.renderMs as { min: number; median: number; max: number })
    const d = browser.blurhashDecode25Ms
    out.renderers = [
      `- sharp and Chromium agree within ${f3(Math.max(...diffs.filter((x) => Math.abs(x.d) <= 0.011).map((x) => Math.abs(x.d))))} SSIM for ${diffs.length - big.length} methods; Chromium scores ${f3(Math.min(...big.map((x) => x.d)))}–${f3(Math.max(...big.map((x) => x.d)))} higher for the ${big.length} blurred ones (${big.map((x) => code(x.m)).join(', ')}).`,
      r.length ? `- Chromium render of 25 placeholders (median of 3 per method): ${Math.min(...r.map((x) => x.median)).toFixed(0)}–${Math.max(...r.map((x) => x.median)).toFixed(0)} ms; single runs ${Math.min(...r.map((x) => x.min)).toFixed(0)}–${Math.max(...r.map((x) => x.max)).toFixed(0)} ms.` : '',
      d ? `- blurhash decode of 25 hashes at 32 px in Node: median ${d.median.toFixed(1)} ms (min ${d.min.toFixed(1)}, max ${d.max.toFixed(1)}).` : ''
    ].filter(Boolean).join('\n')
  }

  // recommendation
  const blurInc = spread(increment(bestRow('blurhash', 'spread', 25, 'br11'), res.rows, 'br11')).median
  const shapesFront = S.filter((p) => /^shapes\d*-q16$/.test(p.method))
  const embedNote = (n: string) => `${code(n)}: ${['spread', 'adjacent'].map((l) => ['br11', 'gzip9'].map((k) => `${KEY_LABEL[k as SizeKey]} ${l} ${bestRow(n, l as Layout, 25, k as SizeKey).strategy}`).join(', ')).join(', ')}`
  out.recommendation = [
    `1. **Default for photo grids: ${code('lqip-16-webp')}** (${at('lqip-16-webp')}, N=25, Brotli 11, spread). Smaller: ${code('lqip-12-webp')} (${at('lqip-12-webp')}) or ${code('lqip-8-webp')} (${at('lqip-8-webp')}); closer: ${code('lqip-32-avif')} (${at('lqip-32-avif')}).`,
    `2. **SQIP when its look is wanted:** sqip-plugin-shapes forms the whole SQIP front (${S.every((p) => p.method.startsWith('shapes')) ? 'every point' : 'not every point'}); its ${code('colorLevels: 16')} points: ${shapesFront.map((p) => `${p.method.match(/^shapes(\d*)/)?.[1] || '8'} shapes ${f1(p.bytes)} B / ${f3(p.ssim)}`).join(', ')}. SSIM ${f3(S.find((p) => p.method === 'shapes6-q16')?.ssim ?? NaN)} or more needs 6 shapes or more.`,
    `   - For a blurred SQIP: ${code('primitive3-blur-q16')} ${at('primitive3-blur-q16')} against the default ${code(DEFAULT)} ${at(DEFAULT)}.`,
    `   - Cheapest embedding at N=25 (more in the embedding table): ${['sqip-default', 'primitive3-blur-q16', 'shapes2-q16'].map(embedNote).join('; ')}.`,
    `3. **blurhash** costs ${f1(blurInc)} B per extra image (N 10→25, Brotli 11, spread) once its script is on the page, and ${f1(pt('blurhash').bytes)} B on average at N=25, at SSIM ${f3(ssim('blurhash'))}. On that average, ${(['LQIP', 'SQIP'] as const).map((f) => { const d = pts.find((p) => p.family === f && p.bytes <= pt('blurhash').bytes && p.ssim >= ssim('blurhash')); return d ? `${code(d.method)} (${at(d.method)}) is cheaper and more similar` : `no ${f} is both cheaper and more similar` }).join(', and ')}.`,
    `4. **SQIP is smaller than the smallest LQIP in ${sqipWins.length} of ${cells.length} cells**, all at N ≥ ${minWinN}, by at most ${f1(Math.max(...sqipWins.map((c) => c.a.b - c.b.b)))} B per image. ${lqipCloser === pairs.length ? `Wherever an LQIP fits the same budget, it is closer to the photo (${pairs.length} of ${pairs.length} front points), so SQIP does not save bytes at equal likeness.` : `An LQIP in the same budget is closer to the photo in ${lqipCloser} of ${pairs.length} front points.`}`
  ].join('\n')
  return out
}

// a block never spans another block's opening marker, so an empty block cannot swallow the text after it
const BLOCK = /<!-- claims:(\w+) -->\n(?:(?!<!-- claims:)[\s\S])*?<!-- \/claims -->/g

/** REPORT.md with every claims block replaced by the generated text; throws on an unknown block. */
export function fillReport(report: string, blocks: Record<string, string>): string {
  return report.replace(BLOCK, (_, name: string) => {
    if (!(name in blocks)) throw new Error(`REPORT.md has an unknown claims block: ${name}`)
    return `<!-- claims:${name} -->\n${blocks[name]}\n<!-- /claims -->`
  })
}
