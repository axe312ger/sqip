import {
  loadShape,
  loadSVG,
  localBBox,
  PluginOptions,
  SqipPlugin,
  SqipPluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

// Path data drawn in a 24x24 box, the symbol viewBox is fitted to the geometry
export const presets: Record<string, string> = {
  circle: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z',
  square: 'M2 2h20v20H2z',
  triangle: 'M12 2L22 21H2z',
  heart:
    'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  star: 'M12 2l2.94 6.26 6.86.83-5.05 4.72 1.3 6.79L12 17.27 5.95 20.6l1.3-6.79L2.2 9.09l6.86-.83z'
}

const hrefOf = (node: Element) =>
  node.getAttribute('href') ?? node.getAttribute('xlink:href')

const round = (n: number): string => String(Number(n.toFixed(3)))

// Path data tokens; numbers follow SVG grammar, so compact forms like M-10-20 or M.1.1 split
const PATH_TOKEN = /[MmHhVvZz]|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[^\s,]/g

// Rounding error of sums such as .1 + .2 - .2 at the magnitude of the given numbers
const floatError = (...numbers: number[]) =>
  2 * Number.EPSILON * Math.max(1, ...numbers.map(Math.abs))

// The winning inline `fill` declaration: the last one, unless an earlier one is !important.
// shortcut: values are not validated, so an invalid inline fill still hides the attribute
function inlineFill(style: string | null): string | undefined {
  let fill: string | undefined
  let important = false
  const declarations = (style ?? '')
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '')
    .split(';')
  for (const declaration of declarations) {
    const colon = declaration.indexOf(':')
    if (declaration.slice(0, colon).trim().toLowerCase() !== 'fill') continue
    const [value, flag] = declaration
      .slice(colon + 1)
      .toLowerCase()
      .split('!')
      .map((part) => part.trim())
    const isImportant = flag === 'important'
    if (!value || (important && !isImportant)) continue
    fill = value
    important = isImportant
  }
  return fill
}

// An axis-aligned rect as SVGO writes it: M0 0h300v187H0z, M10 20v100h100V20Z, …
// Three or four alternating H/V edges (relative or absolute) that close back on the start.
// Returns the start point and the rect's extent relative to it, or null for other paths.
interface RectPath {
  start: number[]
  min: number[]
  size: number[]
}
function rectPath(d: string): RectPath | null {
  const tokens = d.match(PATH_TOKEN) ?? []
  if (tokens.at(-1)?.toLowerCase() === 'z') tokens.pop()
  if (!/^m$/i.test(tokens[0] ?? '')) return null
  const start = [Number(tokens[1]), Number(tokens[2])]
  if (!start.every(Number.isFinite)) return null
  // points relative to the start, so a huge origin cannot swallow small differences
  const points = [[0, 0]]
  for (let i = 3; i < tokens.length; i += 2) {
    const command = tokens[i]
    const value = Number(tokens[i + 1])
    if (!/^[hv]$/i.test(command) || !Number.isFinite(value)) return null
    const axis = command.toLowerCase() === 'h' ? 0 : 1
    const point = [...points[points.length - 1]]
    point[axis] =
      command === command.toUpperCase()
        ? value - start[axis]
        : point[axis] + value
    points.push(point)
  }
  const edges = points.length - 1
  if (edges !== 3 && edges !== 4) return null
  const axes = tokens
    .filter((_, i) => i >= 3 && i % 2 === 1)
    .map((c) => c.toLowerCase())
  if (axes.some((axis, i) => i > 0 && axis === axes[i - 1])) return null
  // tolerance per axis, so a huge x origin cannot hide a y mismatch
  const close = (axis: number, a: number, b: number) =>
    Math.abs(a - b) <= floatError(...points.map((p) => p[axis]))
  const [, , opposite, last] = points
  if (close(0, opposite[0], 0) || close(1, opposite[1], 0)) return null
  const lastAxis = axes[2] === 'h' ? 0 : 1
  const closed =
    edges === 4
      ? close(0, points[4][0], 0) && close(1, points[4][1], 0)
      : close(lastAxis, last[lastAxis], 0)
  if (!closed) return null
  const min = [0, 1].map((axis) => Math.min(...points.map((p) => p[axis])))
  const max = [0, 1].map((axis) => Math.max(...points.map((p) => p[axis])))
  return { start, min, size: [max[0] - min[0], max[1] - min[1]] }
}

function isUnfilled(node: HTMLElement | SVGElement): boolean {
  for (
    let el: typeof node | null = node;
    el?.nodeType === 1;
    el = el.parentNode as typeof el
  ) {
    // the inline style wins over the presentation attribute
    const attribute = el.getAttribute('fill')?.trim().toLowerCase()
    const fill = inlineFill(el.getAttribute('style')) ?? attribute
    if (fill && fill !== 'inherit' && fill !== 'unset') return fill === 'none'
  }
  return false
}

interface ShapePluginOptions extends SqipPluginOptions {
  options: ShapeOptions
}

interface ShapeOptions extends PluginOptions {
  shape?: string
  rotate?: number
  scale?: number
}

// Presentation attributes the replacement inherits from the original shape
const COPIED_ATTRIBUTES = [
  'color',
  'fill',
  'fill-opacity',
  'opacity',
  'stroke',
  'stroke-opacity',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'transform'
]
// These go on a wrapper: the position of a <use> would shift clips and filters,
// and a style could override its size
const WRAPPER_ATTRIBUTES = ['clip-path', 'mask', 'filter', 'style']

export default class ShapePlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'shape',
        type: String,
        description:
          'Shape that replaces every generated shape: a preset (circle, square, triangle, heart, star), inline SVG markup, a path to an .svg file or raw SVG path data',
        defaultValue: 'circle'
      },
      {
        name: 'rotate',
        type: Number,
        description:
          'Rotate every replacement shape around its center [degrees]',
        defaultValue: 0
      },
      {
        name: 'scale',
        type: Number,
        description: 'Scale every replacement shape around its center',
        defaultValue: 1
      }
    ]
  }

  constructor(options: ShapePluginOptions) {
    super(options)
    const { pluginOptions } = options
    this.options = {
      shape: 'circle',
      rotate: 0,
      scale: 1,
      ...pluginOptions
    }
    const { rotate, scale } = this.options as Required<ShapeOptions>
    if (!Number.isFinite(rotate)) throw new Error('rotate must be a number')
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new Error('scale must be a number above 0')
    }
  }

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type !== 'svg') {
      throw new Error(
        'The shape plugin needs a svg image as input. Run it after a svg generating plugin like pixels, primitive or triangle.'
      )
    }

    const input = String(this.options.shape).trim()
    const { id, symbol } = await loadShape(
      Object.hasOwn(presets, input) ? presets[input] : input
    )
    const { rotate, scale } = this.options as Required<ShapeOptions>

    const { svg: canvas, SVG } = await loadSVG(imageBuffer.toString())

    const svgNumber = (value: string) =>
      /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(value)
        ? Number(value)
        : NaN
    const validSize = (width: number, height: number) =>
      Number.isFinite(width) &&
      width > 0 &&
      Number.isFinite(height) &&
      height > 0
    const viewBox = canvas.node
      .getAttribute('viewBox')
      ?.trim()
      .split(/\s*,\s*|\s+/)
      .map(svgNumber)
    const rootSize = (name: string) =>
      svgNumber(
        (canvas.node.getAttribute(name) ?? '').trim().replace(/px$/i, '')
      )
    const width = rootSize('width')
    const height = rootSize('height')
    // each usable root dimension wins; metadata fills only the missing axis
    const positive = (n: number) => Number.isFinite(n) && n > 0
    const fallbackSize = [
      positive(width) ? width : metadata.width,
      positive(height) ? height : metadata.height
    ]
    const [canvasX, canvasY, canvasWidth, canvasHeight] =
      viewBox?.length === 4 &&
      viewBox.every(Number.isFinite) &&
      validSize(viewBox[2], viewBox[3])
        ? viewBox
        : [0, 0, ...fallbackSize]
    const sizeKnown = validSize(canvasWidth, canvasHeight)

    // Generators paint the background as a rect directly in the root
    const isBackground = (el: typeof canvas) => {
      if (el.type === 'rect') {
        if (`${el.attr('width')}${el.attr('height')}`.includes('%')) return true
      }
      // Without any size no other element can be told apart as the background
      if (!sizeKnown) return false
      // The blur plugin wraps everything in one group
      const parent = el.node.parentNode as Element
      const inBlur =
        parent.parentNode === canvas.node && parent.hasAttribute('filter')
      if (parent !== canvas.node && !inBlur) return false
      if (el.node.getAttribute('transform')) return false
      let left: number, top: number, width: number, height: number
      if (el.type === 'path') {
        // measure from the path's own relative geometry, before rounding at the origin
        const rect = rectPath(el.node.getAttribute('d') ?? '')
        if (!rect) return false
        left = rect.start[0] - canvasX + rect.min[0]
        top = rect.start[1] - canvasY + rect.min[1]
        ;[width, height] = rect.size
      } else if (el.type === 'rect') {
        const box = localBBox(el)
        left = box.x - canvasX
        top = box.y - canvasY
        ;({ width, height } = box)
      } else return false
      // Edge gaps relative to the viewport, tolerance scaled by the viewport size only,
      // so neither a huge origin nor a huge off-screen span can swallow a partial cover
      const epsX = floatError(canvasWidth)
      const epsY = floatError(canvasHeight)
      return (
        left <= epsX &&
        top <= epsY &&
        left + width - canvasWidth >= -epsX &&
        top + height - canvasHeight >= -epsY
      )
    }

    const inDefs = new Set(
      canvas.find('defs *, clipPath *, mask *, pattern *').map((el) => el.node)
    )
    const shapes = canvas
      .find('rect, ellipse, circle, polygon, path, use')
      .filter((el) => {
        if (inDefs.has(el.node) || isUnfilled(el.node) || isBackground(el)) {
          return false
        }
        // Shapes placed by a previous run or by the shapes plugin
        return el.type !== 'use' || el.node.hasAttribute('width')
      })

    const replacedSymbols = new Set(
      shapes.map((el) => el.type === 'use' && hrefOf(el.node))
    )

    for (const el of shapes) {
      const box = localBBox(el)
      const width = box.width * scale
      const height = box.height * scale
      const cx = box.x + box.width / 2
      const cy = box.y + box.height / 2

      const use = SVG(`<use href="#${id}"/>`)
      use.attr({
        x: round(cx - width / 2),
        y: round(cy - height / 2),
        width: round(width),
        height: round(height)
      })
      const wrapped = WRAPPER_ATTRIBUTES.some((name) =>
        el.node.hasAttribute(name)
      )
      const target = wrapped ? SVG('<g/>') : use
      for (const name of [...COPIED_ATTRIBUTES, ...WRAPPER_ATTRIBUTES]) {
        // svg.js attr() returns defaults for missing attributes, the DOM does not
        const value = el.node.getAttribute(name)
        if (value !== null) target.attr(name, value)
      }
      if (wrapped) use.addTo(target)
      if (rotate) {
        const own = use.attr('transform')
        use.attr(
          'transform',
          `${own ? `${own} ` : ''}rotate(${round(rotate)} ${round(cx)} ${round(cy)})`
        )
      }
      el.replace(target)
    }

    // Meant for the replaced pixels, but would make curved shapes jagged
    canvas
      .find('[shape-rendering="crispEdges"]')
      .forEach((el) => el.node.removeAttribute('shape-rendering'))

    for (const el of canvas.find('use')) {
      replacedSymbols.delete(hrefOf(el.node))
    }
    canvas.find('defs > symbol').forEach((el) => {
      if (replacedSymbols.has(`#${el.node.getAttribute('id')}`)) el.remove()
    })
    // Already there when the same shape is applied twice
    if (!canvas.findOne(`#${id}`)) SVG(symbol).addTo(canvas.defs())

    return Buffer.from(canvas.svg())
  }
}
