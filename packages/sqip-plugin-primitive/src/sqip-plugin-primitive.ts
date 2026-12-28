import { access } from 'fs/promises'
import { constants } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import os from 'os'
import sharp from 'sharp'
import { loadSVG } from 'sqip'

import { execa } from 'execa'
import Debug from 'debug'

import {
  SqipPlugin,
  parseColor,
  SqipPluginOptions,
  PluginOptions,
  SqipCliOptionDefinition,
  SqipImageMetadata
} from 'sqip'

interface PrimitivePluginOptions extends SqipPluginOptions {
  options: PrimitiveOptions
}

interface PrimitiveOptions extends PluginOptions {
  numberOfPrimitives?: number
  mode?: number
  rep?: number
  alpha?: number
  background?: string
  cores?: number
  removeBackgroundElement?: boolean
}

const debug = Debug('sqip-plugin-primitive')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VENDOR_DIR = path.resolve(__dirname, '..', 'primitive-binaries')

let primitiveExecutable = 'primitive'

type LoadedSVG = Awaited<ReturnType<typeof loadSVG>>
type Element = LoadedSVG['svg']

/**
 * Primitive draws in its own scale, with six decimals and up to two groups per
 * shape. Writes plain ellipses and polygons in the units of the image instead.
 */
export function simplifyShapes(
  { svg: canvas, SVG }: LoadedSVG,
  digits: number
) {
  const group = canvas.findOne('g')
  if (!group) return
  const shapes = group.find('ellipse, polygon, rect')
  // Curves and other modes with strokes keep their form
  if (group.find('*:not(g)').length !== shapes.length) return
  const round = (value: number) => Number(value.toFixed(digits))

  for (const shape of shapes) {
    let matrix = shape.matrixify()
    for (
      let parent = shape.parent();
      parent && parent !== canvas;
      parent = parent.parent()
    ) {
      matrix = (parent as Element).matrixify().multiply(matrix)
    }
    const { a, b, c, d, e, f } = matrix
    const map = (x: number, y: number) => [
      round(a * x + c * y + e),
      round(b * x + d * y + f)
    ]
    const get = (name: string) => Number(shape.attr(name) ?? 0)
    const smallest = 10 ** -digits
    const width = (value: number) =>
      Math.max(smallest, round(value * Math.hypot(a, b)))
    const height = (value: number) =>
      Math.max(smallest, round(value * Math.hypot(c, d)))
    const angle = Math.round((Math.atan2(b, a) * 180) / Math.PI)
    const turn = ([cx, cy]: number[]) =>
      angle ? ` transform="rotate(${angle} ${cx} ${cy})"` : ''

    let plain: string
    if (shape.type === 'ellipse') {
      const centre = map(get('cx'), get('cy'))
      const [rx, ry] = [width(get('rx')), height(get('ry'))]
      plain = `<ellipse cx="${centre[0]}" cy="${centre[1]}" rx="${rx}" ry="${ry}"${
        rx === ry ? '' : turn(centre)
      }/>`
    } else if (shape.type === 'rect') {
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(get)
      const centre = map(x + w / 2, y + h / 2)
      const size = [width(w), height(h)]
      const [left, top] = centre.map((value, k) => value - size[k] / 2)
      plain = `<rect x="${left}" y="${top}" width="${size[0]}" height="${size[1]}"${turn(centre)}/>`
    } else {
      const numbers = (
        String(shape.node.getAttribute('points')).match(/[^\s,]+/g) ?? []
      ).map(Number)
      const points = numbers.flatMap((value, i) =>
        i % 2 ? [] : [map(value, numbers[i + 1]).join(',')]
      )
      plain = `<polygon points="${points.join(' ')}"/>`
    }
    const element = SVG(plain)
    for (const name of ['fill', 'fill-opacity']) {
      const value = shape.node.getAttribute(name)
      if (value !== null) element.node.setAttribute(name, value)
    }
    element.insertBefore(group as Element)
  }
  group.remove()
}

export default class PrimitivePlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'numberOfPrimitives',
        alias: 'n',
        type: Number,
        description:
          'The number of primitive shapes to use to build the SQIP SVG',
        defaultValue: 8
      },
      {
        name: 'mode',
        alias: 'm',
        type: Number,
        description:
          'The style of primitives to use: \n0=combo, 1=triangle, 2=rect, 3=ellipse, 4=circle, 5=rotatedrect, 6=beziers, 7=rotatedellipse, 8=polygon',
        defaultValue: 0
      },
      {
        name: 'rep',
        type: Number,
        description:
          'add N extra shapes each iteration with reduced search (mostly good for beziers',
        defaultValue: 0
      },
      {
        name: 'alpha',
        type: Number,
        description:
          'color alpha (use 0 to let the algorithm choose alpha for each shape)',
        defaultValue: 128
      },
      {
        name: 'background',
        type: String,
        description:
          'starting background color. Either the name of a color from the color palette or a 6 digit hex value for solid color and a 8 digit hex value for transparency: ffffff00',
        defaultValue: 'Muted'
      },
      {
        name: 'cores',
        type: Number,
        description: 'number of parallel workers (default uses all cores)',
        defaultValue: 0
      },
      {
        name: 'removeBackgroundElement',
        type: Boolean,
        description:
          'Should we keep the background element created by primitive? Disable this when you combine the primitive plugin with the blur plugin.',
        defaultValue: false
      }
    ]
  }

  constructor(options: PrimitivePluginOptions) {
    super(options)
    const { pluginOptions } = options

    this.options = {
      numberOfPrimitives: 8,
      mode: 0,
      rep: 0,
      alpha: 128,
      background: 'Muted',
      cores: 0,
      removeBackgroundElement: false,
      ...pluginOptions
    }
  }

  public options: PrimitiveOptions

  async apply(
    imageBuffer: Buffer,
    metadata: SqipImageMetadata
  ): Promise<Buffer> {
    if (metadata.type === 'svg') {
      throw new Error(
        'Primitive needs a raster image buffer as input. Check if you run this plugin in the first place.'
      )
    }
    await this.checkForPrimitive()

    const {
      numberOfPrimitives,
      mode,
      rep,
      alpha,
      background: userBg,
      cores,
      removeBackgroundElement
    } = this.options

    const { width, height, palette, backgroundColor } = metadata

    const resolved = parseColor({
      color: userBg || 'Muted',
      palette,
      backgroundColor
    }).toLowerCase()

    // `avg` is understood by primitive itself; a `#` is allowed only in front
    if (
      resolved !== 'avg' &&
      !/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(resolved)
    ) {
      throw new Error(
        `Invalid primitive background "${userBg}": use a palette color name, avg or a 3, 4, 6 or 8 digit hex value`
      )
    }
    let bg = resolved.replace(/^#/, '')
    // Expand #rgb / #rgba shorthand, primitive only understands 6 or 8 digits
    if (bg !== 'avg' && bg.length <= 4) {
      bg = bg.replace(/./g, '$&$&')
    }

    const result = await execa(
      primitiveExecutable,
      [
        '-i',
        '-',
        '-o',
        '-',
        '-n',
        String(numberOfPrimitives),
        '-m',
        String(mode),
        '-s',
        String(Math.max(width, height)),
        '-rep',
        String(rep),
        '-a',
        String(alpha),
        '-bg',
        bg,
        '-j',
        String(cores)
      ],
      {
        input: await sharp(imageBuffer).png().toBuffer()
      }
    )

    const loaded = await loadSVG(result.stdout)
    const canvas = loaded.svg

    const bgRect = canvas.findOne('rect[fill]')

    if (bgRect) {
      if (removeBackgroundElement || (bg.length === 8 && bg.endsWith('00'))) {
        // Remove background rectangle when using full transparent background
        bgRect.remove()
      } else {
        // Optimize Background Rectangle for compression & responsiveness
        bgRect.attr('width', '100%')
        bgRect.attr('height', '100%')
        if (bg.length === 8 && !bg.endsWith('ff')) {
          // primitive drops the requested alpha from the emitted fill
          bgRect.attr(
            'fill-opacity',
            String(Math.round((parseInt(bg.slice(6), 16) / 255) * 1000) / 1000)
          )
        }
      }
    }

    simplifyShapes(loaded, Math.max(width, height) < 200 ? 1 : 0)

    metadata.type = 'svg'
    metadata.mimeType = 'image/svg+xml'

    return Buffer.from(canvas.svg())
  }

  async checkForPrimitive(): Promise<undefined> {
    const platform = os.platform()
    const primitivePath = path.join(
      VENDOR_DIR,
      `primitive-${platform}-${os.arch()}${platform === 'win32' ? '.exe' : ''}`
    )

    try {
      await access(primitivePath, constants.X_OK)
      debug(`Found primitive binary at ${primitivePath}`)
      primitiveExecutable = primitivePath
      return
    } catch {
      // noop
    }

    // Test if primitive is available as global executable
    try {
      if (platform === 'win32') {
        await execa('where', ['primitive'])
      } else {
        await execa('sh', ['-c', 'command -v primitive'])
      }
    } catch {
      throw new Error(
        'Please ensure that Primitive (https://github.com/hashbite/primitive, written in Golang) is installed and globally available.'
      )
    }

    debug(`Found globally available primitive binary`)
    primitiveExecutable = 'primitive'
  }
}
