/**
 * Working image, shape geometry and a scanline rasterizer that samples pixel
 * centres. Shapes use integer parameters at working resolution, so the SVG
 * output describes exactly what was optimised.
 */
import type { ShapeElement } from 'sqip'

type Ring = number[] // x0, y0, x1, y1, ...

export type ShapeKind =
  'triangle' | 'rect' | 'ellipse' | 'rotatedellipse' | 'polygon' | 'custom'

/**
 * Vertex kinds (triangle, polygon): p = [x0, y0, x1, y1, ...].
 * Box kinds (rect, ellipse, rotatedellipse, custom):
 * p = [cx, cy, halfWidth, halfHeight, rotationDegrees].
 */
export interface Shape {
  kind: ShapeKind
  p: number[]
}

export interface PlacedShape extends Shape {
  color: [number, number, number]
  alpha: number
}

export type RGB = [number, number, number]

export interface Level {
  width: number
  height: number
  /** max(width, height) */
  size: number
  /** target RGB, flattened onto the background */
  target: Float32Array
  /** current render RGB */
  canvas: Float32Array
}

export const isVertexKind = (kind: ShapeKind) =>
  kind === 'triangle' || kind === 'polygon'

const RAD = Math.PI / 180
const UNIT_RECT: Ring = [0, 0, 1, 0, 1, 1, 0, 1]

/** Rounded affine matrix [a b c d e f] mapping the unit box onto a box shape. */
export function boxMatrix(p: number[]): number[] {
  const [cx, cy, hw, hh, rotation] = p
  const cos = Math.cos(rotation * RAD)
  const sin = Math.sin(rotation * RAD)
  const a = 2 * hw * cos
  const b = 2 * hw * sin
  const c = -2 * hh * sin
  const d = 2 * hh * cos
  return [a, b, c, d, cx - (a + c) / 2, cy - (b + d) / 2].map(
    (v) => Math.round(v * 1000) / 1000
  )
}

/** Integer corners of a (rotated) rect. */
export function rectCorners(p: number[]): number[] {
  const m = boxMatrix(p)
  const out: number[] = []
  for (let k = 0; k < 8; k += 2) {
    const u = UNIT_RECT[k]
    const v = UNIT_RECT[k + 1]
    out.push(
      Math.round(m[0] * u + m[2] * v + m[4]),
      Math.round(m[1] * u + m[3] * v + m[5])
    )
  }
  return out
}

/** Polygons of a shape in working coordinates (not for ellipses). */
function shapeElements(
  shape: Shape,
  custom: ShapeElement[] | null
): ShapeElement[] {
  if (isVertexKind(shape.kind)) return [{ rings: [shape.p], evenodd: false }]
  if (shape.kind === 'rect') {
    return [{ rings: [rectCorners(shape.p)], evenodd: false }]
  }
  if (!custom) throw new Error('Missing custom shape geometry')
  const m = boxMatrix(shape.p)
  return custom.map(({ rings, evenodd }) => ({
    evenodd,
    rings: rings.map((ring) => {
      const out = new Array<number>(ring.length)
      for (let k = 0; k < ring.length; k += 2) {
        out[k] = m[0] * ring[k] + m[2] * ring[k + 1] + m[4]
        out[k + 1] = m[1] * ring[k] + m[3] * ring[k + 1] + m[5]
      }
      return out
    })
  }))
}

/** Scanline spans: triples of (y, xStart, xEnd exclusive). */
export class Spans {
  data = new Int32Array(3 * 256)
  count = 0

  push(y: number, xa: number, xb: number) {
    if (3 * (this.count + 1) > this.data.length) {
      const grown = new Int32Array(this.data.length * 2)
      grown.set(this.data)
      this.data = grown
    }
    this.data[3 * this.count] = y
    this.data[3 * this.count + 1] = xa
    this.data[3 * this.count + 2] = xb
    this.count++
  }
}

// Scratch crossings for polygon scanlines
let crossX = new Float64Array(64)
let crossDir = new Int8Array(64)
let crossElement = new Int32Array(64)

function polygonSpans(level: Level, elements: ShapeElement[], spans: Spans) {
  const windings = new Int32Array(elements.length)
  let ymin = Infinity
  let ymax = -Infinity
  let edges = 0
  for (const { rings } of elements) {
    for (const ring of rings) {
      edges += ring.length / 2
      for (let k = 1; k < ring.length; k += 2) {
        if (ring[k] < ymin) ymin = ring[k]
        if (ring[k] > ymax) ymax = ring[k]
      }
    }
  }
  if (crossX.length < edges) {
    crossX = new Float64Array(edges * 2)
    crossDir = new Int8Array(edges * 2)
    crossElement = new Int32Array(edges * 2)
  }
  const y0 = Math.max(0, Math.ceil(ymin - 0.5))
  const y1 = Math.min(level.height - 1, Math.ceil(ymax - 0.5) - 1)
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5
    let count = 0
    for (let e = 0; e < elements.length; e++) {
      for (const ring of elements[e].rings) {
        const n = ring.length
        for (let k = 0; k < n; k += 2) {
          const next = k + 2 === n ? 0 : k + 2
          const ay = ring[k + 1]
          const by = ring[next + 1]
          if (ay <= yc === by <= yc) continue
          // Insertion sort by x while collecting
          const x = ring[k] + ((yc - ay) * (ring[next] - ring[k])) / (by - ay)
          let j = count++
          while (j > 0 && crossX[j - 1] > x) {
            crossX[j] = crossX[j - 1]
            crossDir[j] = crossDir[j - 1]
            crossElement[j] = crossElement[j - 1]
            j--
          }
          crossX[j] = x
          crossDir[j] = by > ay ? 1 : -1
          crossElement[j] = e
        }
      }
    }
    // Every element has its own fill rule, the span covers their union
    let filled = 0
    let start = 0
    for (let j = 0; j < count; j++) {
      const e = crossElement[j]
      const mask = elements[e].evenodd ? 1 : -1
      const was = (windings[e] & mask) !== 0
      windings[e] += crossDir[j]
      const is = (windings[e] & mask) !== 0
      if (was === is) continue
      if (is) {
        if (filled++ === 0) start = crossX[j]
      } else if (--filled === 0) {
        const xa = Math.max(0, Math.ceil(start - 0.5))
        const xb = Math.min(level.width, Math.ceil(crossX[j] - 0.5))
        if (xb > xa) spans.push(y, xa, xb)
      }
    }
  }
}

function ellipseSpans(level: Level, p: number[], spans: Spans) {
  const [cx, cy, rx, ry, rotation] = p
  const cos = Math.cos(rotation * RAD)
  const sin = Math.sin(rotation * RAD)
  const A = (cos * cos) / (rx * rx) + (sin * sin) / (ry * ry)
  const B = 2 * cos * sin * (1 / (rx * rx) - 1 / (ry * ry))
  const C = (sin * sin) / (rx * rx) + (cos * cos) / (ry * ry)
  const halfHeight = Math.sqrt(rx * rx * sin * sin + ry * ry * cos * cos)
  const y0 = Math.max(0, Math.ceil(cy - halfHeight - 0.5))
  const y1 = Math.min(level.height - 1, Math.floor(cy + halfHeight - 0.5))
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    const disc = B * B * dy * dy - 4 * A * (C * dy * dy - 1)
    if (disc <= 0) continue
    const root = Math.sqrt(disc)
    const xa = Math.max(0, Math.ceil(cx + (-B * dy - root) / (2 * A) - 0.5))
    const xb = Math.min(
      level.width,
      Math.ceil(cx + (-B * dy + root) / (2 * A) - 0.5)
    )
    if (xb > xa) spans.push(y, xa, xb)
  }
}

/** Rasterizes a shape into spans (reset first). */
export function rasterize(
  level: Level,
  shape: Shape,
  custom: ShapeElement[] | null,
  spans: Spans
) {
  spans.count = 0
  if (shape.kind === 'ellipse' || shape.kind === 'rotatedellipse') {
    ellipseSpans(level, shape.p, spans)
  } else {
    polygonSpans(level, shapeElements(shape, custom), spans)
  }
}

export interface Evaluation {
  /** change of the summed squared error, negative is better */
  delta: number
  color: RGB
  alpha: number
}

/**
 * Closed-form best colour for the rasterized spans and each candidate alpha.
 * For alpha a and residual R = T - (1 - a) C the optimal colour is mean(R) / a
 * (clamped and rounded); the error change follows from per-channel sums, so
 * only covered pixels are visited once, whatever the number of alphas.
 */
export function evaluate(
  level: Level,
  spans: Spans,
  alphas: number[],
  colorStep = 1
): Evaluation | null {
  const { target, canvas, width } = level
  const sumD = [0, 0, 0]
  const sumC = [0, 0, 0]
  const sumDD = [0, 0, 0]
  const sumDC = [0, 0, 0]
  const sumCC = [0, 0, 0]
  let n = 0
  const { data } = spans
  for (let s = 0; s < spans.count; s++) {
    const y = data[3 * s]
    const xa = data[3 * s + 1]
    const xb = data[3 * s + 2]
    n += xb - xa
    for (let ch = 0; ch < 3; ch++) {
      let d1 = 0
      let c1 = 0
      let dd = 0
      let dc = 0
      let cc = 0
      for (
        let i = (y * width + xa) * 3 + ch;
        i < (y * width + xb) * 3;
        i += 3
      ) {
        const c = canvas[i]
        const d = target[i] - c
        d1 += d
        c1 += c
        dd += d * d
        dc += d * c
        cc += c * c
      }
      sumD[ch] += d1
      sumC[ch] += c1
      sumDD[ch] += dd
      sumDC[ch] += dc
      sumCC[ch] += cc
    }
  }
  if (n === 0) return null
  const before = sumDD[0] + sumDD[1] + sumDD[2]
  let best: Evaluation | null = null
  for (const a of alphas) {
    let after = 0
    const color: RGB = [0, 0, 0]
    for (let ch = 0; ch < 3; ch++) {
      const sumR = sumD[ch] + a * sumC[ch]
      const sumRR = sumDD[ch] + 2 * a * sumDC[ch] + a * a * sumCC[ch]
      const c = Math.min(
        255,
        Math.max(0, Math.round(sumR / (a * n) / colorStep) * colorStep)
      )
      color[ch] = c
      after += sumRR - 2 * a * c * sumR + n * a * a * c * c
    }
    const delta = after - before
    if (!best || delta < best.delta) best = { delta, color, alpha: a }
  }
  return best
}

/** Alpha-blends a colour over the spans. */
export function paint(level: Level, spans: Spans, color: RGB, alpha: number) {
  const { canvas, width } = level
  const { data } = spans
  for (let s = 0; s < spans.count; s++) {
    const y = data[3 * s]
    const end = (y * width + data[3 * s + 2]) * 3
    for (let i = (y * width + data[3 * s + 1]) * 3; i < end; i += 3) {
      canvas[i] += alpha * (color[0] - canvas[i])
      canvas[i + 1] += alpha * (color[1] - canvas[i + 1])
      canvas[i + 2] += alpha * (color[2] - canvas[i + 2])
    }
  }
}

export function fillCanvas(level: Level, color: RGB) {
  for (let i = 0; i < level.canvas.length; i += 3) {
    level.canvas[i] = color[0]
    level.canvas[i + 1] = color[1]
    level.canvas[i + 2] = color[2]
  }
}
