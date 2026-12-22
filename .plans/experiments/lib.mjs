// Experimental shape placement lib. Plain JS, ints only, ports to TS easily.
import sharp from 'sharp'

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hashStr(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

// ---------- levels (working image + current canvas) ----------
export function dims(width, height, longer) {
  const s = longer / Math.max(width, height)
  return [Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))]
}
export async function loadLevel(input, longer) {
  const meta = await sharp(input).metadata()
  const [w, h] = dims(meta.width, meta.height, longer)
  const buf = await sharp(input).toColourspace('srgb').flatten({ background: '#fff' })
    .resize(w, h, { fit: 'fill' }).raw().toBuffer()
  const T = Float32Array.from(buf)
  return { w, h, longer, T, C: new Float32Array(T.length), err: new Float64Array(w * h), cdf: new Float64Array(w * h) }
}
export function meanColor(L) {
  const m = [0, 0, 0]; const n = L.w * L.h
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) m[c] += L.T[i * 3 + c]
  return m.map((v) => Math.round(v / n))
}
function fillBg(L, bg) {
  for (let i = 0; i < L.w * L.h; i++) for (let c = 0; c < 3; c++) L.C[i * 3 + c] = bg[c]
}
export function totalError(L) {
  let e = 0
  for (let i = 0; i < L.T.length; i++) { const d = L.T[i] - L.C[i]; e += d * d }
  return e
}

// ---------- shapes ----------
// kinds: tri p=[x0,y0,x1,y1,x2,y2]; ell p=[cx,cy,rx,ry,rot]; rect p=[cx,cy,hw,hh,rot];
// poly (custom unit path polygon) p=[cx,cy,sx,sy,rot]
const PX = new Float64Array(256), PY = new Float64Array(256), XS = new Float64Array(256)
let SPANS = new Int32Array(0)
let customPoly = null // [[u,v]...] in unit box [0,1]
export function setCustomPoly(pts) { customPoly = pts }
const RECT = [[0, 0], [1, 0], [1, 1], [0, 1]]
const rad = Math.PI / 180

function unitPoints(sh) {
  const [cx, cy, sx, sy, rot] = sh.p
  const u = sh.kind === 'rect' ? RECT : customPoly
  const co = Math.cos(rot * rad), si = Math.sin(rot * rad)
  for (let i = 0; i < u.length; i++) {
    const x = (u[i][0] - 0.5) * 2 * sx, y = (u[i][1] - 0.5) * 2 * sy
    PX[i] = Math.round(cx + x * co - y * si); PY[i] = Math.round(cy + x * si + y * co)
  }
  return u.length
}
export function polygonOf(sh) { // integer points actually emitted/rasterized
  let n
  if (sh.kind === 'tri') { n = 3; for (let i = 0; i < 3; i++) { PX[i] = sh.p[2 * i]; PY[i] = sh.p[2 * i + 1] } }
  else n = unitPoints(sh)
  return Array.from({ length: n }, (_, i) => [PX[i], PY[i]])
}

function polySpans(L, n) {
  let ymin = Infinity, ymax = -Infinity
  for (let i = 0; i < n; i++) { if (PY[i] < ymin) ymin = PY[i]; if (PY[i] > ymax) ymax = PY[i] }
  const y0 = Math.max(0, Math.ceil(ymin - 0.5)), y1 = Math.min(L.h - 1, Math.ceil(ymax - 0.5) - 1)
  let ns = 0
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5; let cnt = 0
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1
      const ay = PY[i], by = PY[j]
      if ((ay <= yc) !== (by <= yc)) XS[cnt++] = PX[i] + ((yc - ay) * (PX[j] - PX[i])) / (by - ay)
    }
    for (let a = 1; a < cnt; a++) { const v = XS[a]; let b = a - 1; while (b >= 0 && XS[b] > v) { XS[b + 1] = XS[b]; b-- } XS[b + 1] = v }
    for (let k = 0; k + 1 < cnt; k += 2) {
      const xa = Math.max(0, Math.ceil(XS[k] - 0.5)), xb = Math.min(L.w, Math.ceil(XS[k + 1] - 0.5))
      if (xb > xa) { SPANS[ns * 3] = y; SPANS[ns * 3 + 1] = xa; SPANS[ns * 3 + 2] = xb; ns++ }
    }
  }
  return ns
}
function ellSpans(L, p) {
  const [cx, cy, rx, ry, rot] = p
  const co = Math.cos(rot * rad), si = Math.sin(rot * rad)
  const A = (co * co) / (rx * rx) + (si * si) / (ry * ry)
  const B = 2 * co * si * (1 / (rx * rx) - 1 / (ry * ry))
  const C = (si * si) / (rx * rx) + (co * co) / (ry * ry)
  const H = Math.sqrt(rx * rx * si * si + ry * ry * co * co)
  const y0 = Math.max(0, Math.ceil(cy - H - 0.5)), y1 = Math.min(L.h - 1, Math.floor(cy + H - 0.5))
  let ns = 0
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    const disc = B * B * dy * dy - 4 * A * (C * dy * dy - 1)
    if (disc <= 0) continue
    const sq = Math.sqrt(disc)
    const xa = Math.max(0, Math.ceil(cx + (-B * dy - sq) / (2 * A) - 0.5))
    const xb = Math.min(L.w, Math.ceil(cx + (-B * dy + sq) / (2 * A) - 0.5))
    if (xb > xa) { SPANS[ns * 3] = y; SPANS[ns * 3 + 1] = xa; SPANS[ns * 3 + 2] = xb; ns++ }
  }
  return ns
}
function spansOf(L, sh) {
  if (SPANS.length < L.h * 24) SPANS = new Int32Array(L.h * 24)
  if (sh.kind === 'ell') return ellSpans(L, sh.p)
  if (sh.kind === 'tri') { for (let i = 0; i < 3; i++) { PX[i] = sh.p[2 * i]; PY[i] = sh.p[2 * i + 1] } return polySpans(L, 3) }
  return polySpans(L, unitPoints(sh))
}

// ---------- closed-form eval ----------
const R = { delta: 0, r: 0, g: 0, b: 0, a: 0.5 }
// returns delta (sum sq err change, negative = improvement); fills R
function evalShape(L, sh, alphas, q) {
  const ns = spansOf(L, sh)
  let n = 0
  let sD0 = 0, sD1 = 0, sD2 = 0, sC0 = 0, sC1 = 0, sC2 = 0
  let dd0 = 0, dd1 = 0, dd2 = 0, dc0 = 0, dc1 = 0, dc2 = 0, cc0 = 0, cc1 = 0, cc2 = 0
  const { T, C, w } = L
  for (let s = 0; s < ns; s++) {
    const y = SPANS[s * 3], xa = SPANS[s * 3 + 1], xb = SPANS[s * 3 + 2]
    let i = (y * w + xa) * 3
    for (let x = xa; x < xb; x++, i += 3) {
      const c0 = C[i], c1 = C[i + 1], c2 = C[i + 2]
      const d0 = T[i] - c0, d1 = T[i + 1] - c1, d2 = T[i + 2] - c2
      sD0 += d0; sD1 += d1; sD2 += d2; sC0 += c0; sC1 += c1; sC2 += c2
      dd0 += d0 * d0; dd1 += d1 * d1; dd2 += d2 * d2
      dc0 += d0 * c0; dc1 += d1 * c1; dc2 += d2 * c2
      cc0 += c0 * c0; cc1 += c1 * c1; cc2 += c2 * c2
    }
    n += xb - xa
  }
  if (n === 0) return Infinity
  let bestDelta = Infinity
  const old = dd0 + dd1 + dd2
  for (const a of alphas) {
    let tot = 0; const cs = [0, 0, 0]
    const sD = [sD0, sD1, sD2], sC = [sC0, sC1, sC2], dd = [dd0, dd1, dd2], dc = [dc0, dc1, dc2], cc = [cc0, cc1, cc2]
    for (let ch = 0; ch < 3; ch++) {
      const sR = sD[ch] + a * sC[ch]
      const sRR = dd[ch] + 2 * a * dc[ch] + a * a * cc[ch]
      let c = sR / (a * n)
      c = Math.min(255, Math.max(0, Math.round(c / q) * q))
      cs[ch] = c
      tot += sRR - 2 * a * c * sR + n * a * a * c * c
    }
    const delta = tot - old
    if (delta < bestDelta) { bestDelta = delta; R.delta = delta; R.r = cs[0]; R.g = cs[1]; R.b = cs[2]; R.a = a }
  }
  return bestDelta
}
function applyShape(L, sh, r, g, b, a) {
  const ns = spansOf(L, sh)
  const { C, w } = L
  for (let s = 0; s < ns; s++) {
    const y = SPANS[s * 3], xa = SPANS[s * 3 + 1], xb = SPANS[s * 3 + 2]
    let i = (y * w + xa) * 3
    for (let x = xa; x < xb; x++, i += 3) {
      C[i] = C[i] * (1 - a) + a * r; C[i + 1] = C[i + 1] * (1 - a) + a * g; C[i + 2] = C[i + 2] * (1 - a) + a * b
    }
  }
}
export function scaleShape(sh, s, L) {
  const p = sh.p.map((v) => v)
  if (sh.kind === 'tri') { for (let i = 0; i < 6; i++) p[i] = Math.round(p[i] * s) }
  else { p[0] = Math.round(p[0] * s); p[1] = Math.round(p[1] * s); p[2] = Math.max(1, Math.round(p[2] * s)); p[3] = Math.max(1, Math.round(p[3] * s)) }
  return { kind: sh.kind, p }
}

// ---------- candidate generation / mutation ----------
function clampPt(L, v, max) { return Math.max(0, Math.min(max, Math.round(v))) }
function genAround(L, rng, kind, cx, cy, size) {
  const lg = L.longer
  if (kind === 'tri') {
    const th = rng() * 6.283, p = []
    for (let k = 0; k < 3; k++) {
      const a = th + k * 2.094 + (rng() - 0.5) * 1.2, r = size * (0.5 + rng() * 0.7)
      p.push(clampPt(L, cx + Math.cos(a) * r, L.w), clampPt(L, cy + Math.sin(a) * r, L.h))
    }
    return { kind, p }
  }
  const rx = Math.max(1, Math.round(size * (0.4 + rng() * 0.6))), ry = Math.max(1, Math.round(size * (0.25 + rng() * 0.75)))
  return { kind, p: [Math.round(cx), Math.round(cy), rx, ry, Math.floor(rng() * 180)] }
}
function logSize(L, rng, lo = 0.03, hi = 0.45) { return L.longer * Math.exp(Math.log(lo) + rng() * (Math.log(hi) - Math.log(lo))) }
function randomShape(L, rng, kinds) {
  const kind = kinds[Math.floor(rng() * kinds.length)]
  return genAround(L, rng, kind, rng() * L.w, rng() * L.h, logSize(L, rng))
}
function buildCdf(L) {
  const { T, C, err, cdf } = L; let acc = 0
  for (let i = 0; i < L.w * L.h; i++) {
    const d0 = T[3 * i] - C[3 * i], d1 = T[3 * i + 1] - C[3 * i + 1], d2 = T[3 * i + 2] - C[3 * i + 2]
    err[i] = d0 * d0 + d1 * d1 + d2 * d2; acc += err[i]; cdf[i] = acc
  }
  return acc
}
function sampleErr(L, rng, total) {
  const t = rng() * total; let lo = 0, hi = L.w * L.h - 1
  while (lo < hi) { const m = (lo + hi) >> 1; if (L.cdf[m] < t) lo = m + 1; else hi = m }
  return [lo % L.w, Math.floor(lo / L.w)]
}
function guidedShape(L, rng, kinds, total) {
  const [px, py] = sampleErr(L, rng, total)
  const kind = kinds[Math.floor(rng() * kinds.length)]
  return genAround(L, rng, kind, px + rng(), py + rng(), logSize(L, rng))
}
function gauss(rng) { return Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(6.283185 * rng()) }
function mutate(L, rng, sh) {
  const p = sh.p.slice(), lg = L.longer
  const sc = lg * (rng() < 0.35 ? 0.015 : rng() < 0.6 ? 0.04 : 0.1)
  const step = () => { const v = Math.round(gauss(rng) * sc); return v === 0 ? (rng() < 0.5 ? -1 : 1) : v }
  if (sh.kind === 'tri') {
    if (rng() < 0.15) { const dx = step(), dy = step(); for (let i = 0; i < 3; i++) { p[2 * i] = clampPt(L, p[2 * i] + dx, L.w); p[2 * i + 1] = clampPt(L, p[2 * i + 1] + dy, L.h) } }
    else { const i = Math.floor(rng() * 3); p[2 * i] = clampPt(L, p[2 * i] + step(), L.w); p[2 * i + 1] = clampPt(L, p[2 * i + 1] + step(), L.h) }
  } else {
    const k = rng()
    if (k < 0.3) { p[0] = clampPt(L, p[0] + step(), L.w - 1); p[1] = clampPt(L, p[1] + step(), L.h - 1) }
    else if (k < 0.55) p[2] = Math.max(1, p[2] + step())
    else if (k < 0.8) p[3] = Math.max(1, p[3] + step())
    else p[4] = (((p[4] + Math.round(gauss(rng) * 20)) % 180) + 180) % 180
  }
  return { kind: sh.kind, p }
}
function validShape(sh) {
  if (sh.kind === 'tri') { const p = sh.p; return Math.abs((p[2] - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (p[3] - p[1])) >= 2 }
  return true
}
function climb(L, rng, sh, best, alphas, q, age, kinds) {
  let fails = 0, cur = sh
  while (fails < age) {
    const cand = mutate(L, rng, cur)
    if (!validShape(cand)) { fails++; continue }
    const d = evalShape(L, cand, alphas, q)
    if (d < best.delta) { cur = cand; best = { delta: d, r: R.r, g: R.g, b: R.b, a: R.a }; fails = 0 } else fails++
  }
  return [cur, best]
}
const snap = (d) => ({ delta: d, r: R.r, g: R.g, b: R.b, a: R.a })

// ---------- moment fit (approach C) ----------
function momentCandidates(L, rng, kinds, total, seeds, alphas, q) {
  const out = []
  const { T, C, w, h } = L
  for (let s = 0; s < seeds; s++) {
    const [px, py] = sampleErr(L, rng, total)
    // residual colour at seed: 3x3 mean
    let r0 = 0, r1 = 0, r2 = 0, m = 0
    for (let y = Math.max(0, py - 1); y <= Math.min(h - 1, py + 1); y++) for (let x = Math.max(0, px - 1); x <= Math.min(w - 1, px + 1); x++) {
      const i = (y * w + x) * 3; r0 += T[i] - C[i]; r1 += T[i + 1] - C[i + 1]; r2 += T[i + 2] - C[i + 2]; m++
    }
    r0 /= m; r1 /= m; r2 /= m
    const nn = r0 * r0 + r1 * r1 + r2 * r2
    if (nn < 1) continue
    for (const frac of [0.07, 0.14, 0.28]) {
      let cx = px + 0.5, cy = py + 0.5; const rho = Math.max(3, L.longer * frac)
      let sw = 0, mx = 0, my = 0, sxx = 0, sxy = 0, syy = 0
      for (let it = 0; it < 3; it++) {
        sw = 0; mx = 0; my = 0; sxx = 0; sxy = 0; syy = 0
        const x0 = Math.max(0, Math.floor(cx - rho)), x1 = Math.min(w - 1, Math.ceil(cx + rho))
        const y0 = Math.max(0, Math.floor(cy - rho)), y1 = Math.min(h - 1, Math.ceil(cy + rho))
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const i = (y * w + x) * 3
          const dot = ((T[i] - C[i]) * r0 + (T[i + 1] - C[i + 1]) * r1 + (T[i + 2] - C[i + 2]) * r2) / nn
          if (dot <= 0.25) continue
          const wt = Math.min(1, dot), X = x + 0.5, Y = y + 0.5
          sw += wt; mx += wt * X; my += wt * Y; sxx += wt * X * X; sxy += wt * X * Y; syy += wt * Y * Y
        }
        if (sw < 3) break
        cx = mx / sw; cy = my / sw
      }
      if (sw < 3) continue
      mx /= sw; my /= sw
      const vxx = sxx / sw - mx * mx + 0.25, vyy = syy / sw - my * my + 0.25, vxy = sxy / sw - mx * my
      const tr = vxx + vyy, det = vxx * vyy - vxy * vxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det))
      const l1 = tr / 2 + disc, l2 = Math.max(0.1, tr / 2 - disc)
      const ang = 0.5 * Math.atan2(2 * vxy, vxx - vyy), s1 = Math.sqrt(l1), s2 = Math.sqrt(l2)
      const rotDeg = ((Math.round(ang / rad) % 180) + 180) % 180
      const mk = []
      if (kinds.includes('ell')) mk.push({ kind: 'ell', p: [Math.round(mx), Math.round(my), Math.max(1, Math.round(2 * s1)), Math.max(1, Math.round(2 * s2)), rotDeg] })
      if (kinds.includes('rect')) mk.push({ kind: 'rect', p: [Math.round(mx), Math.round(my), Math.max(1, Math.round(1.732 * s1)), Math.max(1, Math.round(1.732 * s2)), rotDeg] })
      if (kinds.includes('poly')) mk.push({ kind: 'poly', p: [Math.round(mx), Math.round(my), Math.max(1, Math.round(1.9 * s1)), Math.max(1, Math.round(1.9 * s2)), rotDeg] })
      if (kinds.includes('tri')) for (const phi of [0, 60, 90, 150]) {
        const p = []; const co = Math.cos(ang), si = Math.sin(ang), k8 = Math.sqrt(8)
        for (let k = 0; k < 3; k++) {
          const t = (phi + 120 * k) * rad, ux = Math.cos(t) * s1 * k8, uy = Math.sin(t) * s2 * k8
          p.push(clampPt(L, mx + ux * co - uy * si, w), clampPt(L, my + ux * si + uy * co, h))
        }
        mk.push({ kind: 'tri', p })
      }
      for (const sh of mk) { if (!validShape(sh)) continue; const d = evalShape(L, sh, alphas, q); if (d < Infinity) out.push([sh, snap(d)]) }
    }
  }
  return out
}

// ---------- search at one level ----------
function searchLevel(L, rng, cfg, method) {
  const { kinds, alphas, q } = cfg
  let best = null, bestSh = null
  const consider = (sh, res) => { if (!best || res.delta < best.delta) { best = res; bestSh = sh } }
  if (method === 'A') {
    for (let k = 0; k < cfg.K; k++) { const sh = randomShape(L, rng, kinds); if (!validShape(sh)) continue; const d = evalShape(L, sh, alphas, q); if (d < Infinity) consider(sh, snap(d)) }
  } else if (method === 'B') {
    const total = buildCdf(L)
    for (let k = 0; k < cfg.K; k++) { const sh = guidedShape(L, rng, kinds, total); if (!validShape(sh)) continue; const d = evalShape(L, sh, alphas, q); if (d < Infinity) consider(sh, snap(d)) }
  } else if (method === 'C' || method === 'BC') {
    const total = buildCdf(L)
    if (method === 'BC') for (let k = 0; k < cfg.K; k++) { const sh = guidedShape(L, rng, kinds, total); if (!validShape(sh)) continue; const d = evalShape(L, sh, alphas, q); if (d < Infinity) consider(sh, snap(d)) }
    for (const [sh, res] of momentCandidates(L, rng, kinds, total, cfg.seeds, alphas, q)) consider(sh, res)
    if (!best) { const sh = randomShape(L, rng, kinds); const d = evalShape(L, sh, alphas, q); consider(sh, snap(d)) }
  }
  if (!best) return null
  return climb(L, rng, bestSh, best, alphas, q, cfg.age, kinds)
}

// ---------- main generate ----------
// levels: array of level objs coarse -> fine (fine last). cfg: {methods:[per level], ages:[per level], K, seeds, kinds, alphas, q}
export function generate(levels, N, cfg, seed) {
  const rng = mulberry32(seed)
  const fine = levels[levels.length - 1]
  const bg = meanColor(fine)
  for (const L of levels) fillBg(L, bg)
  const shapes = []
  for (let n = 0; n < N; n++) {
    let sh = null, res = null
    for (let li = 0; li < levels.length; li++) {
      const L = levels[li]
      if (li === 0) {
        const r = searchLevel(L, rng, { ...cfg, age: cfg.ages[0] }, cfg.methods[0])
        if (!r) break
        ;[sh, res] = r
      } else {
        const f = L.longer / levels[li - 1].longer
        sh = scaleShape(sh, f, L)
        if (!validShape(sh)) { sh = null; break }
        const d = evalShape(L, sh, cfg.alphas, cfg.q)
        ;[sh, res] = climb(L, rng, sh, snap(d), cfg.alphas, cfg.q, cfg.ages[li], cfg.kinds)
      }
    }
    if (!sh || res.delta >= 0) { continue }
    // commit to all levels
    for (let li = 0; li < levels.length; li++) {
      const L = levels[li]
      const s = L.longer / fine.longer
      const shl = li === levels.length - 1 ? sh : scaleShape(sh, s, L)
      applyShape(L, shl, res.r, res.g, res.b, res.a)
    }
    shapes.push({ ...sh, r: res.r, g: res.g, b: res.b, a: res.a })
  }
  // polish: take each shape out, re-render the rest, re-optimise it as the top layer
  for (let round = 0; round < (cfg.polish || 0); round++) {
    for (let k = 0; k < shapes.length; k++) {
      const sh0 = shapes.shift()
      fillBg(fine, bg)
      for (const s of shapes) applyShape(fine, s, s.r, s.g, s.b, s.a)
      let best = snap(evalShape(fine, sh0, cfg.alphas, cfg.q)), cur = sh0
      let alt = null
      if (cfg.polishFresh) alt = searchLevel(fine, rng, { ...cfg, age: cfg.polishAge }, cfg.methods[cfg.methods.length - 1])
      ;[cur, best] = climb(fine, rng, cur, best, cfg.alphas, cfg.q, cfg.polishAge, cfg.kinds)
      if (alt && alt[1].delta < best.delta) { cur = alt[0]; best = alt[1] }
      const ns = { kind: cur.kind, p: cur.p, r: best.r, g: best.g, b: best.b, a: best.a }
      shapes.push(ns)
      applyShape(fine, cur, best.r, best.g, best.b, best.a)
    }
  }
  fillBg(fine, bg)
  for (const s of shapes) applyShape(fine, s, s.r, s.g, s.b, s.a)
  return { w: fine.w, h: fine.h, bg, shapes, err: totalError(fine) }
}
export function resetLevels(levels) { for (const L of levels) L.C.fill(0) }

// ---------- serialisation ----------
const hex2 = (v) => v.toString(16).padStart(2, '0')
export function hexColor(r, g, b, short) {
  if (short && r % 17 === 0 && g % 17 === 0 && b % 17 === 0) return '#' + (r / 17).toString(16) + (g / 17).toString(16) + (b / 17).toString(16)
  return '#' + hex2(r) + hex2(g) + hex2(b)
}
const fmtA = (a) => (a === 1 ? '' : String(+a.toFixed(2)).replace(/^0/, ''))
// opts: {size:'wh'|'viewBox', group:bool, tag:'polygon'|'path', shortHex:bool, bgRect:'rect'|'pct', scaleTo:300,
//        customPath: string|null (unit-box d) }
export function toSvg(res, opts = {}) {
  const o = { size: 'wh', group: true, tag: 'path', shortHex: true, scaleTo: 300, ...opts }
  const { w, h, bg, shapes } = res
  const alphas = new Set(shapes.map((s) => s.a))
  const uniform = alphas.size <= 1
  const A = uniform ? shapes[0]?.a ?? 0.5 : null
  const grouped = o.group && uniform
  const sc = o.scaleTo / Math.max(w, h)
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"`
  if (o.size === 'wh') s += ` width="${Math.round(w * sc)}" height="${Math.round(h * sc)}"`
  s += '>'
  s += `<rect width="${o.bgRect === 'pct' ? '100%' : w}" height="${o.bgRect === 'pct' ? '100%' : h}" fill="${hexColor(...bg, o.shortHex)}"/>`
  if (o.customPath && o.useDef && shapes.some((x) => x.kind === 'poly')) s += `<defs><path id="a" d="${o.customPath}"/></defs>`
  if (grouped) s += `<g fill-opacity="${fmtA(A)}">`
  for (const sh of shapes) {
    const fill = hexColor(sh.r, sh.g, sh.b, o.shortHex)
    const op = grouped || sh.a === 1 ? '' : ` fill-opacity="${fmtA(sh.a)}"`
    if (sh.kind === 'ell') {
      const [cx, cy, rx, ry, rot] = sh.p
      s += `<ellipse fill="${fill}"${op} cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`
    } else if (sh.kind === 'rect' && sh.p[4] % 180 === 0) {
      const [cx, cy, hw, hh] = sh.p
      s += `<rect fill="${fill}"${op} x="${cx - hw}" y="${cy - hh}" width="${2 * hw}" height="${2 * hh}"/>`
    } else if (sh.kind === 'poly' && o.customPath) {
      const [cx, cy, sx, sy, rot] = sh.p
      s += `<${o.useDef ? 'use' : 'path'} fill="${fill}"${op} transform="translate(${cx} ${cy})${rot ? `rotate(${rot})` : ''}scale(${2 * sx} ${2 * sy})translate(-.5 -.5)"${o.useDef ? ' href="#a"' : ` d="${o.customPath}"`}/>`
    } else {
      const pts = polygonOf(sh)
      if (o.tag === 'path') s += `<path fill="${fill}"${op} d="M${pts.map((p) => p.join(' ')).join(' ')}z"/>`
      else s += `<polygon fill="${fill}"${op} points="${pts.map((p) => p.join(',')).join(' ')}"/>`
    }
  }
  if (grouped) s += '</g>'
  return s + '</svg>'
}
