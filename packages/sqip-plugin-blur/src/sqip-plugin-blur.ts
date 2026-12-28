import {
  loadSVG,
  localBBox,
  PluginOptions,
  SqipPlugin,
  SqipPluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata,
  parseColor
} from 'sqip'

type Element = Awaited<ReturnType<typeof loadSVG>>['svg']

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

/**
 * Removes the background rect a generator painted first and returns its color.
 * It moves behind the blur: another color there would shine through at the
 * borders, and painting both wastes bytes.
 */
function takeBackground(svg: globalThis.Element): string | undefined {
  const rect = Array.from(svg.childNodes).find(
    (node): node is globalThis.Element => node.nodeType === 1
  )
  const allowed = new Set(['x', 'y', 'width', 'height', 'fill'])
  if (
    rect?.nodeName !== 'rect' ||
    Array.from(rect.attributes).some(({ name }) => !allowed.has(name))
  ) {
    return
  }
  const fill = rect.getAttribute('fill') ?? ''
  // Only opaque hex colors
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(fill)) return
  const [x, y, viewWidth, viewHeight] = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number) ?? [
    0,
    0,
    Number(svg.getAttribute('width')),
    Number(svg.getAttribute('height'))
  ]
  // `size` is NaN or 0 when unknown, then only 100% counts
  const covers = (
    axis: 'x' | 'y',
    side: 'width' | 'height',
    start: number,
    size: number
  ) => {
    const from = Number(rect.getAttribute(axis) ?? 0)
    const length = rect.getAttribute(side) ?? ''
    if (length === '100%') return from === start
    return size > 0 && from <= start && from + Number(length) >= start + size
  }
  if (
    !covers('x', 'width', x, viewWidth) ||
    !covers('y', 'height', y, viewHeight)
  ) {
    return
  }
  rect.parentNode?.removeChild(rect)
  return fill
}

/**
 * A filter ends a tenth of the size outside of the shapes. True unless that is
 * outside of the canvas, or so far away that nothing visible is cut off.
 */
function mayCutBlur(group: Element, canvas: number[], blur: number) {
  const shapes = group.find(
    'rect, ellipse, circle, polygon, path, use, line, polyline, text, image'
  )
  const hidden = new Set(
    group
      .find('defs *, symbol *, clipPath *, mask *, pattern *')
      .map((el) => el.node)
  )
  // Has its own coordinates
  if (group.findOne('svg')) return true
  const strokes = group
    .find('[stroke], [stroke-width]')
    .map((el) => Number(el.node.getAttribute('stroke-width') ?? 1))
  const stroke = Math.max(0, ...new Set(strokes))
  // Running values, there can be more shapes than arguments of Math.min()
  const start = [Infinity, Infinity]
  const end = [-Infinity, -Infinity]
  for (const shape of shapes) {
    // Not painted themselves
    if (hidden.has(shape.node)) continue
    // svgdom only knows the size of straight paths
    if (/a/i.test(shape.node.getAttribute('d') ?? '')) return true
    const { x, y, width, height } = localBBox(shape)
    let matrix = shape.matrixify()
    for (
      let parent = shape.parent() as Element | null;
      parent?.type === 'g';
      parent = parent.parent() as Element | null
    ) {
      matrix = parent.matrixify().multiply(matrix)
    }
    for (const px of [x, x + width]) {
      for (const py of [y, y + height]) {
        const point = [
          matrix.a * px + matrix.c * py + matrix.e,
          matrix.b * px + matrix.d * py + matrix.f
        ]
        point.forEach((value, axis) => {
          // Not Math.min(), a size nobody knows has to stay NaN
          if (!(value >= start[axis])) start[axis] = value
          if (!(value <= end[axis])) end[axis] = value
        })
      }
    }
  }
  return [0, 1].some((axis) => {
    const margin = (end[axis] - start[axis]) / 10
    const [from, to] = [canvas[axis], canvas[axis] + canvas[axis + 2]]
    return (
      !(margin - stroke >= 2.5 * blur) &&
      !(start[axis] - margin <= from && end[axis] + margin >= to)
    )
  })
}

export default class SVGPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'blur',
        alias: 'b',
        type: String,
        description: 'Blur radius in pixels',
        defaultValue: 12
      },
      {
        name: 'styleBlur',
        type: Boolean,
        description:
          'Use CSS blur() in a style attribute instead of an SVG filter. Has no effect in Safari',
        defaultValue: false
      },
      {
        name: 'legacyBlur',
        type: Boolean,
        description:
          'Use the SVG filter of earlier versions, without a background',
        defaultValue: false
      },
      {
        name: 'backgroundColor',
        type: String,
        description:
          'Color behind the blurred image, so its borders do not fade out: auto (background of the preview, else Muted), a palette color name or hex. Not used by legacyBlur.',
        defaultValue: 'auto'
      }
    ]
  }
  constructor(options: BlurPluginOptions) {
    super(options)
    const { pluginOptions } = options
    this.options = {
      legacyBlur: false,
      backgroundColor: 'auto',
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

    let background = ''
    // Previews on one page only share the id when their filters are the same
    let filterId = `b${String(blur).replace('.', '-')}`
    let needsFilter = false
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

      if (this.options.styleBlur) {
        group.attr('style', `filter: blur(${cssBlur});`)
      } else if (pixels === undefined) {
        group.attr('filter', `blur(${cssBlur})`)
      } else {
        // Safari ignores blur() on elements inside an SVG
        needsFilter = true
      }

      const { backgroundColor } = this.options
      const auto = !backgroundColor || backgroundColor === 'auto'
      const own = auto ? takeBackground(canvas.node) : undefined
      const bg =
        own ??
        parseColor({
          color: auto ? 'Muted' : backgroundColor,
          palette: metadata.palette,
          backgroundColor: metadata.backgroundColor
        }).toLowerCase()

      // transparent: #rgba with alpha 0 or #rrggbbaa with alpha 00
      const transparent =
        bg === 'transparent' || /^#[0-9a-f]{3}0$|^#[0-9a-f]{6}00$/.test(bg)
      if (!transparent) {
        const [x, y, w, h] = viewBox?.map(Number).every(Number.isFinite)
          ? viewBox
          : [0, 0, '100%', '100%']
        background = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"/>`
      }
    }

    canvas.children().each((child) => child.putIn(group))
    // Behind the blur, not in it: Safari mixes transparent shapes that get
    // blurred with an opaque background in the wrong color space
    if (background) SVG(background).addTo(canvas)
    if (needsFilter) {
      const size = viewBox?.map(Number) ?? [
        0,
        0,
        width,
        Number(canvas.node.getAttribute('height')?.trim().replace(/px$/, ''))
      ]
      let region = ''
      if (mayCutBlur(group as Element, size, Number(blur))) {
        const [x, y, w, h] = size
        const box = [x - w, y - h, 3 * w, 3 * h].map(
          (value) => Math.round(value * 1000) / 1000
        )
        region = box.every(Number.isFinite)
          ? ` filterUnits="userSpaceOnUse" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}"`
          : ' x="-9" y="-9" width="19" height="19"'
        filterId += box.join('_').replace(/[^\w-]/g, '-')
      }
      SVG(
        `<filter id="${filterId}"${region} color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${blur}"/></filter>`
      ).addTo(canvas)
      group.attr('filter', `url(#${filterId})`)
    }

    group.addTo(canvas)

    return Buffer.from(canvas.svg())
  }
}
