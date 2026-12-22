import {
  loadSVG,
  PluginOptions,
  SqipPlugin,
  SqipPluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

import { createShapeSymbol, localBBox, round, SYMBOL_ID } from './shape.js'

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

    const symbol = await createShapeSymbol(String(this.options.shape))
    const rotate = Number(this.options.rotate) || 0
    const scale = Number(this.options.scale ?? 1)

    const { svg: canvas, SVG } = await loadSVG(imageBuffer.toString())

    const inDefs = new Set(canvas.find('defs *').map((el) => el.node))
    const shapes = canvas
      .find('rect, ellipse, circle, polygon, path')
      .filter((el) => {
        if (inDefs.has(el.node)) return false
        if (el.type === 'rect') {
          // Keep backgrounds like primitive's <rect width="100%" height="100%">
          return !`${el.attr('width')}${el.attr('height')}`.includes('%')
        }
        return el.type !== 'path' || el.node.getAttribute('fill') !== 'none'
      })

    for (const el of shapes) {
      const box = localBBox(el)
      const width = box.width * scale
      const height = box.height * scale
      const cx = box.x + box.width / 2
      const cy = box.y + box.height / 2

      const use = SVG(`<use href="#${SYMBOL_ID}"/>`)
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

    SVG(symbol).addTo(canvas.defs())

    return Buffer.from(canvas.svg())
  }
}
