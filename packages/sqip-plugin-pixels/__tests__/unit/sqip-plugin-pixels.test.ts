import { resolve } from 'path'
import { readFileSync } from 'fs'
import sharp from 'sharp'

import sqipPluginPixels from '../../src/sqip-plugin-pixels.js'

import { load as cheerioLoad } from 'cheerio'
import { SqipImageMetadata, findBackgroundColor, mockedMetadata } from 'sqip'

const pixelMockedMetadata: SqipImageMetadata = {
  ...mockedMetadata,
  type: 'pixel'
}

const FILE_DEMO_BEACH = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'beach.jpg'
)
const FILE_TRANSPARENT = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'transparent-background.png'
)
const fileContent = readFileSync(FILE_DEMO_BEACH)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['pixels']
}

const create = (pluginOptions: Record<string, unknown> = {}) =>
  new sqipPluginPixels({ pluginOptions, options: {}, sqipConfig: mockedConfig })

// Runs the plugin on a 1024 x 640 image unless the metadata says otherwise
const run = async (
  image: Buffer,
  pluginOptions: Record<string, unknown> = {},
  metadataOverrides: Partial<SqipImageMetadata> = {}
) => {
  const metadata = { ...pixelMockedMetadata, ...metadataOverrides }
  const result = await create(pluginOptions).apply(image, metadata)
  const $ = cheerioLoad(result, { xml: true })
  const rects = $('svg > g > rect')
    .get()
    .map(({ attribs: { x, y, width, height, fill } }) => ({
      x: Number(x),
      y: Number(y),
      width: Number(width),
      height: Number(height),
      fill
    }))
  return { metadata, $, rects, transform: $('svg > g').attr('transform') }
}

const solidImage = (r: number, g: number, b: number) =>
  sharp({
    create: { width: 64, height: 40, channels: 3, background: { r, g, b } }
  })
    .png()
    .toBuffer()

// Left half one color, right half another, one image pixel per cell
const splitImage = () =>
  sharp({
    create: { width: 8, height: 5, channels: 3, background: '#ff0000' }
  })
    .composite([
      {
        input: {
          create: {
            width: 4,
            height: 5,
            channels: 3,
            background: '#0000ff'
          }
        },
        left: 4,
        top: 0
      }
    ])
    .png()
    .toBuffer()

describe('sqip-plugin-pixels', () => {
  it('default output', async () => {
    const { $, rects, transform } = await run(fileContent, { merge: false })

    // One svg with 8 * 5 pixel rects
    expect($('svg')).toHaveLength(1)
    expect(rects).toHaveLength(8 * 5)
    expect(transform).toBeUndefined()

    // Outer pixels overgrow the view port
    expect(rects[0]).toMatchObject({
      x: -128,
      y: -128,
      width: 256,
      height: 256
    })
    expect(rects[1]).toMatchObject({ x: 128, y: -128, width: 128, height: 256 })
    expect(rects[39]).toMatchObject({ x: 896, y: 512, width: 256, height: 256 })
  })

  it('custom config', async () => {
    const { rects, transform } = await run(fileContent, {
      pixels: 4,
      merge: false
    })

    expect(rects).toHaveLength(4 * 3)
    // 3 rows of 256 overflow 640 by 128, centered
    expect(transform).toEqual('translate(0, -64)')
    expect(rects[0]).toMatchObject({ width: 512, height: 512 })
    expect(rects[1]).toMatchObject({ width: 256, height: 512 })
  })

  test('cliOptions returns array of option definitions', () => {
    const options = sqipPluginPixels.cliOptions
    expect(options.map((option) => option.name)).toEqual([
      'pixels',
      'cellRatio',
      'merge',
      'backgroundColor'
    ])
    expect(options.map((option) => option.defaultValue)).toEqual([
      8,
      1,
      'true',
      'DETECT'
    ])
  })

  test('throws when input is svg', async () => {
    const svgMetadata: SqipImageMetadata = {
      ...mockedMetadata,
      type: 'svg'
    }
    await expect(create().apply(fileContent, svgMetadata)).rejects.toThrow(
      'raster image'
    )
  })
})

describe('merging', () => {
  test('a uniform image becomes one rect covering the overgrown grid', async () => {
    const { rects } = await run(await solidImage(10, 20, 30))
    expect(rects).toEqual([
      { x: -128, y: -128, width: 1280, height: 896, fill: '#0a141e' }
    ])
  })

  test('neighbours of the same color merge, others stay apart', async () => {
    const { rects } = await run(await splitImage())
    expect(rects).toEqual([
      { x: -128, y: -128, width: 640, height: 896, fill: '#ff0000' },
      { x: 512, y: -128, width: 640, height: 896, fill: '#0000ff' }
    ])
  })

  test('merge false keeps one rect per pixel, also as CLI string', async () => {
    const image = await solidImage(10, 20, 30)
    expect((await run(image, { merge: false })).rects).toHaveLength(8 * 5)
    expect((await run(image, { merge: 'false' })).rects).toHaveLength(8 * 5)
    expect((await run(image, { merge: 'true' })).rects).toHaveLength(1)
  })

  test('merging keeps every pixel of a photo', async () => {
    const single = (await run(fileContent, { merge: false })).rects
    const merged = (await run(fileContent)).rects
    expect(merged.length).toBeLessThanOrEqual(single.length)
    // Every unmerged pixel lies within a merged rect of its color
    for (const cell of single) {
      const cover = merged.filter(
        ({ x, y, width, height }) =>
          cell.x >= x &&
          cell.y >= y &&
          cell.x + cell.width <= x + width &&
          cell.y + cell.height <= y + height
      )
      expect(cover.map(({ fill }) => fill)).toEqual([cell.fill])
    }
  })
})

describe('cellRatio', () => {
  test('wide pixels add rows', async () => {
    const { rects } = await run(fileContent, { cellRatio: 2, merge: false })
    expect(rects).toHaveLength(8 * 10)
    expect(rects[1]).toMatchObject({ x: 128, y: -64, width: 128, height: 128 })
    expect(rects[9]).toMatchObject({ x: 128, y: 64, width: 128, height: 64 })
  })

  test('tall pixels drop rows and the grid is centered', async () => {
    const { rects, transform } = await run(fileContent, {
      cellRatio: 0.5,
      merge: false
    })
    expect(rects).toHaveLength(8 * 3)
    expect(rects[9]).toMatchObject({ x: 128, y: 256, width: 128, height: 256 })
    expect(transform).toEqual('translate(0, -64)')
  })

  test('pixels counts the longer axis also for portrait images', async () => {
    const { rects } = await run(
      fileContent,
      { cellRatio: 2, merge: false },
      { width: 640, height: 1024 }
    )
    // 128 high, 256 wide pixels: 3 columns, 8 rows
    expect(rects).toHaveLength(3 * 8)
    expect(rects[4]).toMatchObject({ x: 256, y: 128, width: 256, height: 128 })
  })

  test('fractional pixel sizes snap to whole pixels without gaps', async () => {
    const { rects } = await run(fileContent, { cellRatio: 3, merge: false })
    // 128 / 3 = 42.67 high pixels: 15 rows
    expect(rects).toHaveLength(8 * 15)
    for (const { x, y, width, height } of rects) {
      expect([x, y, width, height].every(Number.isInteger)).toBe(true)
    }
    const column = rects.filter(({ x }) => x === 128)
    for (let i = 1; i < column.length; i++) {
      expect(column[i].y).toBe(column[i - 1].y + column[i - 1].height)
    }
  })

  test('the short axis keeps at least one pixel on extreme image ratios', async () => {
    const { rects, transform } = await run(
      fileContent,
      { merge: false },
      { width: 4000, height: 10 }
    )
    expect(rects).toHaveLength(8)
    expect(rects[0]).toMatchObject({ y: -500, height: 1500 })
    expect(transform).toEqual('translate(0, -245)')
  })

  test('drops pixels that round to nothing on tiny images', async () => {
    const { rects } = await run(
      fileContent,
      { cellRatio: 8, merge: false },
      { width: 8, height: 8 }
    )
    expect(rects.length).toBeGreaterThan(0)
    expect(rects.every(({ width, height }) => width > 0 && height > 0)).toBe(
      true
    )
  })
})

describe('validation', () => {
  test.each([0, -1, 1.5, NaN, '8'])('rejects pixels %s', (pixels) => {
    expect(() => create({ pixels })).toThrow('pixels option')
  })

  test.each([0, 0.1, 9, Infinity, NaN, '2'])(
    'rejects cellRatio %s',
    (cellRatio) => {
      expect(() => create({ cellRatio })).toThrow('cellRatio option')
    }
  )

  test.each(['yes', 1, null])('rejects merge %s', (merge) => {
    expect(() => create({ merge })).toThrow('merge option')
  })

  test('accepts the limits', () => {
    expect(() => create({ pixels: 1000, cellRatio: 1 / 8 })).not.toThrow()
    expect(() => create({ pixels: 1, cellRatio: 8 })).not.toThrow()
  })

  test('refuses grids above 65536 pixels', async () => {
    // 4 px wide, 0.5 px high pixels: 256 x 1280
    await expect(
      create({ pixels: 300, cellRatio: 8 }).apply(fileContent, {
        ...pixelMockedMetadata
      })
    ).rejects.toThrow('327680 cells (256 x 1280), the limit is 65536')
    // 100 on a 4:3 image stays possible
    const { rects } = await run(
      await solidImage(10, 20, 30),
      { pixels: 100 },
      { width: 400, height: 300 }
    )
    expect(rects).toHaveLength(1)
  })
})

describe('pixels options', () => {
  test('marks result as svg', async () => {
    const { metadata, $ } = await run(fileContent)
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
    expect($('svg').attr('width')).toBe('1024')
    expect($('svg').attr('height')).toBe('640')
  })

  test('draws crisp edges, so scaling shows no lines between pixels', async () => {
    const { $ } = await run(fileContent)
    expect($('svg > g').attr('shape-rendering')).toBe('crispEdges')
  })

  test('uses colors of the image', async () => {
    const { rects } = await run(await solidImage(10, 20, 30), { merge: false })
    expect(rects).toHaveLength(8 * 5)
    for (const { fill } of rects) expect(fill).toBe('#0a141e')
  })

  test('skips transparent pixels and keeps semi-transparent ones', async () => {
    const { rects } = await run(readFileSync(FILE_TRANSPARENT), {
      merge: false
    })
    const fills = rects.map(({ fill }) => fill)

    // The fixture has a fully transparent background
    expect(fills.length).toBeGreaterThan(0)
    expect(fills.length).toBeLessThan(8 * 5)
    expect(fills.some((fill) => fill.startsWith('rgba('))).toBe(true)
    // Opaque pixels are stored as hex colors
    expect(fills.some((fill) => /^#[0-9a-f]{6}$/.test(fill))).toBe(true)
  })

  test('detected background color becomes transparent', async () => {
    const image = await solidImage(10, 20, 30)
    const { rects } = await run(image, {}, { backgroundColor: '#0a141e' })
    expect(rects).toHaveLength(0)
  })

  test('backgroundColor as hex becomes transparent', async () => {
    const image = await solidImage(10, 20, 30)
    expect(
      (await run(image, { backgroundColor: '#0A141E' })).rects
    ).toHaveLength(0)
    expect(
      (await run(image, { backgroundColor: '#ffffff', merge: false })).rects
    ).toHaveLength(8 * 5)
  })

  test('backgroundColor as palette color becomes transparent', async () => {
    // Vibrant of the mocked palette is #040205
    const image = await solidImage(4, 2, 5)
    expect(
      (await run(image, { backgroundColor: 'Vibrant' })).rects
    ).toHaveLength(0)
    expect(
      (await run(image, { backgroundColor: 'Muted', merge: false })).rects
    ).toHaveLength(8 * 5)
  })

  test('detected background color of an RGBA image becomes transparent', async () => {
    const image = await sharp({
      create: {
        width: 8,
        height: 5,
        channels: 4,
        background: { r: 10, g: 20, b: 30, alpha: 0.5 }
      }
    })
      .png()
      .toBuffer()
    const backgroundColor = await findBackgroundColor(image)
    expect(backgroundColor).toBe('#0a141e80')
    expect(
      (await run(image, { backgroundColor: '#ffffff', merge: false })).rects
    ).toHaveLength(8 * 5)
    const { rects } = await run(
      image,
      { backgroundColor: 'DETECT' },
      { backgroundColor }
    )
    expect(rects).toHaveLength(0)
  })

  test('shorthand and 8-digit hex backgroundColor match the same color', async () => {
    const image = await solidImage(255, 255, 255)
    expect((await run(image, { backgroundColor: '#fff' })).rects).toHaveLength(
      0
    )
    expect(
      (await run(image, { backgroundColor: '#ffffffff' })).rects
    ).toHaveLength(0)
  })

  test('throws when pixels is below 1', async () => {
    const image = await solidImage(10, 20, 30)
    await expect(run(image, { pixels: 0 })).rejects.toThrow('pixels')
    await expect(run(image, { pixels: -2 })).rejects.toThrow('pixels')
  })
})
