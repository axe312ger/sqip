import sqipPluginDataUri from '../../src/sqip-plugin-data-uri'

import { mockedMetadata } from 'sqip'

const EXAMPLE_SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="red" stroke="#000" stroke-width="3"/></svg>'
)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['pixels']
}

describe('sqip-plugin-data-uri', () => {
  it('does not touch svg', () => {
    const plugin = new sqipPluginDataUri({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const result = plugin.apply(EXAMPLE_SVG, mockedMetadata)
    expect(result).toBe(EXAMPLE_SVG)
  })
  it('throws on non-svg input', () => {
    const plugin = new sqipPluginDataUri({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    expect(() =>
      plugin.apply(Buffer.from('raster'), { ...mockedMetadata, type: 'pixel' })
    ).toThrow(/SVG/)
  })

  test('accepts an svg of unknown type, like an svg input file', () => {
    const metadata = { ...mockedMetadata, type: 'unknown' }
    new sqipPluginDataUri({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    }).apply(EXAMPLE_SVG, metadata)
    expect(metadata.dataURI).toContain('data:image/svg+xml,')
  })
  it('encodes in mini-svg-data-uri and base64', () => {
    const metadata = { ...mockedMetadata }
    const plugin = new sqipPluginDataUri({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    plugin.apply(EXAMPLE_SVG, metadata)
    expect(metadata).toMatchSnapshot()
  })
})

describe('data uris', () => {
  const run = () => {
    const metadata = { ...mockedMetadata }
    const plugin = new sqipPluginDataUri({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    plugin.apply(EXAMPLE_SVG, metadata)
    return metadata as typeof metadata & {
      dataURI: string
      dataURIBase64: string
    }
  }

  test('base64 data uri decodes to the original svg', () => {
    const { dataURIBase64 } = run()
    const prefix = 'data:image/svg+xml;base64,'
    expect(dataURIBase64.startsWith(prefix)).toBe(true)
    expect(
      Buffer.from(dataURIBase64.slice(prefix.length), 'base64').toString()
    ).toBe(EXAMPLE_SVG.toString())
  })

  test('mini data uri decodes to the original svg', () => {
    const { dataURI } = run()
    const prefix = 'data:image/svg+xml,'
    expect(dataURI.startsWith(prefix)).toBe(true)
    // mini-svg-data-uri swaps double quotes with single quotes and shortens
    // hex colors to color names
    expect(
      decodeURIComponent(dataURI.slice(prefix.length)).replace(/'/g, '"')
    ).toBe(EXAMPLE_SVG.toString().replace('#000', 'black'))
  })

  test('mini data uri is smaller than base64', () => {
    const { dataURI, dataURIBase64 } = run()
    expect(dataURI.length).toBeLessThan(dataURIBase64.length)
  })
})

test('data uris drop the id prefix of the svgo plugin, the content keeps it', () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><symbol id="s1a2b3c__a"/><path id="keep"/><use href="#s1a2b3c__a"/></svg>'
  )
  const metadata = { ...mockedMetadata }
  const result = new sqipPluginDataUri({
    pluginOptions: {},
    options: {},
    sqipConfig: mockedConfig
  }).apply(svg, metadata)
  expect(result).toBe(svg)
  expect(metadata.dataURI).not.toContain('s1a2b3c')
  expect(
    Buffer.from(
      String(metadata.dataURIBase64).split(',')[1],
      'base64'
    ).toString()
  ).toContain('<symbol id="a"/><path id="keep"/><use href="#a"/>')
})

test('encodeQuotes writes quotes that React does not escape', () => {
  const run = (svg: string, pluginOptions = {}) => {
    const metadata = { ...mockedMetadata }
    new sqipPluginDataUri({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    }).apply(Buffer.from(svg), metadata)
    return String(metadata.dataURI)
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#123"/></svg>'
  const encoded = run(svg, { encodeQuotes: true })
  expect(encoded).not.toMatch(/['"]/)
  expect(decodeURIComponent(encoded.replace('data:image/svg+xml,', ''))).toBe(
    svg
  )
  expect(run(svg)).toContain("fill='%23123'")
  // Mixed quotes can't all become the same
  const mixed = `<svg><text font-family="'A B'"/></svg>`
  expect(run(mixed, { encodeQuotes: true })).toBe(run(mixed))
})
