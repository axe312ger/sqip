import { createHash } from 'crypto'

import {
  SqipPlugin,
  SqipPluginOptions,
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

import { optimize, type Config } from 'svgo'

import { symbolPlugin, tidyPlugin } from './tidy.js'
import {
  assertColorLevels,
  quantizeColor,
  quantizeColorsPlugin
} from './quantize-colors.js'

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
              },
              // Joins neighbours of one colour and leaves gaps in Firefox
              mergePaths: false
            }
          }
        },
        'cleanupListOfValues',
        // The extra collapse pass preserves output when multipass is disabled.
        'collapseGroups',
        'convertStyleToAttrs',
        'prefixIds',
        {
          name: 'removeDesc',
          params: {
            removeAny: true
          }
        },
        // 'removeDimensions',
        'removeElementsByAttr',
        // 'removeOffCanvasPaths' also deletes paths inside <symbol> and <defs>
        'removeRasterImages',
        'removeScripts',
        'removeStyleElement',
        'removeTitle',
        'reusePaths',
        // reusePaths declares xlink even where nothing uses it
        'removeUnusedNS',
        // Sort attributes added by the extra plugins after preset-default.
        'sortAttrs'
        // 'mergePaths' risky?
      ],
      ...pluginOptions
    }
  }
  apply(svg: Buffer, metadata?: SqipImageMetadata): Buffer {
    let config = this.options as Config
    if (this.colorLevels !== undefined) {
      config = {
        ...config,
        plugins: [
          ...(config.plugins ?? ['preset-default']),
          quantizeColorsPlugin(this.colorLevels)
        ]
      }
      if (metadata?.drawnBackgroundColor) {
        metadata.drawnBackgroundColor = quantizeColor(
          metadata.drawnBackgroundColor,
          this.colorLevels
        )
      }
    }
    const source = svg.toString()
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 6)
    // prefixIds derives its prefix from the path. Without one, all SVGs get the
    // same ids and mix up their shapes when inlined on one page.
    const { datauri, js2svg, floatPrecision = 3 } = config
    const { data } = optimize(source, {
      path: `s${hash}`,
      ...config,
      datauri: undefined
    })

    // Asked for more digits than our own rewrites keep
    const plugins: Config['plugins'] =
      floatPrecision > 3
        ? []
        : [tidyPlugin(this.colorLevels === 16, floatPrecision < 2)]
    if (plugins.length && data.includes('<symbol')) {
      plugins.unshift(
        symbolPlugin(),
        'moveGroupAttrsToElems',
        {
          name: 'convertPathData',
          params: { floatPrecision: Math.max(1, floatPrecision) }
        },
        'collapseGroups'
      )
    }
    return Buffer.from(optimize(data, { plugins, datauri, js2svg }).data)
  }
}
