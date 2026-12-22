import { resolve } from 'path'
import { isBlurhashValid } from 'blurhash'
import sharp from 'sharp'
import { readFileSync } from 'fs'

import sqipPluginBlurhash from '../../src/sqip-plugin-blurhash'

import { SqipImageMetadata, mockedMetadata } from 'sqip'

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

describe('sqip-plugin-blurhash', () => {
  it('default output', async () => {
    const plugin = new sqipPluginBlurhash({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const blurhashMockedMetadata: SqipImageMetadata = {
      ...mockedMetadata,
      height: 32,
      width: 32,
      type: 'pixel'
    }
    const result = await plugin.apply(fileContent, blurhashMockedMetadata)

    expect(blurhashMockedMetadata.blurhash).toMatchSnapshot()
    expect(blurhashMockedMetadata.dataURIBase64).toMatchSnapshot()
    expect(result.length).toBe(345)
  })

  it('custom config', async () => {
    const plugin = new sqipPluginBlurhash({
      pluginOptions: { width: 5 },
      options: {},
      sqipConfig: mockedConfig
    })
    const blurhashMockedMetadata: SqipImageMetadata = {
      ...mockedMetadata,
      height: 32,
      width: 32,
      type: 'pixel'
    }
    const result = await plugin.apply(fileContent, blurhashMockedMetadata)

    expect(blurhashMockedMetadata.blurhash).toMatchSnapshot()
    expect(blurhashMockedMetadata.dataURIBase64).toMatchSnapshot()
    expect(result.length).toBe(464)
  })

  test('cliOptions returns array of option definitions', () => {
    expect(Array.isArray(sqipPluginBlurhash.cliOptions)).toBe(true)
    expect(sqipPluginBlurhash.cliOptions.length).toBeGreaterThan(0)
  })

  test('throws when input is svg', async () => {
    const plugin = new sqipPluginBlurhash({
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

describe('blurhash options', () => {
  const run = async (
    pluginOptions: Record<string, number>,
    size = { width: 32, height: 32 }
  ) => {
    const plugin = new sqipPluginBlurhash({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata: SqipImageMetadata = {
      ...mockedMetadata,
      ...size,
      type: 'pixel'
    }
    const result = await plugin.apply(fileContent, metadata)
    return { result, metadata, hash: metadata.blurhash as string }
  }

  // A blurhash has 4 characters for size and average color, plus 2 for every
  // further component.
  const hashLength = (x: number, y: number) => 4 + 2 * x * y

  test('creates a valid blurhash and a jpg preview', async () => {
    const { result, metadata, hash } = await run({})

    expect(isBlurhashValid(hash).result).toBe(true)
    expect(metadata.type).toBe('pixel')
    expect(metadata.mimeType).toBe('image/jpeg')
    expect((await sharp(result).metadata()).format).toBe('jpeg')
    expect(metadata.dataURIBase64).toBe(
      `data:image/jpeg;base64,${result.toString('base64')}`
    )
  })

  test('uses 4 horizontal components and keeps aspect ratio by default', async () => {
    expect((await run({})).hash).toHaveLength(hashLength(4, 4))
    expect((await run({}, { width: 64, height: 32 })).hash).toHaveLength(
      hashLength(4, 2)
    )
  })

  test('width and height set the number of components', async () => {
    const { hash } = await run({ width: 3, height: 2 })
    expect(hash).toHaveLength(hashLength(3, 2))
    expect(isBlurhashValid(hash).result).toBe(true)
  })

  test('limits components to 9', async () => {
    const { hash } = await run({ width: 20, height: 20 })
    expect(hash).toHaveLength(hashLength(9, 9))
    expect(isBlurhashValid(hash).result).toBe(true)
  })

  test('preview keeps the aspect ratio of the image', async () => {
    const { result } = await run({}, { width: 64, height: 32 })
    const { width, height } = await sharp(result).metadata()
    expect(width).toBe(32)
    expect(height).toBe(16)
  })

  test('resize options change the image the hash is calculated from', async () => {
    const small = await run({ resizeWidth: 4, resizeHeight: 4 })
    const large = await run({ resizeWidth: 64 })
    expect(isBlurhashValid(small.hash).result).toBe(true)
    expect(isBlurhashValid(large.hash).result).toBe(true)
    expect(small.hash).not.toBe(large.hash)
  })
})
