import { createHash } from 'crypto'

import {
  SqipPlugin,
  SqipPluginOptions,
  PluginOptions,
  SqipCliOptionDefinition
} from 'sqip'

import { optimize, type Config } from 'svgo'

import { assertColorLevels, quantizeColorsPlugin } from './quantize-colors.js'

export { quantizeColor } from './quantize-colors.js'

interface SvgoPluginOptions extends SqipPluginOptions {
  pluginOptions: Partial<PluginOptions>
}

// SVGO with settings for maximum compression to optimize the Primitive-generated SVG
export default class SVGOPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'colorLevels',
        type: Number,
        description:
          'Snap colours to this many levels per channel (16 = nearest #rgb). Smaller output, slight colour shift. Off by default.'
      }
    ]
  }

  private colorLevels?: number

  constructor(options: SvgoPluginOptions) {
    super(options)

    // colorLevels is ours, everything else is svgo config
    const { colorLevels, ...pluginOptions } = options.pluginOptions || {}
    if (colorLevels !== undefined) {
      this.colorLevels = assertColorLevels(colorLevels)
    }

    this.options = {
      multipass: true,
      floatPrecision: 1,
      plugins: [
        {
          name: 'preset-default',
          params: {
            overrides: {
              convertTransform: {
                transformPrecision: 2
              }
            }
          }
        },
        'cleanupAttrs',
        'cleanupEnableBackground',
        'cleanupIds',
        'cleanupListOfValues',
        'collapseGroups',
        'convertColors',
        'convertStyleToAttrs',
        'mergeStyles',
        'minifyStyles',
        'prefixIds',
        'removeComments',
        {
          name: 'removeDesc',
          params: {
            removeAny: true
          }
        },
        // 'removeDimensions',
        'removeEditorsNSData',
        'removeElementsByAttr',
        'removeEmptyAttrs',
        'removeEmptyContainers',
        'removeEmptyText',
        'removeHiddenElems',
        // 'removeOffCanvasPaths' also deletes paths inside <symbol> and <defs>
        'removeRasterImages',
        'removeScripts',
        'removeStyleElement',
        'removeTitle',
        'removeUselessDefs',
        'removeUselessStrokeAndFill',
        'reusePaths',
        'sortAttrs'
        // 'mergePaths' risky?
      ],
      ...pluginOptions
    }
  }
  apply(svg: Buffer): Buffer {
    let config = this.options as Config
    if (this.colorLevels !== undefined) {
      config = {
        ...config,
        plugins: [
          ...(config.plugins ?? ['preset-default']),
          quantizeColorsPlugin(this.colorLevels)
        ]
      }
    }
    const source = svg.toString()
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 6)
    // prefixIds derives its prefix from the path. Without one, all SVGs get the
    // same ids and mix up their shapes when inlined on one page.
    const result = optimize(source, { path: `s${hash}`, ...config })

    if ('data' in result) {
      return Buffer.from(result.data)
    }

    throw new Error(
      `SVGO returned an invalid result:\n${JSON.stringify(result, null, 2)}`
    )
  }
}
