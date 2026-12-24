import { _collections } from 'svgo'
import type { CustomPlugin } from 'svgo'

const COLOR_PROPS = ['fill', 'stroke', 'stop-color', 'flood-color']
// read lazily: svgo's colour-name table
const named = (): Record<string, string> => _collections?.colorsNames ?? {}

type RGBA = [number, number, number, number | null]

function parseColor(value: string): RGBA | null {
  const v = value.trim().toLowerCase()
  const hex = named()[v] ?? v
  let m = /^#([0-9a-f]{6})$/.exec(hex)
  if (m) {
    const n = parseInt(m[1], 16)
    return [n >> 16, (n >> 8) & 255, n & 255, null]
  }
  m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(hex)
  if (m) {
    return [
      parseInt(m[1], 16) * 17,
      parseInt(m[2], 16) * 17,
      parseInt(m[3], 16) * 17,
      null
    ]
  }
  return parseRgb(v)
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

/**
 * `rgb()`/`rgba()` in the comma syntax (all three channels numbers or all
 * percentages, optional `, alpha`) or the space syntax (optional `/ alpha`).
 * Out-of-range values are clamped. Anything else returns null.
 */
function parseRgb(v: string): RGBA | null {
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

const hex2 = (c: number) => c.toString(16).padStart(2, '0')

const snap = (levels: number) => {
  const step = 255 / (levels - 1)
  return (x: number) => Math.round(Math.round(x / step) * step)
}
const isShort = (...channels: number[]) => channels.every((c) => c % 17 === 0)
const short = (c: number) => (c / 17).toString(16)

/**
 * Snap a colour to `levels` evenly spaced values per channel. 16 levels give
 * multiples of 17, i.e. every result has a `#rgb` short form.
 *
 * Supported: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`
 * (see parseRgb) and CSS colour names. Only red, green and blue are snapped;
 * alpha keeps its value (hex digits as written, rgb() alpha as a 0–1 number).
 * Anything else (`none`, `url(#a)`, `currentColor`, `hsl()`, `transparent`, …)
 * is returned unchanged.
 */
export function quantizeColor(value: string, levels: number): string {
  const q = snap(levels)
  const hexAlpha = /^#([0-9a-f]{4}|[0-9a-f]{8})$/.exec(
    value.trim().toLowerCase()
  )
  if (hexAlpha) {
    const digits = hexAlpha[1]
    const full =
      digits.length === 4 ? [...digits].map((d) => d + d).join('') : digits
    const [r, g, b] = [0, 2, 4].map((i) =>
      q(parseInt(full.slice(i, i + 2), 16))
    )
    const a = full.slice(6)
    return isShort(r, g, b) && a[0] === a[1]
      ? `#${short(r)}${short(g)}${short(b)}${a[0]}`
      : `#${hex2(r)}${hex2(g)}${hex2(b)}${a}`
  }
  const c = parseColor(value)
  if (!c) return value
  const [r, g, b] = c.slice(0, 3).map((x) => q(x as number))
  const alpha = c[3]
  if (alpha !== null && alpha < 1) {
    return `rgba(${r},${g},${b},${alpha})`
  }
  if (isShort(r, g, b)) return `#${short(r)}${short(g)}${short(b)}`
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`
}

export function assertColorLevels(levels: unknown): number {
  if (
    typeof levels !== 'number' ||
    !Number.isInteger(levels) ||
    levels < 2 ||
    levels > 256
  ) {
    throw new Error(
      `colorLevels must be an integer between 2 and 256, got ${String(levels)}`
    )
  }
  return levels
}

// shortcut: styles with strings, escapes, comments or `;` in parentheses stay
// unchanged, use a CSS parser if such styles should be quantised too
const COMPLEX_STYLE = /["'\\]|\/\*|\([^();]*;/

function quantizeStyle(style: string, levels: number): string {
  if (COMPLEX_STYLE.test(style)) return style
  return style
    .split(';')
    .map((declaration) => {
      const colon = declaration.indexOf(':')
      const prop = declaration.slice(0, colon).trim().toLowerCase()
      if (colon < 0 || !COLOR_PROPS.includes(prop)) return declaration
      const [value, ...flags] = declaration.slice(colon + 1).split('!')
      const color = value.trim()
      return (
        declaration.slice(0, colon + 1) +
        [
          value.replace(color, () => quantizeColor(color, levels)),
          ...flags
        ].join('!')
      )
    })
    .join(';')
}

/** svgo plugin: quantize colour attributes and style declarations. */
export function quantizeColorsPlugin(levels: number): CustomPlugin {
  return {
    name: 'sqipQuantizeColors',
    fn: () => ({
      element: {
        enter(node) {
          for (const prop of COLOR_PROPS) {
            const v = node.attributes[prop]
            if (v !== undefined)
              node.attributes[prop] = quantizeColor(v, levels)
          }
          const style = node.attributes.style
          if (style !== undefined) {
            node.attributes.style = quantizeStyle(style, levels)
          }
        }
      }
    })
  }
}
