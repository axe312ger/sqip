/**
 * Greedy shape placement: candidates are fitted to blobs of the residual
 * error (second moments → ellipse / rect / triangle / polygon / custom box),
 * optionally joined by error-guided random candidates, refined by hill
 * climbing, optionally searched coarse-to-fine, then polished by
 * re-optimising every shape against all others.
 */
import type { ShapeElement } from 'sqip'
import { gaussian, type Random } from './prng.js'
import {
  type Evaluation,
  type Level,
  type PlacedShape,
  type RGB,
  type Shape,
  type ShapeKind,
  Spans,
  evaluate,
  fillCanvas,
  isVertexKind,
  paint,
  rasterize
} from './raster.js'

export interface Preset {
  /** working sizes (longer side), coarse to fine */
  sizes: number[]
  /** hill-climb patience per size */
  ages: number[]
  /** moment-fit seeds per shape */
  seeds: number
  /** extra error-guided random candidates per shape */
  guided: number
  polishRounds: number
  polishAge: number
}

export interface SearchOptions {
  kinds: ShapeKind[]
  alphas: number[]
  custom: ShapeElement[] | null
  /** Width to height ratio every custom shape keeps, null stretches freely */
  ratio: number | null
  random: Random
  /** Prefer shapes that need little text, off by default */
  compact?: boolean
}

const RAD = Math.PI / 180
/** Squared error per pixel that one byte has to remove. */
const BYTE_COST = 8
const BLOB_RADII = [0.07, 0.14, 0.28]
const TRIANGLE_PHASES = [0, 60, 90, 150]

type Candidate = [Shape, Evaluation]

export class ShapeSearch {
  private spans = new Spans()
  private cdf = new Float64Array(0)

  constructor(private options: SearchOptions) {}

  /** Places up to `count` shapes; levels are coarse to fine. */
  place(
    levels: Level[],
    count: number,
    background: RGB,
    preset: Preset
  ): PlacedShape[] {
    const fine = levels[levels.length - 1]
    for (const level of levels) fillCanvas(level, background)
    let shapes: PlacedShape[] = []
    for (let n = 0; n < count; n++) {
      let found = this.search(levels[0], preset.ages[0], preset)
      for (let l = 1; l < levels.length && found; l++) {
        const shape = this.keepRatio(
          scaleShape(found[0], levels[l].size / levels[l - 1].size)
        )
        const evaluation = this.score(levels[l], shape)
        found = evaluation
          ? this.climb(levels[l], shape, evaluation, preset.ages[l])
          : null
      }
      if (!found || found[1].delta >= 0) continue
      const placed = toPlaced(found)
      for (const level of levels) {
        this.paintShape(
          level,
          level === fine ? placed : scaleShape(placed, level.size / fine.size),
          placed
        )
      }
      shapes.push(placed)
    }
    for (let round = 0; round < preset.polishRounds; round++) {
      shapes = this.polish(fine, shapes, background, preset)
    }
    return shapes
  }

  /**
   * Takes each shape out in turn, re-renders the others and re-optimises it
   * as the top layer: climbing from itself and from a fresh search.
   */
  private polish(
    level: Level,
    shapes: PlacedShape[],
    background: RGB,
    preset: Preset
  ): PlacedShape[] {
    const result = shapes.slice()
    for (let k = 0; k < shapes.length; k++) {
      const shape = result.shift() as PlacedShape
      fillCanvas(level, background)
      for (const other of result) this.paintShape(level, other, other)
      const evaluation = this.score(level, shape)
      let best = evaluation
        ? this.climb(level, shape, evaluation, preset.polishAge)
        : null
      const fresh = this.search(level, preset.polishAge, preset)
      if (fresh && (!best || fresh[1].delta < best[1].delta)) best = fresh
      if (best && best[1].delta < 0) {
        const placed = toPlaced(best)
        this.paintShape(level, placed, placed)
        result.push(placed)
      }
    }
    return result
  }

  /** Same area, but with the proportions of the custom shape. */
  private keepRatio(shape: Shape): Shape {
    const { ratio } = this.options
    if (ratio === null || shape.kind !== 'custom') return shape
    const p = shape.p.slice()
    const side = Math.sqrt(p[2] * p[3])
    // Tenths: whole units would visibly distort small shapes
    const tenths = (value: number) => Math.max(0.1, Math.round(value * 10) / 10)
    p[2] = tenths(side * Math.sqrt(ratio))
    p[3] = tenths(side / Math.sqrt(ratio))
    return { ...shape, p }
  }

  private paintShape(level: Level, shape: Shape, paintWith: PlacedShape) {
    rasterize(level, shape, this.options.custom, this.spans)
    paint(level, this.spans, paintWith.color, paintWith.alpha)
  }

  private score(level: Level, shape: Shape): Evaluation | null {
    if (!isValid(shape)) return null
    rasterize(level, shape, this.options.custom, this.spans)
    if (!this.options.compact) {
      return evaluate(level, this.spans, this.options.alphas)
    }
    // Colors as #rgb, and every shape has to be worth its text
    const evaluation = evaluate(level, this.spans, this.options.alphas, 17)
    if (evaluation) {
      const bytes = 5 + 0.45 * shape.p.join('').length
      evaluation.delta += BYTE_COST * bytes * level.width * level.height
    }
    return evaluation
  }

  private search(level: Level, age: number, preset: Preset): Candidate | null {
    const total = this.buildErrorCdf(level)
    if (total <= 0) return null
    let best: Candidate | null = null
    const consider = (candidate: Shape) => {
      const shape = this.keepRatio(candidate)
      const evaluation = this.score(level, shape)
      if (evaluation && (!best || evaluation.delta < best[1].delta)) {
        best = [shape, evaluation]
      }
    }
    for (let s = 0; s < preset.seeds; s++) {
      for (const shape of this.momentCandidates(level, total)) consider(shape)
    }
    const { random, kinds } = this.options
    for (let g = 0; g < preset.guided || (g < 8 && !best); g++) {
      const [x, y] = this.sampleError(level, total)
      const kind = kinds[Math.floor(random() * kinds.length)]
      consider(
        this.around(
          level,
          kind,
          x + random(),
          y + random(),
          logSize(level, random)
        )
      )
    }
    if (!best) return null
    const [shape, evaluation] = best as Candidate
    return this.climb(level, shape, evaluation, age)
  }

  private climb(
    level: Level,
    shape: Shape,
    evaluation: Evaluation,
    age: number
  ): Candidate {
    let current = shape
    let best = evaluation
    for (let fails = 0; fails < age;) {
      const candidate = this.keepRatio(this.mutate(level, current))
      const next = this.score(level, candidate)
      if (next && next.delta < best.delta) {
        current = candidate
        best = next
        fails = 0
      } else {
        fails++
      }
    }
    return [current, best]
  }

  /** Squared error per pixel as a cumulative distribution; returns its total. */
  private buildErrorCdf(level: Level): number {
    const { target, canvas } = level
    const pixels = level.width * level.height
    if (this.cdf.length < pixels) this.cdf = new Float64Array(pixels)
    let total = 0
    for (let i = 0; i < pixels; i++) {
      const d0 = target[3 * i] - canvas[3 * i]
      const d1 = target[3 * i + 1] - canvas[3 * i + 1]
      const d2 = target[3 * i + 2] - canvas[3 * i + 2]
      total += d0 * d0 + d1 * d1 + d2 * d2
      this.cdf[i] = total
    }
    return total
  }

  private sampleError(level: Level, total: number): [number, number] {
    const t = this.options.random() * total
    let lo = 0
    let hi = level.width * level.height - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (this.cdf[mid] < t) lo = mid + 1
      else hi = mid
    }
    return [lo % level.width, Math.floor(lo / level.width)]
  }

  /**
   * Picks an error pixel, collects nearby pixels whose residual colour points
   * the same way (mean-shifted window), and fits shapes to the blob's mean
   * and covariance at three window sizes.
   */
  private momentCandidates(level: Level, total: number): Shape[] {
    const { target, canvas, width, height } = level
    const [px, py] = this.sampleError(level, total)
    const residual = [0, 0, 0]
    let m = 0
    for (let y = Math.max(0, py - 1); y <= Math.min(height - 1, py + 1); y++) {
      for (let x = Math.max(0, px - 1); x <= Math.min(width - 1, px + 1); x++) {
        const i = (y * width + x) * 3
        for (let ch = 0; ch < 3; ch++)
          residual[ch] += target[i + ch] - canvas[i + ch]
        m++
      }
    }
    for (let ch = 0; ch < 3; ch++) residual[ch] /= m
    const norm = residual[0] ** 2 + residual[1] ** 2 + residual[2] ** 2
    if (norm < 1) return []
    const shapes: Shape[] = []
    for (const fraction of BLOB_RADII) {
      const radius = Math.max(3, level.size * fraction)
      let cx = px + 0.5
      let cy = py + 0.5
      let sw = 0
      let sx = 0
      let sy = 0
      let sxx = 0
      let sxy = 0
      let syy = 0
      for (let iteration = 0; iteration < 3; iteration++) {
        sw = sx = sy = sxx = sxy = syy = 0
        const x0 = Math.max(0, Math.floor(cx - radius))
        const x1 = Math.min(width - 1, Math.ceil(cx + radius))
        const y0 = Math.max(0, Math.floor(cy - radius))
        const y1 = Math.min(height - 1, Math.ceil(cy + radius))
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const i = (y * width + x) * 3
            const dot =
              ((target[i] - canvas[i]) * residual[0] +
                (target[i + 1] - canvas[i + 1]) * residual[1] +
                (target[i + 2] - canvas[i + 2]) * residual[2]) /
              norm
            if (dot <= 0.25) continue
            const w = Math.min(1, dot)
            const X = x + 0.5
            const Y = y + 0.5
            sw += w
            sx += w * X
            sy += w * Y
            sxx += w * X * X
            sxy += w * X * Y
            syy += w * Y * Y
          }
        }
        if (sw < 3) break
        cx = sx / sw
        cy = sy / sw
      }
      if (sw < 3) continue
      const mx = sx / sw
      const my = sy / sw
      const vxx = sxx / sw - mx * mx + 0.25
      const vyy = syy / sw - my * my + 0.25
      const vxy = sxy / sw - mx * my
      shapes.push(...this.fitShapes(level, mx, my, vxx, vyy, vxy))
    }
    return shapes
  }

  /** Shapes matching a blob with the given mean and covariance. */
  private fitShapes(
    level: Level,
    mx: number,
    my: number,
    vxx: number,
    vyy: number,
    vxy: number
  ): Shape[] {
    const trace = vxx + vyy
    const disc = Math.sqrt(
      Math.max(0, (trace * trace) / 4 - (vxx * vyy - vxy * vxy))
    )
    const major = Math.sqrt(trace / 2 + disc)
    const minor = Math.sqrt(Math.max(0.1, trace / 2 - disc))
    const angle = 0.5 * Math.atan2(2 * vxy, vxx - vyy)
    const rotation = ((Math.round(angle / RAD) % 180) + 180) % 180
    const cx = Math.round(mx)
    const cy = Math.round(my)
    const box = (scale: number, rot: number, a = major, b = minor) => [
      cx,
      cy,
      Math.max(1, Math.round(scale * a)),
      Math.max(1, Math.round(scale * b)),
      rot
    ]
    const shapes: Shape[] = []
    for (const kind of this.options.kinds) {
      switch (kind) {
        case 'rotatedellipse':
          shapes.push({ kind, p: box(2, rotation) })
          break
        case 'ellipse':
          shapes.push({ kind, p: box(2, 0, Math.sqrt(vxx), Math.sqrt(vyy)) })
          break
        case 'rect':
          shapes.push({ kind, p: box(Math.sqrt(3), rotation) })
          break
        case 'custom':
          shapes.push({ kind, p: box(1.9, rotation) })
          break
        case 'polygon': {
          const cos = Math.cos(angle)
          const sin = Math.sin(angle)
          const a = Math.sqrt(3) * major
          const b = Math.sqrt(3) * minor
          const p: number[] = []
          for (const [u, v] of [
            [-a, -b],
            [a, -b],
            [a, b],
            [-a, b]
          ]) {
            p.push(
              clamp(mx + u * cos - v * sin, level.width),
              clamp(my + u * sin + v * cos, level.height)
            )
          }
          shapes.push({ kind, p })
          break
        }
        case 'triangle': {
          const cos = Math.cos(angle)
          const sin = Math.sin(angle)
          for (const phase of TRIANGLE_PHASES) {
            const p: number[] = []
            for (let k = 0; k < 3; k++) {
              const t = (phase + 120 * k) * RAD
              const u = Math.cos(t) * major * Math.sqrt(8)
              const v = Math.sin(t) * minor * Math.sqrt(8)
              p.push(
                clamp(mx + u * cos - v * sin, level.width),
                clamp(my + u * sin + v * cos, level.height)
              )
            }
            shapes.push({ kind, p })
          }
          break
        }
      }
    }
    return shapes
  }

  /** Random shape of `kind` centred near (cx, cy). */
  private around(
    level: Level,
    kind: ShapeKind,
    cx: number,
    cy: number,
    size: number
  ): Shape {
    const { random } = this.options
    if (isVertexKind(kind)) {
      const corners = kind === 'triangle' ? 3 : 4
      const start = random() * 2 * Math.PI
      const p: number[] = []
      for (let k = 0; k < corners; k++) {
        const a =
          start + (k * 2 * Math.PI) / corners + (random() - 0.5) * (4 / corners)
        const r = size * (0.5 + random() * 0.7)
        p.push(
          clamp(cx + Math.cos(a) * r, level.width),
          clamp(cy + Math.sin(a) * r, level.height)
        )
      }
      return { kind, p }
    }
    return {
      kind,
      p: [
        Math.round(cx),
        Math.round(cy),
        Math.max(1, Math.round(size * (0.4 + random() * 0.6))),
        Math.max(1, Math.round(size * (0.25 + random() * 0.75))),
        kind === 'ellipse' ? 0 : Math.floor(random() * 180)
      ]
    }
  }

  private mutate(level: Level, shape: Shape): Shape {
    const { random } = this.options
    const p = shape.p.slice()
    const r = random()
    const scale = level.size * (r < 0.35 ? 0.015 : r < 0.6 ? 0.04 : 0.1)
    const step = () => {
      const v = Math.round(gaussian(random) * scale)
      return v === 0 ? (random() < 0.5 ? -1 : 1) : v
    }
    if (isVertexKind(shape.kind)) {
      if (random() < 0.15) {
        const dx = step()
        const dy = step()
        for (let k = 0; k < p.length; k += 2) {
          p[k] = clamp(p[k] + dx, level.width)
          p[k + 1] = clamp(p[k + 1] + dy, level.height)
        }
      } else {
        const k = 2 * Math.floor((random() * p.length) / 2)
        p[k] = clamp(p[k] + step(), level.width)
        p[k + 1] = clamp(p[k + 1] + step(), level.height)
      }
      return { kind: shape.kind, p }
    }
    const rotates = shape.kind !== 'ellipse'
    const k = random() * (rotates ? 1 : 0.8)
    if (k < 0.3) {
      p[0] = clamp(p[0] + step(), level.width - 1)
      p[1] = clamp(p[1] + step(), level.height - 1)
    } else if (k < 0.55) {
      p[2] = Math.max(1, p[2] + step())
    } else if (k < 0.8) {
      p[3] = Math.max(1, p[3] + step())
    } else {
      p[4] = (((p[4] + Math.round(gaussian(random) * 20)) % 180) + 180) % 180
    }
    return { kind: shape.kind, p }
  }
}

function clamp(value: number, max: number) {
  return Math.max(0, Math.min(max, Math.round(value)))
}

function logSize(level: Level, random: Random) {
  const lo = Math.log(0.03)
  const hi = Math.log(0.45)
  return level.size * Math.exp(lo + random() * (hi - lo))
}

/** Twice the signed polygon area must not vanish. */
function isValid(shape: Shape) {
  if (!isVertexKind(shape.kind)) return true
  const p = shape.p
  let twiceArea = 0
  for (let k = 0; k < p.length; k += 2) {
    const next = (k + 2) % p.length
    twiceArea += p[k] * p[next + 1] - p[next] * p[k + 1]
  }
  return Math.abs(twiceArea) >= 2
}

export function scaleShape<T extends Shape>(shape: T, factor: number): T {
  const p = shape.p.slice()
  if (isVertexKind(shape.kind)) {
    for (let k = 0; k < p.length; k++) p[k] = Math.round(p[k] * factor)
  } else {
    for (let k = 0; k < 4; k++) p[k] = Math.round(p[k] * factor)
    p[2] = Math.max(1, p[2])
    p[3] = Math.max(1, p[3])
  }
  return { ...shape, p }
}

function toPlaced([shape, evaluation]: Candidate): PlacedShape {
  return {
    kind: shape.kind,
    p: shape.p,
    color: evaluation.color,
    alpha: evaluation.alpha
  }
}
