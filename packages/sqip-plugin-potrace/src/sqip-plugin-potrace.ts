import { promisify } from 'util'

import {
  SqipPlugin,
  parseColor,
  SqipPluginOptions,
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

import potrace, { PotraceDefaultOptions } from '@gatsbyjs/potrace'

const trace = promisify(potrace.trace)
const posterize = promisify(potrace.posterize)

// A number is a step count, an array a threshold list. The CLI (String, lazyMultiple)
// yields strings: ['4'] is a count, ['60', '180'] or '60,180' are thresholds.
export function parseSteps(steps: unknown): number | number[] {
  const single =
    Array.isArray(steps) && steps.length === 1 && typeof steps[0] === 'string'
      ? steps[0]
      : steps
  const list =
    typeof single === 'string' && single.includes(',')
      ? single.split(',')
      : single
  if (Array.isArray(list)) {
    // repeated flags can hold lists too: ['60,180', '220']
    const thresholds = list
      .flatMap((step) => (typeof step === 'string' ? step.split(',') : step))
      .map(Number)
      .filter(Number.isFinite)
    return thresholds.length ? thresholds : 4
  }
  // a finite scalar passes through unchanged, as before
  const count = Number(list)
  return Number.isFinite(count) ? count : 4
}

interface PotracePluginOptions extends SqipPluginOptions {
  pluginOptions: Partial<PotraceOptions> & { [key: string]: unknown }
}

interface PotraceOptions extends PotraceDefaultOptions, PluginOptions {
  posterize: boolean
  steps: number | number[]
}

// CLI flags arrive as strings, so 'false' must disable them. Only an explicit
// false (boolean or string) turns a flag off; everything else stays enabled.
const isEnabled = (value: unknown): boolean =>
  !(
    value === false ||
    (typeof value === 'string' && value.toLowerCase() === 'false')
  )

/** Whole pixels are enough for a preview and less than half the size. */
function roundPaths(svg: string, { width, height }: SqipImageMetadata) {
  const digits = Math.max(width, height) < 200 ? 1 : 0
  return svg.replace(/ d="[^"]*"/g, (d) =>
    d.replace(/-?\d*\.\d+/g, (value) =>
      String(Number(Number(value).toFixed(digits)))
    )
  )
}

export default class sqipPluginPotrace extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'color',
        type: String,
        description: 'Fill color. SQIP will pick a fitting color by default.'
      },
      {
        name: 'background',
        type: String,
        description:
          'Background color. SQIP will pick a fitting color by default.'
      },
      {
        name: 'posterize',
        type: Boolean,
        description: 'Use posterize instead of trace',
        defaultValue: false
      },
      {
        name: 'steps',
        type: String,
        description:
          'Posterize only: number of steps (4), or thresholds as repeated flags or comma-separated (60,180)',
        // a string, so the CLI default ['4'] stays a count
        defaultValue: '4',
        lazyMultiple: true
      },
      {
        name: 'turnPolicy',
        type: String,
        description:
          'how to resolve ambiguities in path decomposition. Possible values are exported as constants: TURNPOLICY_BLACK, TURNPOLICY_WHITE, TURNPOLICY_LEFT, TURNPOLICY_RIGHT, TURNPOLICY_MINORITY, TURNPOLICY_MAJORITY.',
        defaultValue: 'TURNPOLICY_MINORITY'
      },
      {
        name: 'turdSize',
        type: Number,
        description: 'suppress speckles of up to this size',
        defaultValue: 2
      },
      {
        name: 'alphaMax',
        type: Number,
        description:
          'corner threshold parameter: 1 draws smooth curves, 0 only straight lines, which is smaller',
        defaultValue: 1
      },
      {
        name: 'optCurve',
        type: String,
        description: "curve optimization. Set to 'false' to disable",
        defaultValue: 'true'
      },
      {
        name: 'optTolerance',
        type: Number,
        description: 'curve optimization tolerance',
        defaultValue: 0.2
      },
      {
        name: 'threshold',
        type: Number,
        description:
          'threshold below which color is considered black. Should be a number in range 0..255. By default THRESHOLD_AUTO is used in which case threshold will be selected automatically using Algorithm For Multilevel Thresholding'
      },
      {
        name: 'blackOnWhite',
        type: String,
        description:
          "specifies colors by which side from threshold should be turned into vector shape. Set to 'false' to invert",
        defaultValue: 'true'
      }
    ]
  }

  public options: PotraceOptions

  constructor(options: PotracePluginOptions) {
    super(options)
    const { pluginOptions } = options
    const turnPolicy =
      (pluginOptions &&
        pluginOptions.turnPolicy &&
        potrace.Potrace[pluginOptions.turnPolicy]) ||
      potrace.Potrace.TURNPOLICY_MINORITY

    this.options = {
      posterize: false,
      steps: 4,
      turdSize: 2,
      alphaMax: 1,
      optTolerance: 0.2,
      color: 'COLOR_AUTO',
      background: 'COLOR_AUTO',
      threshold: potrace.Potrace.THRESHOLD_AUTO,
      ...pluginOptions,
      turnPolicy,
      optCurve: isEnabled(pluginOptions?.optCurve),
      blackOnWhite: isEnabled(pluginOptions?.blackOnWhite)
    }
  }

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type === 'svg') {
      throw new Error(
        'The potrace plugin needs a raster image as input. Check if you run this plugin in the first place.'
      )
    }

    const {
      turnPolicy,
      turdSize,
      alphaMax,
      optCurve,
      optTolerance,
      threshold,
      blackOnWhite,
      color: userColor,
      background: userBackground,
      steps
    } = this.options

    const { palette, backgroundColor: detectedBackground } = metadata

    if (this.options.posterize) {
      const background = parseColor({
        color: userBackground === 'COLOR_AUTO' ? 'DarkMuted' : userBackground,
        palette,
        backgroundColor: detectedBackground
      })
      const color = parseColor({
        color: userColor === 'COLOR_AUTO' ? 'LightVibrant' : userColor,
        palette,
        backgroundColor: detectedBackground
      })

      const result = await posterize(imageBuffer, {
        steps: parseSteps(steps),
        background,
        color,
        turnPolicy,
        turdSize,
        alphaMax,
        optCurve,
        optTolerance,
        threshold,
        blackOnWhite
      })

      metadata.type = 'svg'
      metadata.mimeType = 'image/svg+xml'

      return Buffer.from(roundPaths(result, metadata))
    }

    const background =
      userBackground === 'COLOR_AUTO'
        ? 'transparent'
        : parseColor({
            color: userBackground,
            palette,
            backgroundColor: detectedBackground
          })
    const color = parseColor({
      color: userColor === 'COLOR_AUTO' ? 'Vibrant' : userColor,
      palette,
      backgroundColor: detectedBackground
    })

    const result = await trace(imageBuffer, {
      background,
      color,
      turnPolicy,
      turdSize,
      alphaMax,
      optCurve,
      optTolerance,
      threshold,
      blackOnWhite
    })

    metadata.type = 'svg'
    metadata.mimeType = 'image/svg+xml'

    return Buffer.from(roundPaths(result, metadata))
  }
}
