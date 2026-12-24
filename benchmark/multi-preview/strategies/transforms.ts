// SVG rewrites shared by candidate strategies.
import { walk, type XElement } from '../svg-tools.ts'

const COLOR_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'color']

/** Channel levels: 16 → every `#rgb`; 8 → `#rgb` from 8 hex digits per channel. */
export const LEVELS: Record<number, number[]> = {
  16: Array.from({ length: 16 }, (_, i) => i * 17),
  8: [0x0, 0x2, 0x4, 0x6, 0x9, 0xb, 0xd, 0xf].map((d) => d * 17)
}

const nearest = (levels: number[], c: number) =>
  levels.reduce(
    (best, l) => (Math.abs(l - c) < Math.abs(best - c) ? l : best),
    levels[0]
  )

export function parseColor(v: string): [number, number, number, number] | null {
  let m = /^#([0-9a-f]{6})$/i.exec(v)
  if (m) {
    const n = parseInt(m[1], 16)
    return [n >> 16, (n >> 8) & 255, n & 255, 1]
  }
  m = /^#([0-9a-f]{3})$/i.exec(v)
  if (m)
    return [...m[1]].map((d) => parseInt(d, 16) * 17).concat(1) as [
      number,
      number,
      number,
      number
    ]
  m =
    /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(
      v
    )
  if (m) {
    let a =
      m[4] === undefined ? 1 : parseFloat(m[4]) / (m[4].endsWith('%') ? 100 : 1)
    a = Math.min(1, a) // rgba(…,255) from triangle clamps to opaque, as browsers do
    return [+m[1], +m[2], +m[3], a]
  }
  return null
}

const hex2 = (c: number) => c.toString(16).padStart(2, '0')

/** Shortest hex form; `#rgb` when every channel is a multiple of 17. */
export function formatColor([r, g, b, a]: [
  number,
  number,
  number,
  number
]): string {
  const full = hex2(r) + hex2(g) + hex2(b)
  const short =
    r % 17 === 0 && g % 17 === 0 && b % 17 === 0
      ? `#${(r / 17).toString(16)}${(g / 17).toString(16)}${(b / 17).toString(16)}`
      : `#${full}`
  return a >= 1 ? short : `rgba(${r},${g},${b},${+a.toFixed(2)})`
}

export function quantizeColor(v: string, levels: number[]): string {
  const c = parseColor(v)
  if (!c) return v
  return formatColor([
    nearest(levels, c[0]),
    nearest(levels, c[1]),
    nearest(levels, c[2]),
    c[3]
  ])
}

/** AST transform: quantize every colour attribute. */
export const quantizeColors = (levels: number[]) => (root: XElement) =>
  walk(root, (el) => {
    for (const a of COLOR_ATTRS)
      if (el.attributes[a])
        el.attributes[a] = quantizeColor(el.attributes[a], levels)
  })

/** Canonical attribute order, the same for every element and every preview. */
export const CANONICAL_ORDER = [
  'id',
  'class',
  'fill-opacity',
  'fill',
  'opacity',
  'stroke',
  'stroke-width',
  'filter',
  'transform',
  'x',
  'y',
  'width',
  'height',
  'href',
  'd'
]

export const canonicalOrder = (root: XElement) =>
  walk(root, (el) => {
    // version/xlink namespace are redundant inline and in data URIs
    delete el.attributes.version
    delete el.attributes['xmlns:xlink']
    if (el.attributes['xlink:href']) {
      el.attributes.href = el.attributes['xlink:href']
      delete el.attributes['xlink:href']
    }
    const rank = (k: string) => {
      const i = CANONICAL_ORDER.indexOf(k)
      return i < 0 ? CANONICAL_ORDER.length : i
    }
    const entries = Object.entries(el.attributes)
    entries.sort(
      ([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)
    )
    el.attributes = Object.fromEntries(entries)
  })
