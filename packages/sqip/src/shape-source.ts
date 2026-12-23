import { createHash } from 'crypto'
import { existsSync, readFileSync } from 'fs'

import { loadSVG } from './helpers.js'

const GEOMETRY_TAGS = [
  'path',
  'polygon',
  'polyline',
  'rect',
  'circle',
  'ellipse'
]
// Their children are never painted directly
const UNPAINTED = 'defs, clipPath, mask, pattern, marker, symbol'
const FORBIDDEN_TAGS = ['script', 'foreignobject', 'iframe', 'object', 'embed']

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i
const PATH_DATA = /^[Mm][MmLlHhVvCcSsQqTtAaZz\d\s,.+\-eE]*$/
const POINTS = /^[\d\s,.+\-eE]+$/
const TRANSFORM =
  /^(\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\([\d\s,.+\-eE]*\)\s*,?)+$/

const ATTRIBUTES: Record<string, RegExp> = {
  d: PATH_DATA,
  points: POINTS,
  x: NUMBER,
  y: NUMBER,
  width: NUMBER,
  height: NUMBER,
  cx: NUMBER,
  cy: NUMBER,
  r: NUMBER,
  rx: NUMBER,
  ry: NUMBER,
  transform: TRANSFORM
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

const round = (n: number): string => String(Number(n.toFixed(3)))

const num = (el: SvgElement, name: string): number =>
  parseFloat(String(el.attr(name) ?? 0)) || 0

type SvgElement = Awaited<ReturnType<typeof loadSVG>>['svg']

// Bounding box in the element's own coordinates (its transform is ignored).
// svgdom reports a wrong height for ellipses, so basic shapes use their attributes.
export function localBBox(el: SvgElement): Box {
  switch (el.type) {
    case 'rect':
      return {
        x: num(el, 'x'),
        y: num(el, 'y'),
        width: num(el, 'width'),
        height: num(el, 'height')
      }
    case 'circle': {
      const r = num(el, 'r')
      return {
        x: num(el, 'cx') - r,
        y: num(el, 'cy') - r,
        width: 2 * r,
        height: 2 * r
      }
    }
    case 'ellipse': {
      const rx = num(el, 'rx')
      const ry = num(el, 'ry')
      return {
        x: num(el, 'cx') - rx,
        y: num(el, 'cy') - ry,
        width: 2 * rx,
        height: 2 * ry
      }
    }
    default: {
      const { x, y, width, height } = el.bbox()
      return { x, y, width, height }
    }
  }
}

// Bounding box after applying the element's own transform
function transformedBBox(el: SvgElement): Box {
  const box = localBBox(el)
  if (!el.attr('transform')) return box
  const { a, b, c, d, e, f } = el.matrixify()
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height]
  ].map(([x, y]) => [a * x + c * y + e, b * x + d * y + f])
  const xs = corners.map(([x]) => x)
  const ys = corners.map(([, y]) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

// svgdom cannot parse what editors put in front of the <svg>
const stripProlog = (markup: string) =>
  markup.replace(
    /^(?:\s|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^[>]*(?:\[[^\]]*\]\s*)?>)+/i,
    ''
  )

// Nearest value of an inheritable paint property, styles win over attributes
function inherited(node: Element, name: string): string | undefined {
  for (let n: Element | null = node; n; n = n.parentNode as Element | null) {
    const style = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;!]+)`, 'i').exec(
      n.getAttribute?.('style') ?? ''
    )
    const value = style?.[1] ?? n.getAttribute?.(name)
    if (value && value.trim() !== 'inherit') return value.trim()
  }
}

function sourceFor(shape: string): string {
  const input = shape.trim()
  if (!input) throw new Error('the shape option is empty')
  if (input.startsWith('<')) return stripProlog(input)
  if (/\.svg$/i.test(input)) {
    if (!existsSync(input)) {
      throw new Error(`shape file not found: ${input}`)
    }
    return stripProlog(readFileSync(input, 'utf8'))
  }
  if (!PATH_DATA.test(input)) {
    throw new Error(
      `shape "${input.slice(0, 40)}" is neither SVG markup, an existing .svg file nor valid path data starting with M`
    )
  }
  return `<path d="${input}"/>`
}

export interface ShapeElement {
  tag: string
  /** Validated geometry attributes, transform includes all ancestors */
  attributes: Record<string, string>
  /** The transform attribute as [a b c d e f] */
  matrix: number[]
}

export interface ShapeSource {
  /** Unique per shape, so different shapes can share one HTML page */
  id: string
  /** <symbol> with the shape, fitted to its geometry */
  symbol: string
  elements: ShapeElement[]
  box: Box
}

/**
 * Turns untrusted shape input (SVG markup, a path to an .svg file or raw path
 * data) into sanitized geometry. Paint, styles and all other elements are
 * dropped, unpainted elements (fill="none", clip paths, ...) are skipped.
 */
export async function loadShape(shape: string): Promise<ShapeSource> {
  const source = sourceFor(shape)

  let root: SvgElement
  try {
    root = (await loadSVG(source)).svg
  } catch (err) {
    throw new Error(`unable to parse shape SVG: ${(err as Error).message}`)
  }
  if (!root?.node?.nodeName) {
    throw new Error('unable to parse shape SVG')
  }

  const nodes = [root.node, ...Array.from(root.node.querySelectorAll('*'))]

  for (const node of nodes) {
    const tag = node.nodeName.toLowerCase()
    if (FORBIDDEN_TAGS.includes(tag)) {
      throw new Error(`shape must not contain <${tag}>`)
    }
    for (const { name, value } of Array.from(node.attributes)) {
      const attr = name.toLowerCase()
      if (attr.startsWith('on')) {
        throw new Error(`shape must not contain event handlers (${name})`)
      }
      if (
        (attr === 'href' || attr.endsWith(':href')) &&
        !value.trim().startsWith('#')
      ) {
        throw new Error(`shape must not reference external resources (${name})`)
      }
    }
  }

  const { svg: scratch, SVG } = await loadSVG('<svg/>')
  const geometry: string[] = []
  const elements: ShapeElement[] = []
  const unpainted = new Set(
    Array.from(root.node.querySelectorAll(UNPAINTED)).flatMap((node) =>
      Array.from(node.querySelectorAll('*'))
    )
  )
  let outlinesOnly = false
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]

  for (const node of nodes) {
    const tag = node.nodeName.toLowerCase()
    if (!GEOMETRY_TAGS.includes(tag) || unpainted.has(node)) continue
    if (inherited(node, 'display') === 'none') continue
    // E.g. the transparent 24x24 square of Material icons
    if (inherited(node, 'fill') === 'none') {
      outlinesOnly = true
      continue
    }

    // Fold transforms of dropped ancestor groups into the element
    const transforms: string[] = []
    for (let n: Element | null = node; n; n = n.parentNode as Element | null) {
      const t = n.getAttribute('transform')
      if (t) transforms.unshift(t)
      if (n === root.node) break
    }

    const attributes: Record<string, string> = {}
    for (const [name, pattern] of Object.entries(ATTRIBUTES)) {
      const value =
        name === 'transform'
          ? transforms.join(' ')
          : node.getAttribute(name)?.trim()
      if (!value) continue
      if (!pattern.test(value)) {
        throw new Error(`invalid ${name} attribute on <${tag}>`)
      }
      attributes[name] = value
    }
    const attrs = Object.entries(attributes)
      .map(([name, value]) => `${name}="${value}"`)
      .join(' ')
    const markup = `<${tag} ${attrs} vector-effect="non-scaling-stroke"/>`

    const el = SVG(markup).addTo(scratch)
    const box = transformedBBox(el)
    if (!(box.width > 0 || box.height > 0)) continue
    x1 = Math.min(x1, box.x)
    y1 = Math.min(y1, box.y)
    x2 = Math.max(x2, box.x + box.width)
    y2 = Math.max(y2, box.y + box.height)
    geometry.push(markup)
    const { a, b, c, d, e, f } = el.matrixify()
    elements.push({ tag, attributes, matrix: [a, b, c, d, e, f] })
  }

  if (!geometry.length) {
    throw new Error(
      outlinesOnly
        ? 'shape only contains outlines (fill="none"), it needs filled geometry'
        : 'shape contains no geometry (path, polygon, polyline, rect, circle or ellipse)'
    )
  }

  // Keep degenerate (line-like) shapes renderable
  const width = Math.max(x2 - x1, 1e-3)
  const height = Math.max(y2 - y1, 1e-3)
  const viewBox = [x1, y1, width, height].map(round).join(' ')
  const content = `viewBox="${viewBox}" preserveAspectRatio="none">${geometry.join('')}</symbol>`
  const id = `s${createHash('sha256').update(content).digest('hex').slice(0, 6)}`

  return {
    id,
    symbol: `<symbol id="${id}" ${content}`,
    elements,
    box: { x: x1, y: y1, width, height }
  }
}
