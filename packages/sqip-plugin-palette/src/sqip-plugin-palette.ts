import {
  loadSVG,
  mapSvgPaint,
  parseSvgPaint,
  SVG_PAINT_PROPS,
  SqipPlugin,
  type SqipCliOptionDefinition,
  type SqipImageMetadata,
  type SqipPluginOptions
} from 'sqip'
import { _collections } from 'svgo'

import { mapStyle } from './map-style.js'
import { mergePaintedCells } from './merge-cells.js'

const OPAQUE_HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i

function resolvePalette(
  option: unknown,
  swatches: SqipImageMetadata['palette']
) {
  const entries = typeof option === 'string' ? option.split(',') : option
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(
      'palette must contain at least one hex colour or image palette swatch name'
    )
  }
  return Array.from(entries, (entry, i): [number, number, number] => {
    const name = typeof entry === 'string' ? entry.trim() : ''
    const swatch = Object.hasOwn(swatches, name)
      ? swatches[name]?.hex
      : undefined
    const hex = OPAQUE_HEX.test(name) ? name : swatch
    const paint = hex && OPAQUE_HEX.test(hex) ? parseSvgPaint(hex) : null
    if (!paint) {
      throw new Error(
        `Invalid palette entry at position ${i + 1}: expected #rgb, #rrggbb or an available image palette swatch name`
      )
    }
    return [paint[0], paint[1], paint[2]]
  })
}

export default class PalettePlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'palette',
        type: String,
        description:
          'Comma-separated hex colours or image palette swatch names, ordered from shadows to highlights'
      }
    ]
  }

  constructor(options: SqipPluginOptions) {
    super(options)
    this.options = options.pluginOptions
  }

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type !== 'svg') {
      throw new Error(
        'The palette plugin needs SVG input. Run it after an SVG generator like pixels, shapes, primitive, triangle or potrace.'
      )
    }
    const palette = resolvePalette(this.options.palette, metadata.palette)
    const map = (r: number, g: number, b: number) => {
      // Integer weights keep exact greys on their band boundaries.
      const brightness = (2126 * r + 7152 * g + 722 * b) / 10000
      const index = Math.floor((brightness * palette.length) / 256)
      return palette[Math.min(palette.length - 1, index)]
    }
    const recolour = (value: string) =>
      mapSvgPaint(value, map, _collections?.colorsNames)
    const { svg } = await loadSVG(imageBuffer.toString())
    for (const { node } of [svg, ...svg.find('*')]) {
      for (const prop of SVG_PAINT_PROPS) {
        const value = node.getAttribute(prop)
        if (value !== null) node.setAttribute(prop, recolour(value))
      }
      const style = node.getAttribute('style')
      if (style !== null) node.setAttribute('style', mapStyle(style, recolour))
    }
    mergePaintedCells(svg.node)
    return Buffer.from(svg.svg())
  }
}
