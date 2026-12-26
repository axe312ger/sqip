import {
  loadSVG,
  PluginOptions,
  SqipPlugin,
  SqipPluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata,
  parseColor
} from 'sqip'

interface BlurPluginOptions extends SqipPluginOptions {
  options: BlurOptions
}

interface BlurOptions extends PluginOptions {
  blur?: number | string
  styleBlur?: boolean
  legacyBlur?: boolean
  backgroundColor?: string
}

// a plain number or px length; other CSS lengths such as 1rem do not match
const PIXEL_RADIUS = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(?:px)?\s*$/i

// negative radii are invalid for CSS and SVG, so they are clamped to 0 (no blur)
function parsePixelRadius(value: unknown): number | undefined {
  if (typeof value === 'number') return Math.max(0, value)
  // other negative CSS lengths (-1rem) are invalid too
  if (
    typeof value === 'string' &&
    /^\s*-/.test(value) &&
    !PIXEL_RADIUS.test(value)
  )
    return 0
  const match = typeof value === 'string' ? PIXEL_RADIUS.exec(value) : null
  return match ? Math.max(0, Number(match[1])) : undefined
}

export default class SVGPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'blur',
        alias: 'b',
        type: String,
        description:
          'Set the radius value [pixel] for the GaussianBlur CSS filter. See: https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/filter-function/blur',
        defaultValue: 12
      },
      {
        name: 'styleBlur',
        type: Boolean,
        description:
          'Use CSS style attribute instead of SVG filter attribute. See: https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/filter',
        defaultValue: false
      },
      {
        name: 'legacyBlur',
        type: Boolean,
        description:
          'Use GaussianBlur SVG filter instead of CSS blur. See: https://developer.mozilla.org/en-US/docs/Web/SVG/Element/feGaussianBlur',
        defaultValue: false
      },
      {
        name: 'backgroundColor',
        type: String,
        description:
          'If set, the plugin will add an rectangle overlapping the image dimensions to ensure css blur will not create ugly or transparent image borders and corners. Only takes effect when using css blur.',
        defaultValue: 'Muted'
      }
    ]
  }
  constructor(options: BlurPluginOptions) {
    super(options)
    const { pluginOptions } = options
    this.options = {
      legacyBlur: false,
      backgroundColor: 'Muted',
      ...pluginOptions,
      // an explicit blur: undefined must not erase the default
      blur: (pluginOptions?.blur as BlurOptions['blur']) ?? 12
    }
  }

  public options: BlurOptions

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    const pixels = parsePixelRadius(this.options.blur)
    if (!this.options.blur || pixels === 0) {
      return imageBuffer
    }

    const svg = imageBuffer.toString()

    const { svg: canvas, SVG } = await loadSVG(svg)

    const group = SVG(`<g/>`)

    // SVG filters count in viewBox units, scale the pixels of the option to them
    const viewBox = canvas.node
      .getAttribute('viewBox')
      ?.trim()
      .split(/[\s,]+/)
    // NaN for relative widths like 100%
    const width = Number(
      canvas.node.getAttribute('width')?.trim().replace(/px$/, '')
    )
    // a malformed or non-finite viewBox scale must not put NaN or Infinity into the blur
    const rawScale = viewBox && width ? Number(viewBox[2]) / width : 1
    const scale = Number.isFinite(rawScale) && rawScale > 0 ? rawScale : 1
    const blur =
      pixels === undefined ? '' : Math.round(pixels * scale * 1000) / 1000

    if (this.options.legacyBlur) {
      // stdDeviation is in user units, a CSS length such as 1rem cannot be expressed there
      if (pixels === undefined) {
        throw new Error(
          `legacyBlur needs a number or px blur, got "${this.options.blur}"`
        )
      }
      const blurFilterId = 'b'
      group.attr('filter', `url(#${blurFilterId})`)

      SVG(
        `<filter id="${blurFilterId}">
        <feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" />
        <feComponentTransfer>
            <feFuncA type="discrete" tableValues="1 1"/>
        </feComponentTransfer>
      </filter>`
      )
        .addTo(canvas)
        .front()
    } else {
      const cssBlur =
        pixels === undefined ? String(this.options.blur) : `${blur}px`

      if (this.options.styleBlur)
        group.attr('style', `filter: blur(${cssBlur});`)
      else group.attr('filter', `blur(${cssBlur})`)

      const bg = parseColor({
        color: this.options.backgroundColor || 'Muted',
        palette: metadata.palette,
        backgroundColor: metadata.backgroundColor
      }).toLowerCase()

      // transparent: #rgba with alpha 0 or #rrggbbaa with alpha 00
      const transparent =
        bg === 'transparent' || /^#[0-9a-f]{3}0$|^#[0-9a-f]{6}00$/.test(bg)
      if (!transparent) {
        const imageBorderFix = SVG(
          `<rect x="-50%" y="-50%" width="200%" height="200%" fill="${bg}"/>`
        )
        imageBorderFix.addTo(group)
      }
    }

    canvas.children().each((child) => child.putIn(group))

    group.addTo(canvas)

    return Buffer.from(canvas.svg())
  }
}
