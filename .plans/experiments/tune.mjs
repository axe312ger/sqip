import { listImages, prepare, score, runApproach, APPROACHES } from './run.mjs'
const [name, N, over, svgOver] = [process.argv[2], Number(process.argv[3]), JSON.parse(process.argv[4] || '{}'), JSON.parse(process.argv[5] || '{}')]
const sizes = APPROACHES[name].work
let s = 0, r = 0, ms = 0, raw = 0, gz = 0, n = 0
for (const p of await listImages()) {
  const prep = await prepare(p, sizes)
  const x = runApproach(prep, name, N, p, { cfg: over, svg: svgOver })
  const sc = await score(x.svg, prep)
  s += sc.ssim; r += sc.rmse; ms += x.ms; raw += sc.rawBytes; gz += sc.gzipBytes; n++
}
console.log(`${name} N=${N} ${JSON.stringify(over)} ${JSON.stringify(svgOver)}: ssim ${(s / n).toFixed(4)} rmse ${(r / n).toFixed(2)} ms/img ${(ms / n).toFixed(0)} raw ${(raw / n).toFixed(0)} gz ${(gz / n).toFixed(0)}`)
