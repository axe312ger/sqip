import { resolve } from 'path'
import { readFileSync } from 'fs'
import sharp from 'sharp'
import { load as cheerioLoad } from 'cheerio'
import {
  SqipImageMetadata,
  SqipResult,
  loadShape,
  mockedMetadata,
  sqip
} from 'sqip'

import ShapesPlugin from '../../src/sqip-plugin-shapes.js'

const FILE_BEACH = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'beach.jpg'
)
const fileContent = readFileSync(FILE_BEACH)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['shapes']
}

const HEART =
  'M.5 .25C.5 .1 .3 0 .2 0 .1 0 0 .1 0 .3 0 .6 .3 .8 .5 1 .7 .8 1 .6 1 .3 1 .1 .9 0 .8 0 .7 0 .5 .1 .5 .25z'

let metadata: SqipImageMetadata

beforeAll(async () => {
  const { width = 0, height = 0 } = await sharp(fileContent).metadata()
  const scale = 300 / width
  metadata = {
    ...mockedMetadata,
    type: 'pixel',
    width: 300,
    height: Math.round(height * scale)
  }
})

function plugin(pluginOptions: Record<string, unknown> = {}) {
  return new ShapesPlugin({
    pluginOptions,
    options: {},
    sqipConfig: mockedConfig
  })
}

async function run(pluginOptions: Record<string, unknown> = {}) {
  const meta = { ...metadata }
  const buffer = await plugin({ quality: 'fast', ...pluginOptions }).apply(
    fileContent,
    meta
  )
  return { buffer, meta, $: cheerioLoad(buffer, { xml: true }) }
}

async function rgb(input: Buffer, width: number, height: number) {
  return sharp(input)
    .flatten({ background: '#fff' })
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer()
}

describe('sqip-plugin-shapes options', () => {
  it('has default options', () => {
    expect(plugin().options).toMatchObject({
      numberOfShapes: 8,
      shape: 'combo',
      path: '',
      alpha: 0,
      background: 'auto',
      quality: 'balanced',
      seed: 1
    })
  })

  it('exposes every option on the cli', () => {
    expect(ShapesPlugin.cliOptions.map((option) => option.name)).toEqual([
      'numberOfShapes',
      'shape',
      'path',
      'keepProportions',
      'alpha',
      'background',
      'quality',
      'seed',
      'compact'
    ])
  })

  it.each([
    [{ numberOfShapes: 0 }, 'numberOfShapes must be a positive integer'],
    [{ numberOfShapes: 1.5 }, 'numberOfShapes must be a positive integer'],
    [{ numberOfShapes: NaN }, 'numberOfShapes must be a positive integer'],
    [{ shape: 'hexagon' }, 'Unknown shape "hexagon"'],
    [{ alpha: 256 }, 'alpha must be an integer'],
    [{ alpha: -1 }, 'alpha must be an integer'],
    [{ quality: 'ultra' }, 'Unknown quality "ultra"'],
    [{ seed: 0.5 }, 'seed must be an integer'],
    [{ seed: -1 }, 'seed must be an integer from 0 to 4294967295'],
    [{ seed: 0x100000000 }, 'seed must be an integer from 0 to 4294967295'],
    [{ path: 42 }, 'path must be a string'],
    [{ shape: 'custom', path: 42 }, 'path must be a string'],
    [{ shape: 'custom' }, 'needs a path option'],
    [{ shape: 'custom', path: '  ' }, 'needs a path option']
  ])('rejects %j', (options, message) => {
    expect(() => plugin(options)).toThrow(message)
  })

  it.each([0, 0x80000000, 0xffffffff])('accepts seed %i', (seed) => {
    expect(plugin({ seed }).options.seed).toBe(seed)
  })

  it.each([
    ['M0 0 L1 x', 'nor valid path data'],
    ['L1 1', 'nor valid path data'],
    ['M0 0 1 1z', 'encloses no area'],
    ['M0 0C1', 'missing numbers'],
    ['M0 0a1 1 0 2 1 1 1z', 'arc flags']
  ])('rejects the custom path %s', async (path, message) => {
    await expect(run({ shape: 'custom', path })).rejects.toThrow(message)
  })

  it('falls back to the detected background without a palette', async () => {
    const buffer = await plugin({ background: 'Muted' }).apply(fileContent, {
      ...metadata,
      palette: {} as SqipImageMetadata['palette'],
      backgroundColor: '#ffffffff'
    })
    expect(buffer.toString()).toContain('fill="#fff"')
  })

  it('rejects unknown background colours', async () => {
    await expect(run({ background: 'Fancy' })).rejects.toThrow(
      'Unsupported background color "Fancy"'
    )
  })
})

describe('custom shape geometry', () => {
  it('maps files with transforms and basic shapes to the unit box', async () => {
    const { elements } = await loadShape(
      '<svg><g transform="translate(100 50) scale(2)"><rect width="10" height="10"/><circle cx="15" cy="5" r="5"/></g></svg>'
    )
    const [rect, circle] = elements.map(({ rings }) => rings[0])
    rect.forEach((v, k) =>
      expect(v).toBeCloseTo([0, 0, 0.5, 0, 0.5, 1, 0, 1][k], 6)
    )
    const xs = circle.filter((_, k) => !(k % 2))
    expect(Math.min(...xs)).toBeCloseTo(0.5, 2)
    expect(Math.max(...xs)).toBeCloseTo(1, 2)
  })
})

describe('sqip-plugin-shapes output', () => {
  it('produces a combo svg with default options', async () => {
    const meta = { ...metadata }
    const buffer = await plugin().apply(fileContent, meta)
    const $ = cheerioLoad(buffer, { xml: true })
    const $svg = $('svg')
    expect($svg).toHaveLength(1)
    expect($svg.attr('width')).toBe(String(metadata.width))
    expect($svg.attr('height')).toBe(String(metadata.height))
    expect($svg.attr('viewBox')).toMatch(/^0 0 64 \d+$/)
    // background rect first, then up to 8 shapes
    expect($('svg > :first-child').is('rect[width="64"]')).toBe(true)
    expect($('path, ellipse, rect').length - 1).toBeGreaterThan(4)
    expect($('path, ellipse, rect').length - 1).toBeLessThanOrEqual(8)
    expect(buffer.toString()).not.toMatch(/\d\.\d{4}/)
    expect(meta.type).toBe('svg')
    expect(meta.mimeType).toBe('image/svg+xml')
  })

  it.each([
    ['triangle', 'path', /^M(-?\d+ ){5}-?\d+z$/],
    ['polygon', 'path', /^M(-?\d+ ){7}-?\d+z$/],
    ['rect', 'rect, path', null],
    ['ellipse', 'ellipse', null],
    ['rotatedellipse', 'ellipse', null]
  ])('draws %s shapes', async (shape, selector, pathData) => {
    const { $ } = await run({ shape, numberOfShapes: 6 })
    const shapes = $(selector).filter((_, el) => $(el).parent().is('g, svg'))
    // minus the background rect for rects
    const count = shapes.length - (selector.includes('rect') ? 1 : 0)
    expect(count).toBeGreaterThan(2)
    expect(count).toBeLessThanOrEqual(6)
    expect($('use')).toHaveLength(0)
    if (pathData) {
      $('path').each((_, el) => {
        expect($(el).attr('d')).toMatch(pathData)
      })
    }
    if (shape === 'ellipse') {
      expect($('ellipse[transform]')).toHaveLength(0)
    }
  })

  it.each(['fast', 'balanced'] as const)(
    'keepProportions never stretches a custom shape (%s)',
    async (quality) => {
      const boxes = async (keepProportions: boolean) => {
        const { $ } = await run({
          shape: 'custom',
          path: 'M0 0H60V20H0Z',
          quality,
          keepProportions
        })
        return $('use')
          .get()
          .map(({ attribs }) => [Number(attribs.width), Number(attribs.height)])
      }
      const kept = await boxes(true)
      expect(kept.length).toBeGreaterThan(3)
      for (const [width, height] of kept) {
        // Sizes are rounded to tenths of half the side
        expect(Math.abs(width - 3 * height)).toBeLessThan(0.5)
      }
      expect(
        (await boxes(false)).some(([w, h]) => Math.abs(w - 3 * h) > 2)
      ).toBe(true)
    }
  )

  it('draws a custom path once and reuses it', async () => {
    const { $, buffer } = await run({
      shape: 'custom',
      path: HEART,
      numberOfShapes: 5
    })
    expect($('defs > symbol > path').attr('d')).toBe(HEART)
    expect(buffer.toString()).not.toContain('vector-effect')
    expect($('use').length).toBeGreaterThan(2)
    $('use').each((_, el) => {
      expect($(el).attr('href')).toBe(`#${$('symbol').attr('id')}`)
      expect($(el).attr('transform') ?? '').toMatch(
        /^(rotate\(-?\d+ -?\d+ -?\d+\))?$/
      )
    })
    // renders
    const { width, height } = await sharp(buffer).metadata()
    expect(width).toBe(metadata.width)
    expect(height).toBe(metadata.height)
  })

  it('shares a fixed alpha on a group', async () => {
    const { $ } = await run({ alpha: 128 })
    expect($('svg > g').attr('fill-opacity')).toBe('.502')
    expect($('[fill-opacity]')).toHaveLength(1)
  })

  it('compact only draws opaque ellipses in short colors, with less text', async () => {
    const { $ } = await run({ compact: true })
    const shapes = $('svg > :not(rect)').toArray()
    expect(shapes.length).toBeGreaterThan(2)
    for (const { name, attribs } of shapes) {
      expect(name).toBe('ellipse')
      expect(attribs.fill).toMatch(/^#[0-9a-f]{3}$/)
      expect(attribs['fill-opacity']).toBeUndefined()
    }
    const size = async (options: object) => {
      const result = (await sqip({
        input: FILE_BEACH,
        silent: true,
        plugins: [{ name: 'shapes', options }, 'svgo']
      })) as SqipResult
      return result.content.length
    }
    expect(await size({ compact: true })).toBeLessThan(await size({}))
    // Given options win
    const triangles = await run({
      compact: true,
      shape: 'triangle',
      alpha: 128
    })
    expect(triangles.$('path').length).toBeGreaterThan(0)
    expect(triangles.$('ellipse')).toHaveLength(0)
    expect(triangles.$('svg > g').attr('fill-opacity')).toBe('.502')
  })

  it('uses palette colours and transparent hex backgrounds', async () => {
    const muted = await run({ shape: 'triangle', background: 'Muted' })
    expect(muted.$('svg > rect').attr('fill')).toBe(
      mockedMetadata.palette.Muted?.hex.toLowerCase()
    )
    const none = await run({ shape: 'triangle', background: '#ffffff00' })
    expect(none.$('rect')).toHaveLength(0)
    const white = await run({ shape: 'triangle', background: '#fff' })
    expect(white.$('svg > rect').attr('fill')).toBe('#fff')
  })

  it('is deterministic per seed', async () => {
    const a = await run({ seed: 7 })
    const b = await run({ seed: 7 })
    const c = await run({ seed: 8 })
    expect(a.buffer.equals(b.buffer)).toBe(true)
    expect(a.buffer.equals(c.buffer)).toBe(false)
  })

  it('gets closer to the source with more shapes', async () => {
    const width = 96
    const height = Math.round((width * metadata.height) / metadata.width)
    const source = await rgb(fileContent, width, height)
    const errors: number[] = []
    for (const numberOfShapes of [1, 4, 16]) {
      const { buffer } = await run({ numberOfShapes })
      const render = await rgb(buffer, width, height)
      let sum = 0
      for (let i = 0; i < source.length; i++) {
        sum += (source[i] - render[i]) ** 2
      }
      errors.push(Math.sqrt(sum / source.length))
    }
    expect(errors[0]).toBeGreaterThan(errors[1])
    expect(errors[1]).toBeGreaterThan(errors[2])
  })

  it('throws on svg input', async () => {
    await expect(
      plugin().apply(Buffer.from('<svg/>'), { ...metadata, type: 'svg' })
    ).rejects.toThrow('raster image buffer')
  })
})
