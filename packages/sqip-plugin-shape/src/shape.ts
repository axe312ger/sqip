import { existsSync, readFileSync } from 'fs'
import { loadSVG } from 'sqip'

export const SYMBOL_ID = 'sqip-shape'

// Path data drawn in a 24x24 box, the symbol viewBox is fitted to the geometry
export const presets: Record<string, string> = {
  circle: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z',
  square: 'M2 2h20v20H2z',
  triangle: 'M12 2L22 21H2z',
  heart:
    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  star: 'M12 2l2.94 6.26 6.86.83-5.05 4.72 1.3 6.79L12 17.27 5.95 20.6l1.3-6.79L2.2 9.09l6.86-.83z'
}

const GEOMETRY_TAGS = [
  'path',
  'polygon',
  'polyline',
  'rect',
  'circle',
  'ellipse'
]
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

export const round = (n: number): string => String(Number(n.toFixed(3)))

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

function sourceFor(shape: string): string {
  const input = shape.trim()
  if (!input) throw new Error('sqip-plugin-shape: the shape option is empty')
  if (presets[input]) return `<path d="${presets[input]}"/>`
  if (input.startsWith('<')) return input
  if (/\.svg$/i.test(input)) {
    if (!existsSync(input)) {
      throw new Error(`sqip-plugin-shape: shape file not found: ${input}`)
    }
    return readFileSync(input, 'utf8')
  }
  if (!PATH_DATA.test(input)) {
    throw new Error(
      `sqip-plugin-shape: shape "${input.slice(0, 40)}" is neither a preset (${Object.keys(presets).join(', ')}), SVG markup, an existing .svg file nor valid path data starting with M`
    )
  }
  return `<path d="${input}"/>`
}

/**
 * Turns the untrusted shape option into one sanitized
 * <symbol id="sqip-shape"> holding only geometry elements and attributes.
 */
export async function createShapeSymbol(shape: string): Promise<string> {
  const source = sourceFor(shape)

  let root: SvgElement
  try {
    root = (await loadSVG(source)).svg
  } catch (err) {
    throw new Error(
      `sqip-plugin-shape: unable to parse shape SVG: ${(err as Error).message}`
    )
  }
  if (!root?.node?.nodeName) {
    throw new Error('sqip-plugin-shape: unable to parse shape SVG')
  }

  const nodes = [root.node, ...Array.from(root.node.querySelectorAll('*'))]

  for (const node of nodes) {
    const tag = node.nodeName.toLowerCase()
    if (FORBIDDEN_TAGS.includes(tag)) {
      throw new Error(`sqip-plugin-shape: shape must not contain <${tag}>`)
    }
    for (const { name, value } of Array.from(node.attributes)) {
      const attr = name.toLowerCase()
      if (attr.startsWith('on')) {
        throw new Error(
          `sqip-plugin-shape: shape must not contain event handlers (${name})`
        )
      }
      if (
        (attr === 'href' || attr.endsWith(':href')) &&
        !value.trim().startsWith('#')
      ) {
        throw new Error(
          `sqip-plugin-shape: shape must not reference external resources (${name})`
        )
      }
    }
  }

  const { svg: scratch, SVG } = await loadSVG('<svg/>')
  const geometry: string[] = []
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity]

  for (const node of nodes) {
    const tag = node.nodeName.toLowerCase()
    if (!GEOMETRY_TAGS.includes(tag)) continue

    // Fold transforms of dropped ancestor groups into the element
    const transforms: string[] = []
    for (let n: Element | null = node; n; n = n.parentNode as Element | null) {
      const t = n.getAttribute('transform')
      if (t) transforms.unshift(t)
      if (n === root.node) break
    }

    const attrs: string[] = []
    for (const [name, pattern] of Object.entries(ATTRIBUTES)) {
      const value =
        name === 'transform'
          ? transforms.join(' ')
          : node.getAttribute(name)?.trim()
      if (!value) continue
      if (!pattern.test(value)) {
        throw new Error(
          `sqip-plugin-shape: invalid ${name} attribute on <${tag}>`
        )
      }
      attrs.push(`${name}="${value}"`)
    }
    const markup = `<${tag} ${attrs.join(' ')} vector-effect="non-scaling-stroke"/>`

    const el = SVG(markup).addTo(scratch)
    const box = transformedBBox(el)
    if (!(box.width > 0 || box.height > 0)) continue
    x1 = Math.min(x1, box.x)
    y1 = Math.min(y1, box.y)
    x2 = Math.max(x2, box.x + box.width)
    y2 = Math.max(y2, box.y + box.height)
    geometry.push(markup)
  }

  if (!geometry.length) {
    throw new Error(
      'sqip-plugin-shape: shape contains no geometry (path, polygon, polyline, rect, circle or ellipse)'
    )
  }

  // Keep degenerate (line-like) shapes renderable
  const width = Math.max(x2 - x1, 1e-3)
  const height = Math.max(y2 - y1, 1e-3)
  const viewBox = [x1, y1, width, height].map(round).join(' ')

  return `<symbol id="${SYMBOL_ID}" viewBox="${viewBox}" preserveAspectRatio="none">${geometry.join('')}</symbol>`
}
