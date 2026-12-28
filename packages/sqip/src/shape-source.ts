import { createHash } from 'crypto'
import { existsSync, readFileSync } from 'fs'

import { loadSVG } from './helpers.js'
import { parsePath, type Ring } from './path.js'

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

const NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i
const PATH_DATA = /^[Mm][MmLlHhVvCcSsQqTtAaZz\d\s,.+\-eE]*$/
const POINTS = /^[\d\s,.+\-eE]+$/
const TRANSFORM =
  /^(?:[\s,]*(?:matrix|translate|scale|rotate|skewX|skewY)\s*\([\d\s,.+\-eE]*\))+[\s,]*$/

// Editors like Illustrator declare their namespaces as entities
const ENTITY =
  /<!ENTITY\s+([\w.-]+)\s+(?:"([^"<&]{0,200})"|'([^'<&]{0,200})')\s*>/g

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

// Below this size, rounding by svgo would visibly deform the shape
const MIN_SIZE = 20

const num = (el: SvgElement, name: string): number =>
  parseFloat(String(el.attr(name) ?? 0)) || 0

type SvgElement = Awaited<ReturnType<typeof loadSVG>>['svg']

// Bounding box in the element's own coordinates (its transform is ignored).
// svgdom reports a wrong height for ellipses, so basic shapes use their attributes.
export function localBBox(el: SvgElement): Box {
  switch (el.type) {
    case 'use':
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

// Geometry as path data
function toPathData(tag: string, attributes: Record<string, string>): string {
  const n = (name: string) => Number(attributes[name] ?? 0)
  switch (tag) {
    case 'path':
      return attributes.d
    case 'polygon':
    case 'polyline':
      return `M${attributes.points}z`
    case 'rect': {
      const [w, h] = [n('width'), n('height')]
      // A missing radius takes the value of the other one
      const rx = Math.min(Number(attributes.rx ?? attributes.ry ?? 0), w / 2)
      const ry = Math.min(Number(attributes.ry ?? attributes.rx ?? 0), h / 2)
      if (!(rx > 0 && ry > 0)) {
        return `M${n('x')} ${n('y')}h${w}v${h}h${-w}z`
      }
      const corner = (x: number, y: number) => `a${rx} ${ry} 0 0 1 ${x} ${y}`
      return `M${n('x') + rx} ${n('y')}h${w - 2 * rx}${corner(rx, ry)}v${h - 2 * ry}${corner(-rx, ry)}h${2 * rx - w}${corner(-rx, -ry)}v${2 * ry - h}${corner(rx, -ry)}z`
    }
    default: {
      const rx = n(tag === 'circle' ? 'r' : 'rx')
      const ry = n(tag === 'circle' ? 'r' : 'ry')
      return `M${n('cx') - rx} ${n('cy')}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`
    }
  }
}

function boundsOf(rings: Ring[]): Box {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of rings) {
    for (let k = 0; k < ring.length; k += 2) {
      x1 = Math.min(x1, ring[k])
      x2 = Math.max(x2, ring[k])
      y1 = Math.min(y1, ring[k + 1])
      y2 = Math.max(y2, ring[k + 1])
    }
  }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

// False for points on a line. Unsigned, so the halves of a bow tie add up.
function enclosesArea(rings: Ring[], { width, height }: Box): boolean {
  let area = 0
  for (const ring of rings) {
    const [x, y] = ring
    for (let k = 2; k < ring.length - 2; k += 2) {
      area += Math.abs(
        (ring[k] - x) * (ring[k + 3] - y) -
          (ring[k + 2] - x) * (ring[k + 1] - y)
      )
    }
  }
  return area > 1e-6 * width * height
}

// svgdom cannot parse what editors put in front of the <svg>
function stripProlog(markup: string): string {
  const entities = new Map<string, string>()
  const svg = markup.replace(
    /^(?:\s|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^[>]*(?:\[[^\]]*\]\s*)?>)+/i,
    (prolog) => {
      for (const [, name, a, b] of prolog.matchAll(ENTITY)) {
        entities.set(name, a ?? b)
      }
      return ''
    }
  )
  if (!entities.size) return svg
  return svg.replace(/&([\w.-]+);/g, (all, name) => entities.get(name) ?? all)
}

type Declarations = Map<string, string>

function parseDeclarations(css: string): Declarations {
  const declarations: Declarations = new Map()
  for (const declaration of css.split(';')) {
    const colon = declaration.indexOf(':')
    if (colon < 0) continue
    declarations.set(
      declaration.slice(0, colon).trim().toLowerCase(),
      declaration
        .slice(colon + 1)
        .replace('!important', '')
        .trim()
    )
  }
  return declarations
}

/**
 * Reads a paint property the way it was authored: style attribute, <style>
 * rules, then attribute.
 * shortcut: later rules win regardless of specificity, resolve it properly if
 * real icons depend on it
 */
function styleReader(root: Element) {
  const rules = new Map<Element, Declarations>()
  for (const style of Array.from(root.querySelectorAll('style'))) {
    const css = (style.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '')
    for (const rule of css.split('}')) {
      const [selector, body] = rule.split('{').slice(-2)
      if (body === undefined) continue
      let matches: Element[] = []
      try {
        matches = Array.from(root.querySelectorAll(selector.trim()))
      } catch {
        continue // selectors svgdom does not support
      }
      const declarations = parseDeclarations(body)
      for (const node of matches) {
        rules.set(node, new Map([...(rules.get(node) ?? []), ...declarations]))
      }
    }
  }

  const own = (node: Element, name: string): string | undefined =>
    parseDeclarations(node.getAttribute?.('style') ?? '').get(name) ??
    rules.get(node)?.get(name) ??
    node.getAttribute?.(name)?.trim()

  const chain = (node: Element, name: string): string[] => {
    const values: string[] = []
    for (let n: Element | null = node; n; n = n.parentNode as Element | null) {
      const value = own(n, name)
      if (value && value !== 'inherit') values.push(value)
    }
    return values
  }

  const isZero = (value?: string) => !!value && parseFloat(value) === 0

  return {
    inherited: (node: Element, name: string) => chain(node, name)[0],
    // Children cannot opt out of these
    isHidden: (node: Element) =>
      chain(node, 'display').includes('none') ||
      chain(node, 'opacity').some(isZero) ||
      ['hidden', 'collapse'].includes(chain(node, 'visibility')[0]) ||
      isZero(chain(node, 'fill-opacity')[0])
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
  /** Outline as closed polygons, the box of the shape is mapped to 0..1 */
  rings: Ring[]
  evenodd: boolean
}

export interface ShapeSource {
  /** Unique per shape, so different shapes can share one HTML page */
  id: string
  /** <symbol> with the shape, fitted to its geometry */
  symbol: string
  elements: ShapeElement[]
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
  const { inherited, isHidden } = styleReader(root.node)
  const parts: {
    tag: string
    attributes: Record<string, string>
    evenodd: boolean
    rings: Ring[]
    box: Box
  }[] = []
  const unpainted = new Set(
    Array.from(root.node.querySelectorAll(UNPAINTED)).flatMap((node) =>
      Array.from(node.querySelectorAll('*'))
    )
  )
  let outlinesOnly = false
  let flat = false

  for (const node of nodes) {
    const tag = node.nodeName.toLowerCase()
    if (!GEOMETRY_TAGS.includes(tag) || unpainted.has(node)) continue
    if (isHidden(node)) continue
    // E.g. the transparent 24x24 square of Material icons
    if (['none', 'transparent'].includes(inherited(node, 'fill'))) {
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
    // Not rendered by browsers either
    if (tag === 'path' && !attributes.d) continue
    if (tag.startsWith('poly') && !attributes.points) continue

    const { a, b, c, d, e, f } = SVG(
      `<g transform="${attributes.transform ?? ''}"/>`
    )
      .addTo(scratch)
      .matrixify()
    const flatten = (segments?: number) =>
      parsePath(toPathData(tag, attributes), segments).map((ring) =>
        ring.map((v, k) =>
          k % 2 ? b * ring[k - 1] + d * v + f : a * v + c * ring[k + 1] + e
        )
      )
    // Finer than the rings, so the box fits closely around curves
    const outline = flatten(96)
    const box = boundsOf(outline)
    if (!enclosesArea(outline, box)) {
      flat = true
      continue
    }
    if (!Number.isFinite(box.width * box.height)) {
      throw new Error(`invalid geometry on <${tag}>`)
    }
    parts.push({
      tag,
      attributes,
      evenodd: inherited(node, 'fill-rule') === 'evenodd',
      rings: flatten(),
      box
    })
  }

  if (!parts.length) {
    if (outlinesOnly) {
      throw new Error(
        'shape only contains outlines (fill="none"), it needs filled geometry'
      )
    }
    throw new Error(
      flat
        ? 'shape encloses no area'
        : 'shape contains no geometry (path, polygon, polyline, rect, circle or ellipse)'
    )
  }

  const box = boundsOf(
    parts.map(({ box: { x, y, width, height } }) => [
      x,
      y,
      x + width,
      y + height
    ])
  )
  const size = Math.max(box.width, box.height)
  // Would round to an empty viewBox, which is not rendered
  if (Math.min(box.width, box.height) < size / 200) {
    throw new Error('shape is too thin, it looks like a line')
  }
  const zoom =
    size < MIN_SIZE ? 10 ** Math.ceil(Math.log10(MIN_SIZE / size)) : 1

  const geometry = parts.map(({ tag, attributes, evenodd }) => {
    const attrs = { ...attributes }
    if (zoom > 1) {
      attrs.transform = `scale(${zoom})${attrs.transform ? ` ${attrs.transform}` : ''}`
      // svgo folds transforms into paths, but not into circles
      if (tag !== 'path') {
        attrs.d = toPathData(tag, attributes)
        for (const name of Object.keys(attrs)) {
          if (name !== 'd' && name !== 'transform') delete attrs[name]
        }
      }
    }
    if (evenodd) attrs['fill-rule'] = 'evenodd'
    const markup = Object.entries(attrs)
      .map(([name, value]) => `${name}="${value}"`)
      .join(' ')
    return `<${zoom > 1 ? 'path' : tag} ${markup} vector-effect="non-scaling-stroke"/>`
  })
  const viewBox = [box.x, box.y, box.width, box.height]
    .map((n) => round(n * zoom))
    .join(' ')
  const content = `viewBox="${viewBox}" preserveAspectRatio="none" overflow="visible">${geometry.join('')}</symbol>`
  const id = `s${createHash('sha256').update(content).digest('hex').slice(0, 6)}`

  return {
    id,
    symbol: `<symbol id="${id}" ${content}`,
    elements: parts.map(({ rings, evenodd }) => ({
      evenodd,
      rings: rings.map((ring) =>
        ring.map((v, k) =>
          k % 2 ? (v - box.y) / box.height : (v - box.x) / box.width
        )
      )
    }))
  }
}
