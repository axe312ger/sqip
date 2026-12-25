export const SVG_PAINT_PROPS = [
  'fill',
  'stroke',
  'stop-color',
  'flood-color'
] as const

type RGB = [number, number, number]
type Paint = [...RGB, number | string | null]

export function parseSvgPaint(
  value: string,
  names?: Record<string, string>
): Paint | null {
  const v = value.trim().toLowerCase()
  const hex = names?.[v] ?? v
  const m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(hex)
  if (!m) return parseRgb(v)

  const digits = m[1]
  const full =
    digits.length < 5 ? [...digits].map((d) => d + d).join('') : digits
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
    full.slice(6) || null
  ]
}

// CSS <number> and <percentage>: sign, decimals, leading dot, exponent
const NUM = String.raw`[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?`
const VAL = `(${NUM})(%?)`
const LEGACY = new RegExp(
  String.raw`^rgba?\(\s*${VAL}\s*,\s*${VAL}\s*,\s*${VAL}\s*(?:,\s*${VAL}\s*)?\)$`
)
const MODERN = new RegExp(
  String.raw`^rgba?\(\s*${VAL}\s+${VAL}\s+${VAL}\s*(?:\/\s*${VAL}\s*)?\)$`
)
const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x))

// Legacy syntax requires all three channels in the same unit.
function parseRgb(v: string): Paint | null {
  const legacy = LEGACY.exec(v)
  const m = legacy ?? MODERN.exec(v)
  if (!m) return null
  if (legacy && !(m[2] === m[4] && m[4] === m[6])) return null
  const ch = (n: string, pct: string) =>
    clamp(pct ? (parseFloat(n) * 255) / 100 : parseFloat(n), 255)
  return [
    ch(m[1], m[2]),
    ch(m[3], m[4]),
    ch(m[5], m[6]),
    m[7] === undefined ? null : clamp(parseFloat(m[7]) / (m[8] ? 100 : 1), 1)
  ]
}

export function mapSvgPaint(
  value: string,
  map: (r: number, g: number, b: number) => RGB,
  names?: Record<string, string>
): string {
  const paint = parseSvgPaint(value, names)
  if (!paint) return value

  const [r, g, b, alpha] = paint
  const mapped = map(r, g, b)
  if (typeof alpha === 'number' && alpha < 1) {
    return `rgba(${mapped.join(',')},${alpha})`
  }
  const hexAlpha = typeof alpha === 'string' ? alpha : ''
  if (mapped.every((c) => c % 17 === 0) && hexAlpha[0] === hexAlpha[1]) {
    return `#${mapped.map((c) => (c / 17).toString(16)).join('')}${hexAlpha.slice(0, 1)}`
  }
  return `#${mapped.map((c) => c.toString(16).padStart(2, '0')).join('')}${hexAlpha}`
}
