import { createHash } from 'crypto'

import { SqipPlugin, SqipPluginOptions, PluginOptions } from 'sqip'

import { optimize } from 'svgo'

interface SvgoPluginOptions extends SqipPluginOptions {
  pluginOptions: Partial<PluginOptions>
}

// SVGO with settings for maximum compression to optimize the Primitive-generated SVG
export default class SVGOPlugin extends SqipPlugin {
  constructor(options: SvgoPluginOptions) {
    super(options)

    const { pluginOptions } = options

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
    const source = svg.toString()
    const hash = createHash('sha256').update(source).digest('hex').slice(0, 6)
    // prefixIds derives its prefix from the path. Without one, all SVGs get the
    // same ids and mix up their shapes when inlined on one page.
    const result = optimize(source, { path: `s${hash}`, ...this.options })

    if ('data' in result) {
      return Buffer.from(result.data)
    }

    throw new Error(
      `SVGO returned an invalid result:\n${JSON.stringify(result, null, 2)}`
    )
  }
}
