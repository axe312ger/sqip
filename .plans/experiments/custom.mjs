import { writeFile } from 'node:fs/promises'
import { listImages, prepare, score, runApproach, APPROACHES } from './run.mjs'
import { setCustomPoly } from './lib.mjs'
const heart = Array.from({ length: 40 }, (_, i) => {
  const t = (i / 40) * Math.PI * 2
  return [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]
})
const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.4 : 1; return [r * Math.cos(a), r * Math.sin(a)] })
function unit(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  return pts.map(([x, y]) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)])
}
const pathOf = (u) => 'M' + u.map((p) => p.map((v) => +v.toFixed(3)).join(' ')).join(' ') + 'z'
const images = await listImages()
const preps = []
for (const p of images) preps.push([p, await prepare(p, [64])])
for (const [shapeName, pts] of [['heart', heart], ['star', star]]) {
  const u = unit(pts); setCustomPoly(u); const d = pathOf(u)
  for (const [label, kinds] of [[`${shapeName} only`, ['poly']], [`${shapeName}+ell+rect+tri`, ['poly', 'ell', 'rect', 'tri']]]) {
    for (const N of [8, 16]) {
      let s = 0, r = 0, ms = 0, raw = 0, gz = 0, el = 0, polyShare = 0, shown = false
      for (const [p, prep] of preps) {
        const x = runApproach(prep, 'C64p', N, p, { cfg: { kinds, polishAge: 80 }, svg: { customPath: d, useDef: !!process.env.USEDEF } })
        const sc = await score(x.svg, prep)
        s += sc.ssim; r += sc.rmse; ms += x.ms; raw += sc.rawBytes; gz += sc.gzipBytes; el += sc.elements
        polyShare += x.res.shapes.filter((q) => q.kind === 'poly').length / x.res.shapes.length
        if (p.includes('beach.jpg') && p.includes('demo') && N === 16) await writeFile(`/tmp/shapes-${shapeName}-${kinds.length}.svg`, x.svg)
      }
      const n = preps.length
      console.log(`| ${label} | ${N} | ${(s / n).toFixed(4)} | ${(r / n).toFixed(2)} | ${(ms / n).toFixed(0)} | ${(raw / n).toFixed(0)} | ${(gz / n).toFixed(0)} | ${(el / n).toFixed(1)} | ${(100 * polyShare / n).toFixed(0)}% |`)
    }
  }
}
