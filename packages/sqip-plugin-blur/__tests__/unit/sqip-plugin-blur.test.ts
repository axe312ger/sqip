import { mockedMetadata } from 'sqip'
import SvgPlugin from '../../src/sqip-plugin-blur'

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['blur']
}

const sampleWithGroup = Buffer.from(
  '<svg viewBox="0 0 1024 768"><rect fill="#bada55"/><g><path fill="#C0FFEE" d="M51.5 17.5l4 18 15 1z"/></g></svg>'
)
const sampleWithoutGroup = Buffer.from(
  '<svg viewBox="0 0 1024 768"><rect fill="#bada55"/><polygon points="0,100 50,25 50,75 100,0" /></svg>'
)

describe('applies blur filter', () => {
  test('do nothing when no blur is given', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { blur: 0 }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })
  test('svg with group and blur', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { blur: 5 }
    })
    const result = await svgPlugin.apply(sampleWithGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })
  test('svg without group and blur', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { blur: 5 }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })

  test('default configuration', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: {}
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })

  test('legacy blur', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { legacyBlur: true }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })
  test('legacy blur with custom deviation', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: {
        legacyBlur: true,
        blur: 24
      }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })

  test('background fix for css blur - from palette', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { backgroundColor: 'DarkMuted' }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })
  test('background fix for css blur - hardcoded', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { backgroundColor: '#fff' }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })
  test('skips background fix for css blur when background is 100% transparent', async () => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions: { backgroundColor: '#FFFFFF00' }
    })
    const result = await svgPlugin.apply(sampleWithoutGroup, mockedMetadata)
    expect(result.toString()).toMatchSnapshot()
  })

  test('cliOptions returns array of option definitions', () => {
    expect(Array.isArray(SvgPlugin.cliOptions)).toBe(true)
    expect(SvgPlugin.cliOptions.length).toBeGreaterThan(0)
  })
})

describe('blur options', () => {
  const applyBlur = async (
    pluginOptions: Record<string, unknown>,
    svg = sampleWithoutGroup
  ) => {
    const svgPlugin = new SvgPlugin({
      options: {},
      sqipConfig: mockedConfig,
      pluginOptions
    })
    const result = await svgPlugin.apply(svg, mockedMetadata)
    return result.toString()
  }

  test('uses filter attribute by default', async () => {
    const result = await applyBlur({})
    expect(result).toContain('<g filter="blur(12px)">')
    expect(result).not.toContain('style=')
  })

  test('scales the blur to the viewBox', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 75 50"><rect width="9" height="9"/></svg>'
    )
    expect(await applyBlur({ blur: 12 }, svg)).toContain('filter="blur(3px)"')
    expect(await applyBlur({ blur: 12, legacyBlur: true }, svg)).toContain(
      'stdDeviation="3"'
    )
    // CSS lengths are used as they are
    expect(await applyBlur({ blur: '1rem' }, svg)).toContain('blur(1rem)')
  })

  test('styleBlur uses style attribute instead of filter attribute', async () => {
    const result = await applyBlur({ styleBlur: true })
    expect(result).toContain('<g style="filter: blur(12px);">')
    expect(result).not.toContain('filter="')
  })

  test('accepts css length as blur value', async () => {
    const result = await applyBlur({ blur: '1rem' })
    expect(result).toContain('<g filter="blur(1rem)">')
  })

  test('falls back to muted color when background color is disabled', async () => {
    const result = await applyBlur({ backgroundColor: '' })
    expect(result).toContain(`fill="${mockedMetadata.palette.Muted?.hex}"`)
  })

  test('legacy blur does not add the background fix', async () => {
    const result = await applyBlur({ legacyBlur: true })
    expect(result).toContain('feGaussianBlur')
    expect(result).toContain('<g filter="url(#b)">')
    expect(result).not.toContain('width="200%"')
  })

  test('keeps all original elements within the blurred group', async () => {
    const { load } = await import('cheerio')
    const $ = load(await applyBlur({}), { xml: true })
    expect($('svg > g')).toHaveLength(1)
    expect($('svg > g > rect[fill="#bada55"]')).toHaveLength(1)
    expect($('svg > g > polygon')).toHaveLength(1)
    expect($('svg > polygon')).toHaveLength(0)
  })
})
