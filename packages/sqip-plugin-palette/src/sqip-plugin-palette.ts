import {
  loadSVG,
  mapStyle,
  mapSvgPaint,
  parseColor,
  parseSvgPaint,
  SVG_PAINT_PROPS,
  SqipPlugin,
  type SqipCliOptionDefinition,
  type SqipImageMetadata,
  type SqipPluginOptions
} from 'sqip'
import { _collections } from 'svgo'

import { mergePaintedCells } from './merge-cells.js'

const OPAQUE_HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i

const invalidEntry = (i: number) =>
  new Error(
    `Invalid palette entry at position ${i + 1}: expected #rgb, #rrggbb or an image palette swatch name`
  )

// Checked once at construction, so typos fail before any generator runs.
function parseEntries(option: unknown): string[] {
  const entries = typeof option === 'string' ? option.split(',') : option
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error(
      'palette must contain at least one hex colour or image palette swatch name'
    )
  }
  return Array.from(entries, (entry, i) => {
    const name = typeof entry === 'string' ? entry.trim() : ''
    if (!name || (name.startsWith('#') && !OPAQUE_HEX.test(name))) {
      throw invalidEntry(i)
    }
    return name
  })
}

// A swatch missing from a flat image falls back to the detected background,
// like the other plugins; its alpha digits are dropped.
function resolvePalette(entries: string[], metadata: SqipImageMetadata) {
  return entries.map((name, i): [number, number, number] => {
    const hex = name.startsWith('#')
      ? name
      : parseColor({
          color: name,
          palette: metadata.palette,
          backgroundColor: metadata.backgroundColor
        }).slice(0, 7)
    const paint = OPAQUE_HEX.test(hex) ? parseSvgPaint(hex) : null
    if (!paint) throw invalidEntry(i)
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

  private entries: string[]

  constructor(options: SqipPluginOptions) {
    super(options)
    this.options = options.pluginOptions
    this.entries = parseEntries(this.options.palette)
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
    const palette = resolvePalette(this.entries, metadata)
    const map = (r: number, g: number, b: number) => {
      // Integer weights keep exact greys on their band boundaries.
      const brightness = (2126 * r + 7152 * g + 722 * b) / 10000
      const index = Math.floor((brightness * palette.length) / 256)
      return palette[Math.min(palette.length - 1, index)]
    }
    const recolour = (value: string) =>
      mapSvgPaint(value, map, _collections?.colorsNames)
    if (metadata.drawnBackgroundColor) {
      metadata.drawnBackgroundColor = recolour(metadata.drawnBackgroundColor)
    }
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
