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

// A full-size rect the way SVGO writes it: M0 0h300v187H0z
const RECT_PATH =
  /^M\s*0[\s,]+0\s*h\s*([\d.]+)\s*v\s*([\d.]+)\s*h\s*(?:0|-\1)\s*z?$/i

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
    const { id, symbol } = await loadShape(presets[input] ?? input)
    const { rotate, scale } = this.options as Required<ShapeOptions>

    const { svg: canvas, SVG } = await loadSVG(imageBuffer.toString())

    const [canvasWidth, canvasHeight] = (
      canvas.node
        .getAttribute('viewBox')
        ?.trim()
        .split(/[\s,]+/)
        .slice(2) ?? [
        canvas.node.getAttribute('width'),
        canvas.node.getAttribute('height')
      ]
    ).map((size) => parseFloat(size ?? ''))

    // Generators paint the background as a rect directly in the root
    const isBackground = (el: typeof canvas) => {
      if (el.type === 'rect') {
        if (`${el.attr('width')}${el.attr('height')}`.includes('%')) return true
      }
      if (el.node.parentNode !== canvas.node) return false
      if (el.node.getAttribute('transform')) return false
      if (el.type === 'path') {
        const match = RECT_PATH.exec(el.node.getAttribute('d') ?? '')
        return (
          !!match &&
          Number(match[1]) >= canvasWidth &&
          Number(match[2]) >= canvasHeight
        )
      }
      if (el.type !== 'rect') return false
      const { x, y, width, height } = localBBox(el)
      return (
        x <= 0 &&
        y <= 0 &&
        x + width >= canvasWidth &&
        y + height >= canvasHeight
      )
    }

    const inDefs = new Set(canvas.find('defs *').map((el) => el.node))
    const shapes = canvas
      .find('rect, ellipse, circle, polygon, path, use')
      .filter((el) => {
        if (inDefs.has(el.node)) return false
        if (isBackground(el)) return false
        // Shapes placed by a previous run or by the shapes plugin
        if (el.type === 'use') return el.node.hasAttribute('width')
        return el.type !== 'path' || el.node.getAttribute('fill') !== 'none'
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
      for (const name of COPIED_ATTRIBUTES) {
        // svg.js attr() returns defaults for missing attributes, the DOM does not
        const value = el.node.getAttribute(name)
        if (value !== null) use.attr(name, value)
      }
      if (rotate) {
        const own = use.attr('transform')
        use.attr(
          'transform',
          `${own ? `${own} ` : ''}rotate(${round(rotate)} ${round(cx)} ${round(cy)})`
        )
      }
      el.replace(use)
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
