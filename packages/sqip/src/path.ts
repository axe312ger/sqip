/** Parses SVG path data and flattens it into closed polygon rings. */
export type Ring = number[] // x0, y0, x1, y1, ...

const TOKEN =
  /[MmLlHhVvCcSsQqTtZzAa]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
function tokenize(d: string): string[] {
  const tokens = d.match(TOKEN) ?? []
  const rest = d.replace(TOKEN, '')
  if (/[^\s,]/.test(rest)) {
    const bad = rest.replace(/[\s,]/g, '')[0]
    throw new Error(`Invalid shape path: unexpected character "${bad}"`)
  }
  return tokens
}

/**
 * Parses absolute and relative path commands. Curves and arcs are flattened
 * into line segments.
 */
export function parsePath(d: string, curveSegments = 12): Ring[] {
  const arcSegments = curveSegments * 2
  const tokens = tokenize(d)
  if (!tokens.length) throw new Error('Shape path is empty')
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
    if (token === undefined || /^[a-z]/i.test(token)) {
      throw new Error(
        `Invalid shape path: command ${command} is missing numbers`
      )
    }
    return Number(token)
  }
  // Arc flags may be glued to the next number: "a1 1 0 01.5.5"
  const flag = () => {
    const token = tokens[i]
    if (!/^[01]/.test(token ?? '')) {
      throw new Error('Invalid shape path: arc flags must be 0 or 1')
    }
    if (token.length === 1) i++
    else tokens[i] = token.slice(1)
    return token[0] === '1'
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
    for (let s = 1; s <= curveSegments; s++) {
      const t = s / curveSegments
      const u = 1 - t
      lineTo(
        u * u * u * x0 +
          3 * u * u * t * x1 +
          3 * u * t * t * x2 +
          t * t * t * nx,
        u * u * u * y0 +
          3 * u * u * t * y1 +
          3 * u * t * t * y2 +
          t * t * t * ny
      )
    }
    lastCubic = [x2, y2]
  }
  const quadTo = (x1: number, y1: number, nx: number, ny: number) => {
    const x0 = x
    const y0 = y
    for (let s = 1; s <= curveSegments; s++) {
      const t = s / curveSegments
      const u = 1 - t
      lineTo(
        u * u * x0 + 2 * u * t * x1 + t * t * nx,
        u * u * y0 + 2 * u * t * y1 + t * t * ny
      )
    }
    lastQuad = [x1, y1]
  }

  // https://www.w3.org/TR/SVG2/implnote.html#ArcConversionEndpointToCenter
  const arcTo = (
    rx: number,
    ry: number,
    rotation: number,
    large: boolean,
    sweep: boolean,
    nx: number,
    ny: number
  ) => {
    rx = Math.abs(rx)
    ry = Math.abs(ry)
    if (x === nx && y === ny) return
    if (!rx || !ry) return lineTo(nx, ny)
    const cos = Math.cos((rotation * Math.PI) / 180)
    const sin = Math.sin((rotation * Math.PI) / 180)
    const dx = (x - nx) / 2
    const dy = (y - ny) / 2
    // Start point on the unit circle, relative to the middle of the chord
    let ux = (cos * dx + sin * dy) / rx
    let uy = (cos * dy - sin * dx) / ry
    const length = Math.hypot(ux, uy)
    if (length > 1) {
      // Radii too small to reach the end point
      rx *= length
      ry *= length
      ux /= length
      uy /= length
    }
    const half = Math.min(length, 1)
    const offset =
      (Math.sqrt(1 - half * half) / half) * (large === sweep ? -1 : 1)
    const cu = offset * uy
    const cv = -offset * ux
    const cx = cos * rx * cu - sin * ry * cv + (x + nx) / 2
    const cy = sin * rx * cu + cos * ry * cv + (y + ny) / 2
    const start = Math.atan2(uy - cv, ux - cu)
    let delta = Math.atan2(-uy - cv, -ux - cu) - start
    if (sweep && delta < 0) delta += 2 * Math.PI
    if (!sweep && delta > 0) delta -= 2 * Math.PI
    for (let s = 1; s < arcSegments; s++) {
      const angle = start + (delta * s) / arcSegments
      const px = rx * Math.cos(angle)
      const py = ry * Math.sin(angle)
      lineTo(cx + cos * px - sin * py, cy + sin * px + cos * py)
    }
    lineTo(nx, ny)
  }

  while (i < tokens.length) {
    const token = tokens[i]
    if (/^[a-z]/i.test(token)) {
      command = token
      i++
    } else if (command === 'Z' || command === 'z') {
      throw new Error('Invalid shape path: numbers after Z')
    }
    if (!started && command !== 'M' && command !== 'm') {
      throw new Error('Invalid shape path: must start with M')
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
      case 'A':
        arcTo(
          number(),
          number(),
          number(),
          flag(),
          flag(),
          ox + number(),
          oy + number()
        )
        break
      case 'Z':
        closeRing()
        x = startX
        y = startY
        break
      default:
        throw new Error(`Invalid shape path: unknown command ${command}`)
    }
  }
  closeRing()
  if (rings.some((r) => r.some((v) => !Number.isFinite(v)))) {
    throw new Error('Invalid shape path: non-finite coordinates')
  }
  return rings
}
