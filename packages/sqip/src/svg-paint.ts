export const SVG_PAINT_PROPS = [
  'fill',
  'stroke',
  'stop-color',
  'flood-color',
  // What `currentColor` stands for
  'color'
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
  const bytes = mapped.map(Math.round)
  if (bytes.every((c) => c % 17 === 0) && hexAlpha[0] === hexAlpha[1]) {
    return `#${bytes.map((c) => (c / 17).toString(16)).join('')}${hexAlpha.slice(0, 1)}`
  }
  return `#${bytes.map((c) => c.toString(16).padStart(2, '0')).join('')}${hexAlpha}`
}

// Read declaration boundaries, leaving nested values, strings and comments intact.
const TOKEN =
  /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\\[\s\S]|\s+|./gs

export function mapStyle(
  style: string,
  map: (paint: string) => string
): string {
  let depth = 0
  let property = ''
  let hasColon = false
  let hasFlag = false
  let start = 0
  let end = 0
  let copied = 0
  let result = ''
  const flush = () => {
    if (
      hasColon &&
      start < end &&
      SVG_PAINT_PROPS.some((key) => key === property)
    ) {
      result += style.slice(copied, start) + map(style.slice(start, end))
      copied = end
    }
    property = ''
    hasColon = hasFlag = false
    start = end = 0
  }

  for (const { 0: token, index } of style.matchAll(TOKEN)) {
    if (depth === 0) {
      if (token === ';') {
        flush()
        continue
      }
      if (token === ':' && !hasColon) {
        property = style.slice(start, end).toLowerCase()
        hasColon = true
        start = end = 0
        continue
      }
      if (token === '!' && hasColon) hasFlag = true
    }
    if (token === '(' || token === '[' || token === '{') depth++
    if (depth && (token === ')' || token === ']' || token === '}')) depth--
    if (!hasFlag && !token.startsWith('/*') && !/^\s/.test(token)) {
      if (end === 0) start = index
      end = index + token.length
    }
  }
  flush()
  return result + style.slice(copied)
}
