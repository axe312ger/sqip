import { resolve } from 'path'
import { readFileSync } from 'fs'
import sharp from 'sharp'

import sqipPluginPixels from '../../src/sqip-plugin-pixels'

import { load as cheerioLoad } from 'cheerio'
import { SqipImageMetadata, mockedMetadata } from 'sqip'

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
const fileContent = readFileSync(FILE_DEMO_BEACH)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['pixels']
}

describe('sqip-plugin-pixels', () => {
  it('default output', async () => {
    const plugin = new sqipPluginPixels({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...pixelMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)

    const $ = cheerioLoad(result, { xml: true })

    // Should be one svg with 8 * 5 pixel rects
    expect($('svg')).toHaveLength(1)
    const $rects = $('svg > g >rect')
    expect($rects).toHaveLength(8 * 5)

    const $group = $('svg > g')
    expect($group[0].attribs.transform).toBeUndefined()

    const firstRect = $rects.get(0)
    if (!firstRect) {
      throw new Error('error parsing pixels result. no rect found.')
    }
    expect(firstRect.attribs.width).toEqual('256')
    expect(firstRect.attribs.height).toEqual('256')

    const secondRect = $rects.get(1)
    if (!secondRect) {
      throw new Error('error parsing pixels result. no rect found.')
    }
    expect(secondRect.attribs.width).toEqual('128')
    expect(secondRect.attribs.height).toEqual('256')
  })

  it('custom config', async () => {
    const plugin = new sqipPluginPixels({
      pluginOptions: { pixels: 4 },
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...pixelMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)

    const $ = cheerioLoad(result, { xml: true })

    expect($('svg')).toHaveLength(1)
    const $rects = $('svg > g > rect')
    expect($rects).toHaveLength(4 * 3)

    const $group = $('svg > g')
    expect($group[0].attribs.transform).toEqual('translate(-0.000, -64.000)')

    const firstRect = $rects.get(0)
    if (!firstRect) {
      throw new Error('error parsing pixels result. no rect found.')
    }
    expect(firstRect.attribs.width).toEqual('512')
    expect(firstRect.attribs.height).toEqual('512')

    const secondRect = $rects.get(1)
    if (!secondRect) {
      throw new Error('error parsing pixels result. no rect found.')
    }
    expect(secondRect.attribs.width).toEqual('256')
    expect(secondRect.attribs.height).toEqual('512')
  })

  // @todo test transparent pixel creation with new logo fixture

  test('cliOptions returns array of option definitions', () => {
    expect(Array.isArray(sqipPluginPixels.cliOptions)).toBe(true)
    expect(sqipPluginPixels.cliOptions.length).toBeGreaterThan(0)
  })

  test('throws when input is svg', async () => {
    const plugin = new sqipPluginPixels({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const svgMetadata: SqipImageMetadata = {
      ...mockedMetadata,
      type: 'svg'
    }
    await expect(plugin.apply(fileContent, svgMetadata)).rejects.toThrow(
      'raster image'
    )
  })
})

describe('pixels options', () => {
  const FILE_TRANSPARENT = resolve(
    __dirname,
    '../../../..',
    '__tests__',
    'fixtures',
    'transparent-background.png'
  )

  const run = async (
    image: Buffer,
    pluginOptions: Record<string, unknown> = {},
    metadataOverrides: Partial<SqipImageMetadata> = {}
  ) => {
    const plugin = new sqipPluginPixels({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...pixelMockedMetadata, ...metadataOverrides }
    const result = await plugin.apply(image, metadata)
    const $ = cheerioLoad(result, { xml: true })
    return { metadata, $, $rects: $('svg > g > rect') }
  }

  const solidImage = (r: number, g: number, b: number) =>
    sharp({
      create: { width: 64, height: 40, channels: 3, background: { r, g, b } }
    })
      .png()
      .toBuffer()

  test('marks result as svg', async () => {
    const { metadata, $ } = await run(fileContent)
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
    expect($('svg').attr('width')).toBe('1024')
    expect($('svg').attr('height')).toBe('640')
  })

  test('uses colors of the image', async () => {
    const { $rects } = await run(await solidImage(10, 20, 30))
    expect($rects).toHaveLength(8 * 5)
    $rects.each((_i, rect) => {
      expect(rect.attribs.fill).toBe('#0a141e')
    })
  })

  test('skips transparent pixels and keeps semi-transparent ones', async () => {
    const { $rects } = await run(readFileSync(FILE_TRANSPARENT))
    const fills = $rects.map((_i, rect) => rect.attribs.fill).get()

    // The fixture has a fully transparent background
    expect(fills.length).toBeGreaterThan(0)
    expect(fills.length).toBeLessThan(8 * 5)
    expect(fills.some((fill) => fill.startsWith('rgba('))).toBe(true)
    // Opaque pixels are stored as hex colors
    expect(fills.some((fill) => /^#[0-9a-f]{6}$/.test(fill))).toBe(true)
  })

  test('detected background color becomes transparent', async () => {
    const image = await solidImage(10, 20, 30)
    const { $rects } = await run(image, {}, { backgroundColor: '#0a141e' })
    expect($rects).toHaveLength(0)
  })

  test('backgroundColor as hex becomes transparent', async () => {
    const image = await solidImage(10, 20, 30)
    expect(
      (await run(image, { backgroundColor: '#0A141E' })).$rects
    ).toHaveLength(0)
    expect(
      (await run(image, { backgroundColor: '#ffffff' })).$rects
    ).toHaveLength(8 * 5)
  })

  test('backgroundColor as palette color becomes transparent', async () => {
    // Vibrant of the mocked palette is #040205
    const image = await solidImage(4, 2, 5)
    expect(
      (await run(image, { backgroundColor: 'Vibrant' })).$rects
    ).toHaveLength(0)
    expect(
      (await run(image, { backgroundColor: 'Muted' })).$rects
    ).toHaveLength(8 * 5)
  })
})
