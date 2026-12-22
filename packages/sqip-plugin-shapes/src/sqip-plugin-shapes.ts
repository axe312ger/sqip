import {
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata,
  SqipPlugin,
  SqipPluginOptions,
  parseColor
} from 'sqip'

export type ShapeType =
  'triangle' | 'rect' | 'ellipse' | 'rotatedellipse' | 'polygon' | 'custom'

interface ShapesOptions extends PluginOptions {
  numberOfShapes?: number
  shape?: ShapeType
  /** SVG path `d` for shape "custom", in a unit box (0..1) */
  path?: string
  /** 0 = auto */
  alpha?: number
  background?: string
  seed?: number
}

interface ShapesConfig extends PluginOptions {
  numberOfShapes: number
  shape: ShapeType
  path: string
  alpha: number
  background: string
  seed: number
}

interface ShapesPluginOptions extends SqipPluginOptions {
  pluginOptions: ShapesOptions
}

export default class ShapesPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'numberOfShapes',
        type: Number,
        description: 'The number of shapes to draw',
        defaultValue: 8
      },
      {
        name: 'shape',
        type: String,
        description:
          'Shape type: triangle | rect | ellipse | rotatedellipse | polygon | custom',
        defaultValue: 'triangle'
      },
      {
        name: 'path',
        type: String,
        description: 'SVG path "d" for shape "custom", in a unit box (0..1)',
        defaultValue: ''
      },
      {
        name: 'alpha',
        type: Number,
        description: 'Shape alpha (0 = auto)',
        defaultValue: 128
      },
      {
        name: 'background',
        type: String,
        description: 'Background color (hex or palette color name)',
        defaultValue: 'Muted'
      },
      {
        name: 'seed',
        type: Number,
        description: 'Seed for the shape search',
        defaultValue: 1
      }
    ]
  }

  public options: ShapesConfig

  constructor(options: ShapesPluginOptions) {
    super(options)

    const { pluginOptions } = options

    this.options = Object.assign(
      {},
      {
        numberOfShapes: 8,
        shape: 'triangle' as ShapeType,
        path: '',
        alpha: 128,
        background: 'Muted',
        seed: 1
      },
      pluginOptions
    )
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

    const background = parseColor({
      color: this.options.background,
      palette: metadata.palette
    })

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${metadata.width}" height="${metadata.height}" viewBox="0 0 ${metadata.width} ${metadata.height}">`,
      `<rect width="${metadata.width}" height="${metadata.height}" fill="${background}"/>`,
      '</svg>'
    ].join('')

    metadata.type = 'svg'
    metadata.mimeType = 'image/svg'

    return Buffer.from(svg)
  }
}
