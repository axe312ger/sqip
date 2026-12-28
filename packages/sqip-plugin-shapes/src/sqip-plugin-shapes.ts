import sharp from 'sharp'
import {
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata,
  SqipPlugin,
  SqipPluginOptions,
  type ShapeSource,
  loadShape,
  parseColor
} from 'sqip'

import { mulberry32 } from './prng.js'
import type { Level, RGB, ShapeKind } from './raster.js'
import { type Preset, ShapeSearch } from './search.js'
import { hexColor, toSvg } from './svg.js'

export type ShapeType = 'combo' | ShapeKind
export type Quality = 'fast' | 'balanced' | 'best'

export const SHAPE_TYPES: ShapeType[] = [
  'combo',
  'triangle',
  'rect',
  'ellipse',
  'rotatedellipse',
  'polygon',
  'custom'
]

/** Search effort per quality setting (see README for measurements). */
export const PRESETS: Record<Quality, Preset> = {
  // coarse-to-fine, no polish
  fast: {
    sizes: [32, 64, 128],
    ages: [60, 20, 10],
    seeds: 30,
    guided: 0,
    polishRounds: 0,
    polishAge: 0
  },
  balanced: {
    sizes: [64],
    ages: [60],
    seeds: 30,
    guided: 100,
    polishRounds: 3,
    polishAge: 100
  },
  best: {
    sizes: [128],
    ages: [60],
    seeds: 30,
    guided: 100,
    polishRounds: 3,
    polishAge: 100
  }
}

const COMBO: ShapeKind[] = ['triangle', 'rect', 'rotatedellipse']
const AUTO_ALPHAS = [0.3, 0.5, 0.8, 1]

interface ShapesOptions extends PluginOptions {
  numberOfShapes?: number
  shape?: ShapeType
  /** Shape "custom": path to an .svg file, SVG markup or path data */
  path?: string
  /** Shape "custom": never stretch it */
  keepProportions?: boolean
  /** 0 = auto per shape, 1–255 = fixed */
  alpha?: number
  /** "auto" (mean colour), palette name or hex */
  background?: string
  quality?: Quality
  seed?: number
  /** Prefer shapes that need little text */
  compact?: boolean
}

interface ShapesConfig extends PluginOptions {
  numberOfShapes: number
  shape: ShapeType
  path: string
  keepProportions: boolean
  compact: boolean
  alpha: number
  background: string
  quality: Quality
  seed: number
}

interface ShapesPluginOptions extends SqipPluginOptions {
  pluginOptions: ShapesOptions
}

const DEFAULTS: ShapesConfig = {
  numberOfShapes: 8,
  shape: 'combo',
  path: '',
  keepProportions: false,
  compact: false,
  alpha: 0,
  background: 'auto',
  quality: 'balanced',
  seed: 1
}

/** Parses #rgb, #rrggbb or #rrggbbaa; an alpha of 00 means no background. */
export function parseHexColor(color: string): { rgb: RGB; visible: boolean } {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color.trim())
  if (!match) {
    throw new Error(
      `Unsupported background color "${color}": use "auto", a palette color name or a hex color`
    )
  }
  let hex = match[1]
  if (hex.length === 3) hex = hex.replace(/./g, '$&$&')
  const value = (k: number) => parseInt(hex.slice(2 * k, 2 * k + 2), 16)
  return {
    rgb: [value(0), value(1), value(2)],
    visible: hex.length === 6 || value(3) !== 0
  }
}

function validate(options: ShapesConfig): void {
  const { numberOfShapes, shape, alpha, quality, seed, path } = options
  if (!Number.isSafeInteger(numberOfShapes) || numberOfShapes < 1) {
    throw new Error('numberOfShapes must be a positive integer')
  }
  if (!SHAPE_TYPES.includes(shape)) {
    throw new Error(
      `Unknown shape "${shape}": use one of ${SHAPE_TYPES.join(', ')}`
    )
  }
  if (!Number.isInteger(alpha) || alpha < 0 || alpha > 255) {
    throw new Error('alpha must be an integer from 0 (auto) to 255')
  }
  if (!(quality in PRESETS)) {
    throw new Error(
      `Unknown quality "${quality}": use one of ${Object.keys(PRESETS).join(', ')}`
    )
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error('seed must be an integer from 0 to 4294967295')
  }
  if (typeof path !== 'string') throw new Error('path must be a string')
  if (shape === 'custom' && !path.trim()) {
    throw new Error(
      'Shape "custom" needs a path option (.svg file, SVG markup or path data)'
    )
  }
}

/** The elements are normalised to a square, only the symbol knows the size. */
function ratioOf({ symbol }: ShapeSource): number {
  const viewBox = /viewBox="([^"]+)"/.exec(symbol)?.[1].split(/[\s,]+/) ?? []
  const ratio = Number(viewBox[2]) / Number(viewBox[3])
  if (!(ratio > 0 && Number.isFinite(ratio))) {
    throw new Error('Could not read the proportions of the custom shape')
  }
  return ratio
}

export default class ShapesPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'numberOfShapes',
        type: Number,
        description: 'The number of shapes to draw',
        defaultValue: DEFAULTS.numberOfShapes
      },
      {
        name: 'shape',
        type: String,
        description: `Shape type: ${SHAPE_TYPES.join(' | ')} (combo mixes triangles, rects and rotated ellipses)`,
        defaultValue: DEFAULTS.shape
      },
      {
        name: 'path',
        type: String,
        description:
          'Shape for "custom": a path to an .svg file, SVG markup or raw SVG path data',
        defaultValue: DEFAULTS.path
      },
      {
        name: 'keepProportions',
        type: Boolean,
        description:
          'Keep the proportions of a "custom" shape instead of stretching it to fit',
        defaultValue: DEFAULTS.keepProportions
      },
      {
        name: 'alpha',
        type: Number,
        description: 'Shape alpha 1-255, or 0 to pick it per shape',
        defaultValue: DEFAULTS.alpha
      },
      {
        name: 'background',
        type: String,
        description:
          'Background color: "auto" (mean image color), a palette color name or hex (#rrggbb00 = none)',
        defaultValue: DEFAULTS.background
      },
      {
        name: 'quality',
        type: String,
        description: 'Search effort: fast | balanced | best',
        defaultValue: DEFAULTS.quality
      },
      {
        name: 'seed',
        type: Number,
        description: 'Seed for the shape search (same seed, same output)',
        defaultValue: DEFAULTS.seed
      },
      {
        name: 'compact',
        type: Boolean,
        description:
          'Smallest output for web previews: only opaque ellipses, chosen so that they need little text. Best with blur',
        defaultValue: DEFAULTS.compact
      }
    ]
  }

  public options: ShapesConfig

  constructor(options: ShapesPluginOptions) {
    super(options)
    const { pluginOptions } = options
    this.options = Object.assign({}, DEFAULTS, pluginOptions)
    validate(this.options)
  }

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type === 'svg') {
      throw new Error(
        'The shapes plugin needs a raster image buffer as input. Check if you run this plugin in the first place.'
      )
    }
    const { numberOfShapes, shape, alpha, quality, seed, compact } =
      this.options
    const background =
      this.options.background === 'auto'
        ? null
        : parseHexColor(
            parseColor({
              color: this.options.background,
              palette: metadata.palette,
              backgroundColor: metadata.backgroundColor
            })
          )

    const custom =
      shape === 'custom' ? await loadShape(this.options.path) : null

    const preset = PRESETS[quality]
    const images = await Promise.all(
      preset.sizes.map((size) =>
        loadRgba(imageBuffer, metadata.width, metadata.height, size)
      )
    )
    const finest = images[images.length - 1]
    const backgroundRgb = background?.rgb ?? meanColor(finest.data)
    const levels = images.map((image) => flatten(image, backgroundRgb))

    const search = new ShapeSearch({
      kinds: shape !== 'combo' ? [shape] : compact ? ['rotatedellipse'] : COMBO,
      alphas: alpha
        ? [Math.round((alpha / 255) * 1000) / 1000]
        : compact
          ? [1]
          : AUTO_ALPHAS,
      compact,
      custom: custom && custom.elements,
      ratio: custom && this.options.keepProportions ? ratioOf(custom) : null,
      random: mulberry32(seed)
    })
    const shapes = search.place(levels, numberOfShapes, backgroundRgb, preset)

    const drawn = !background || background.visible ? backgroundRgb : null
    const svg = toSvg({
      width: metadata.width,
      height: metadata.height,
      viewWidth: finest.width,
      viewHeight: finest.height,
      background: drawn,
      shapes,
      custom
    })

    metadata.type = 'svg'
    metadata.mimeType = 'image/svg+xml'
    if (drawn) metadata.drawnBackgroundColor = hexColor(drawn)

    return Buffer.from(svg)
  }
}

interface RgbaImage {
  width: number
  height: number
  data: Buffer
}

async function loadRgba(
  input: Buffer,
  width: number,
  height: number,
  size: number
): Promise<RgbaImage> {
  const scale = size / Math.max(width, height)
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const data = await sharp(input)
    .toColourspace('srgb')
    .resize(w, h, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer()
  return { width: w, height: h, data }
}

/** Alpha-weighted mean colour; white for fully transparent images. */
function meanColor(rgba: Buffer): RGB {
  const sum = [0, 0, 0]
  let weight = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]
    sum[0] += rgba[i] * a
    sum[1] += rgba[i + 1] * a
    sum[2] += rgba[i + 2] * a
    weight += a
  }
  if (!weight) return [255, 255, 255]
  return [
    Math.round(sum[0] / weight),
    Math.round(sum[1] / weight),
    Math.round(sum[2] / weight)
  ]
}

/** Working level with the image alpha flattened onto the background. */
function flatten(image: RgbaImage, background: RGB): Level {
  const pixels = image.width * image.height
  const target = new Float32Array(pixels * 3)
  for (let i = 0; i < pixels; i++) {
    const a = image.data[4 * i + 3] / 255
    for (let ch = 0; ch < 3; ch++) {
      target[3 * i + ch] = image.data[4 * i + ch] * a + background[ch] * (1 - a)
    }
  }
  return {
    width: image.width,
    height: image.height,
    size: Math.max(image.width, image.height),
    target,
    canvas: new Float32Array(pixels * 3)
  }
}
