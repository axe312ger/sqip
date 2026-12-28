import { createHash } from 'crypto'

import {
  SqipPlugin,
  SqipPluginOptions,
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

import { optimize, type Config } from 'svgo'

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
/**
 * `rotate(angle cx cy)` repeats the centre of the ellipse, `translate()rotate()`
 * needs it once. Runs after svgo, which would merge the two again.
 */
export function shortenEllipses(svg: string): string {
  // Gradients, filters, … and css can depend on the coordinates of the ellipse
  if (/url\(|<style/i.test(svg)) return svg
  return svg.replace(
    /<ellipse cx="([^"]+)" cy="([^"]+)"([^<>]*) transform="rotate\((\S+) \1 \2\)"([^<>]*)\/>/g,
    '<ellipse$3 transform="translate($1 $2)rotate($4)"$5/>'
  )
}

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
    const result = optimize(source, { path: `s${hash}`, ...config })

    return Buffer.from(shortenEllipses(result.data))
  }
}
