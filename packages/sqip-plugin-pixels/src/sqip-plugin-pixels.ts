import sharp from 'sharp'

import {
  PluginOptions,
  Rect,
  SqipCliOptionDefinition,
  SqipImageMetadata,
  SqipPlugin,
  SqipPluginOptions,
  mergeRects,
  parseColor
} from 'sqip'

interface PixelOptions extends PluginOptions {
  pixels?: number
  cellRatio?: number
  merge?: boolean | string
  backgroundColor?: string
}

interface PixelConfig extends PluginOptions {
  pixels: number
  cellRatio: number
  merge: boolean
  backgroundColor: string
}

interface PixelPluginOptions extends SqipPluginOptions {
  pluginOptions: PixelOptions
}

const MIN_CELL_RATIO = 1 / 8
const MAX_CELL_RATIO = 8
const MAX_CELLS = 65536

const toHex = (value: number) =>
  value.toString(16).toUpperCase().padStart(2, '0')
const round = (value: number) => Number(value.toFixed(3))
// '#rgb', '#rgba', '#rrggbb' or '#rrggbbaa' as numbers [r, g, b, a]
const hexToChannels = (hex: string): number[] => {
  const digits = hex.replace('#', '')
  const full =
    digits.length <= 4 ? [...digits].map((c) => c + c).join('') : digits
  return (full.match(/../g) ?? []).map((pair) => parseInt(pair, 16))
}

export default class PixelsPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'pixels',
        type: Number,
        description: 'The number of pixels (cells) on the longer axis',
        defaultValue: 8
      },
      {
        name: 'cellRatio',
        type: Number,
        description:
          'Width to height ratio of a pixel: 2 for wide, 0.5 for tall pixels (0.125 to 8)',
        defaultValue: 1
      },
      {
        name: 'merge',
        type: String,
        description:
          'Merge neighbouring pixels of the same color into one rect. Pass false to keep one rect per pixel',
        defaultValue: 'true'
      },
      {
        name: 'backgroundColor',
        type: String,
        description:
          'If a pixel has this color, it will be handled as transparent pixel. (Supports hex with alpha and names of palette colors)',
        defaultValue: 'DETECT'
      }
    ]
  }
  public options: PixelConfig

  constructor(options: PixelPluginOptions) {
    super(options)

    const {
      pixels = 8,
      cellRatio = 1,
      merge = true,
      backgroundColor = 'DETECT',
      ...rest
    } = options.pluginOptions

    if (!Number.isInteger(pixels) || pixels < 1) {
      throw new Error(
        `The pixels option must be an integer of at least 1, got ${pixels}`
      )
    }
    if (
      !Number.isFinite(cellRatio) ||
      cellRatio < MIN_CELL_RATIO ||
      cellRatio > MAX_CELL_RATIO
    ) {
      throw new Error(
        `The cellRatio option must be a number from ${MIN_CELL_RATIO} to ${MAX_CELL_RATIO}, got ${cellRatio}`
      )
    }
    // The CLI passes strings
    if (![true, false, 'true', 'false'].includes(merge)) {
      throw new Error(`The merge option must be true or false, got ${merge}`)
    }

    this.options = {
      ...rest,
      pixels,
      cellRatio,
      merge: merge === true || merge === 'true',
      backgroundColor
    }
  }

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type === 'svg') {
      throw new Error(
        'The pixels plugin needs a raster image buffer as input. Check if you run this plugin in the first place.'
      )
    }

    const { pixels, cellRatio, merge, backgroundColor } = this.options
    const { width, height } = metadata

    const bg =
      backgroundColor === 'DETECT'
        ? metadata.backgroundColor
        : parseColor({
            color: backgroundColor,
            palette: metadata.palette,
            backgroundColor: metadata.backgroundColor
          })

    // `pixels` cells span the longer axis, the ratio sets the other side
    const longer = Math.ceil(Math.max(width, height) / pixels)
    const cellWidth = width >= height ? longer : longer * cellRatio
    const cellHeight = width >= height ? longer / cellRatio : longer
    const columns = Math.max(1, Math.ceil(width / cellWidth))
    const rows = Math.max(1, Math.ceil(height / cellHeight))
    if (columns * rows > MAX_CELLS) {
      throw new Error(
        `The pixels plugin would create ${columns * rows} cells (${columns} x ${rows}), the limit is ${MAX_CELLS}. Lower pixels or bring cellRatio closer to 1.`
      )
    }

    // Turn non-transparent pixels with detected background color into actually transparent pixels
    const { data: bgData, info: bgInfo } = await sharp(imageBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })

    const [bgRed, bgGreen, bgBlue, bgAlpha = 255] = hexToChannels(bg)
    for (let i = 0; i < bgData.length; i += 4) {
      if (
        bgData[i] === bgRed &&
        bgData[i + 1] === bgGreen &&
        bgData[i + 2] === bgBlue &&
        bgData[i + 3] === bgAlpha
      ) {
        bgData[i + 3] = 0
      }
    }

    // Fill samples the whole image: no crop when the grid ratio differs
    const { data } = await sharp(bgData, {
      raw: { width: bgInfo.width, height: bgInfo.height, channels: 4 }
    })
      .resize(columns, rows, { fit: 'fill' })
      .raw()
      .toBuffer({ resolveWithObject: true })

    // Whole-pixel edges, so fractional cell sizes render without seams.
    // Outer cells overgrow the view port to support better blurring.
    const edge = (index: number, size: number) => Math.round(index * size)

    const cells: Rect[] = []
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const i = (row * columns + column) * 4
        const alpha = Number((data[i + 3] / 255).toFixed(2))
        if (alpha === 0) continue
        const [r, g, b] = data.subarray(i, i + 3)
        const left = edge(column === 0 ? -1 : column, cellWidth)
        const right = edge(
          column === columns - 1 ? columns + 1 : column + 1,
          cellWidth
        )
        const top = edge(row === 0 ? -1 : row, cellHeight)
        const bottom = edge(row === rows - 1 ? rows + 1 : row + 1, cellHeight)
        // Pixels smaller than one unit round to nothing and would block merging
        if (right === left || bottom === top) continue
        cells.push({
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
          // Only use alpha when relevant
          fill:
            alpha < 1
              ? `rgba(${r},${g},${b},${alpha})`
              : `#${toHex(r)}${toHex(g)}${toHex(b)}`.toLowerCase()
        })
      }
    }

    const rects = merge ? mergeRects(cells) : cells

    // Center the grid on the image
    const overflowHorizontal = round((edge(columns, cellWidth) - width) / 2)
    const overflowVertical = round((edge(rows, cellHeight) - height) / 2)
    const transform =
      overflowHorizontal || overflowVertical
        ? ` transform="translate(${-overflowHorizontal}, ${-overflowVertical})"`
        : ''

    const body = rects
      .map(
        ({ x, y, width, height, fill }) =>
          `<rect width="${width}" height="${height}" x="${x}" y="${y}" fill="${fill}"/>`
      )
      .join('')

    metadata.type = 'svg'
    metadata.mimeType = 'image/svg+xml'

    // crispEdges avoids hairlines between the rects when the preview is scaled
    return Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g shape-rendering="crispEdges"${transform}>${body}</g></svg>`
    )
  }
}
