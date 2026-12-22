import ShapesPlugin from '../../src/sqip-plugin-shapes'
import { SqipImageMetadata, mockedMetadata } from 'sqip'

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['shapes']
}

const rasterMetadata: SqipImageMetadata = {
  ...mockedMetadata,
  type: 'pixel'
}

describe('sqip-plugin-shapes', () => {
  it('has default options', () => {
    const plugin = new ShapesPlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    expect(plugin.options).toMatchObject({
      numberOfShapes: 8,
      shape: 'triangle',
      alpha: 128,
      background: 'Muted',
      seed: 1
    })
  })

  it('returns an svg with a background rect', async () => {
    const plugin = new ShapesPlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...rasterMetadata }
    const result = await plugin.apply(Buffer.from('raster'), metadata)

    expect(result.toString()).toContain('<svg')
    expect(result.toString()).toContain('<rect')
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg')
  })

  it('throws on svg input', async () => {
    const plugin = new ShapesPlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await expect(
      plugin.apply(Buffer.from('<svg/>'), { ...rasterMetadata, type: 'svg' })
    ).rejects.toThrow('raster image buffer')
  })
})
