/** Parses SVG path data and flattens it into closed polygon rings. */

export type Ring = number[] // x0, y0, x1, y1, ...

const CURVE_SEGMENTS = 12
const TOKEN =
  /[MmLlHhVvCcSsQqTtZzAa]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
function tokenize(d: string): string[] {
  const tokens = d.match(TOKEN) ?? []
  const rest = d.replace(TOKEN, '')
  if (/[^\s,]/.test(rest)) {
    const bad = rest.replace(/[\s,]/g, '')[0]
    throw new Error(`Invalid custom shape path: unexpected character "${bad}"`)
  }
  return tokens
}

/**
 * Parses absolute and relative M L H V C S Q T Z commands. Curves are
 * flattened into line segments. Arcs (A) are refused.
 */
export function parsePath(d: string): Ring[] {
  const tokens = tokenize(d)
  if (!tokens.length) throw new Error('Custom shape path is empty')
  const rings: Ring[] = []
  let ring: Ring = []
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  // Reflection control points for S and T
  let lastCubic: [number, number] | null = null
  let lastQuad: [number, number] | null = null
  let command = ''
  let started = false
  let i = 0

  const number = () => {
    const token = tokens[i++]
    if (token === undefined || /[a-z]/i.test(token)) {
      throw new Error(
        `Invalid custom shape path: command ${command} is missing numbers`
      )
    }
    return Number(token)
  }
  const closeRing = () => {
    if (ring.length >= 6) rings.push(ring)
    ring = []
  }
  const lineTo = (nx: number, ny: number) => {
    if (!ring.length) ring.push(x, y)
    ring.push(nx, ny)
    x = nx
    y = ny
  }
  const cubicTo = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    nx: number,
    ny: number
  ) => {
    const x0 = x
    const y0 = y
    for (let s = 1; s <= CURVE_SEGMENTS; s++) {
      const t = s / CURVE_SEGMENTS
      const u = 1 - t
      lineTo(
        u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * nx,
        u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * ny
      )
    }
    lastCubic = [x2, y2]
  }
  const quadTo = (x1: number, y1: number, nx: number, ny: number) => {
    const x0 = x
    const y0 = y
    for (let s = 1; s <= CURVE_SEGMENTS; s++) {
      const t = s / CURVE_SEGMENTS
      const u = 1 - t
      lineTo(
        u * u * x0 + 2 * u * t * x1 + t * t * nx,
        u * u * y0 + 2 * u * t * y1 + t * t * ny
      )
    }
    lastQuad = [x1, y1]
  }

  while (i < tokens.length) {
    const token = tokens[i]
    if (/[a-z]/i.test(token)) {
      command = token
      i++
      if (command === 'A' || command === 'a') {
        throw new Error(
          'Arc commands (A) are not supported in custom shape paths; convert arcs to curves (C/Q)'
        )
      }
    } else if (command === 'Z' || command === 'z') {
      throw new Error('Invalid custom shape path: numbers after Z')
    }
    if (!started && command !== 'M' && command !== 'm') {
      throw new Error('Invalid custom shape path: must start with M')
    }
    started = true
    const upper = command.toUpperCase()
    const relative = command !== upper
    const ox = relative ? x : 0
    const oy = relative ? y : 0
    const previousCubic: [number, number] | null = lastCubic
    const previousQuad: [number, number] | null = lastQuad
    lastCubic = null
    lastQuad = null
    switch (upper) {
      case 'M': {
        closeRing()
        x = ox + number()
        y = oy + number()
        startX = x
        startY = y
        ring = [x, y]
        // Further coordinate pairs are implicit line-tos
        command = relative ? 'l' : 'L'
        break
      }
      case 'L':
        lineTo(ox + number(), oy + number())
        break
      case 'H':
        lineTo(ox + number(), y)
        break
      case 'V':
        lineTo(x, oy + number())
        break
      case 'C':
        cubicTo(
          ox + number(),
          oy + number(),
          ox + number(),
          oy + number(),
          ox + number(),
          oy + number()
        )
        break
      case 'S': {
        const [rx, ry] = previousCubic
          ? [2 * x - previousCubic[0], 2 * y - previousCubic[1]]
          : [x, y]
        cubicTo(
          rx,
          ry,
          ox + number(),
          oy + number(),
          ox + number(),
          oy + number()
        )
        break
      }
      case 'Q':
        quadTo(ox + number(), oy + number(), ox + number(), oy + number())
        break
      case 'T': {
        const [rx, ry] = previousQuad
          ? [2 * x - previousQuad[0], 2 * y - previousQuad[1]]
          : [x, y]
        quadTo(rx, ry, ox + number(), oy + number())
        break
      }
      case 'Z':
        closeRing()
        x = startX
        y = startY
        break
      default:
        throw new Error(`Invalid custom shape path: unknown command ${command}`)
    }
  }
  closeRing()
  if (rings.some((r) => r.some((v) => !Number.isFinite(v)))) {
    throw new Error('Invalid custom shape path: non-finite coordinates')
  }
  let area = 0
  for (const r of rings) area += Math.abs(ringArea(r))
  if (area < 1e-6) throw new Error('Custom shape path encloses no area')
  return rings
}

function ringArea(ring: Ring): number {
  let sum = 0
  for (let k = 0; k < ring.length; k += 2) {
    const next = (k + 2) % ring.length
    sum += ring[k] * ring[next + 1] - ring[next] * ring[k + 1]
  }
  return sum / 2
}
