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
    expect(result).toMatch(/<g filter="url\(#b12[\w-]*\)">/)
    expect(result).not.toContain('style=')
  })

  describe('automatic background', () => {
    const preview = (rect: string) =>
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 75 50">${rect}<circle r="5" fill="#00f"/></svg>`
      )
    const rects = (svg: string) =>
      [...svg.matchAll(/<rect [^>]*fill="([^"]+)"/g)].map(([, fill]) => fill)

    test.each([
      '<rect width="75" height="50" fill="#abc"/>',
      '<rect width="100%" height="100%" fill="#abc"/>',
      '<rect x="-2" y="0" width="80" height="50" fill="#abc"/>'
    ])('reuses the background of the preview once: %s', async (rect) => {
      expect(rects(await applyBlur({}, preview(rect)))).toEqual(['#abc'])
    })

    test.each([
      '<rect width="74" height="50" fill="#abc"/>',
      '<rect x="1" width="75" height="50" fill="#abc"/>',
      '<rect x="-10" width="75" height="50" fill="#abc"/>',
      '<rect width="75" height="50" fill="#abc" fill-opacity=".5"/>',
      '<rect width="75" height="50" fill="#abcd"/>'
    ])('keeps anything else and uses Muted: %s', async (rect) => {
      const fills = rects(await applyBlur({}, preview(rect)))
      expect(fills).toHaveLength(2)
      expect(fills[0]).toBe(mockedMetadata.palette.Muted?.hex.toLowerCase())
    })

    test('a given color wins and leaves the preview alone', async () => {
      const svg = preview('<rect width="75" height="50" fill="#abc"/>')
      expect(rects(await applyBlur({ backgroundColor: '#f00' }, svg))).toEqual([
        '#f00',
        '#abc'
      ])
    })
  })

  test('draws the background behind the blur, the filter comes before its use', async () => {
    const result = await applyBlur(
      {},
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 75 50"><rect width="75" height="50" fill="#abc"/><circle r="50" fill="#00f"/></svg>'
      )
    )
    // Safari ignores blur() and mixes transparent colors wrongly inside of it
    expect(result).toMatch(
      /<rect [^>]*fill="#abc"[^>]*\/?>(<\/rect>)?<filter id="b3" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3"/
    )
    expect(result).toMatch(/<\/filter><g filter="url\(#b3\)"><circle/)
  })

  test.each([
    ['small shapes would be cut off', '<circle r="5" cx="30" cy="20"/>', true],
    [
      'the cut is outside',
      '<rect width="80" height="60" x="-9" y="-9"/>',
      false
    ],
    [
      'ellipses are not as high as wide',
      '<ellipse rx="30" ry="2" cx="37" cy="25"/>',
      true
    ],
    [
      'only the use of a large symbol counts',
      '<defs><symbol id="s" viewBox="0 0 512 512"><path d="M0 0L512 0L256 512z"/></symbol></defs><use href="#s" x="30" y="20" width="9" height="9"/>',
      true
    ],
    [
      'strokes count',
      '<rect x="20" y="10" width="40" height="30" stroke="#123" stroke-width="20"/>',
      true
    ],
    [
      'a nested svg has its own size',
      '<svg x="30" y="20" width="9" height="9" viewBox="0 0 900 900"><rect width="900" height="900"/></svg>',
      true
    ],
    ['too little inside', '<rect width="60" height="40"/>', true]
  ])('filter region, %s', async (_, shape, wide) => {
    const result = await applyBlur(
      {},
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 75 50">${shape}</svg>`
      )
    )
    expect(result.includes('filterUnits="userSpaceOnUse"')).toBe(wide)
    // Another region needs another id, previews can be on one page
    expect(result.includes('<filter id="b3"')).toBe(!wide)
  })

  test('survives more shapes than a function takes arguments', async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200">${'<rect width="9" height="9"/>'.repeat(45_000)}</svg>`
    expect(await applyBlur({}, Buffer.from(svg))).toContain('<feGaussianBlur')
  }, 60_000)

  test('scales the blur to the viewBox', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 75 50"><rect width="9" height="9"/></svg>'
    )
    expect(await applyBlur({ blur: 12 }, svg)).toContain('stdDeviation="3"')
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

describe('blur edge cases', () => {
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

  test('cli blur option accepts css lengths, so it must be a String type', () => {
    const blurOption = SvgPlugin.cliOptions.find(
      (o: { name: string }) => o.name === 'blur'
    )
    expect(blurOption?.type).toBe(String)
  })

  test.each([
    [
      'malformed viewBox',
      '<svg width="300" viewBox="0 0"><rect width="9" height="9"/></svg>'
    ],
    [
      'viewBox with non-finite width',
      '<svg width="300" viewBox="0 0 Infinity 50"><rect width="9" height="9"/></svg>'
    ],
    [
      'viewBox with zero width',
      '<svg width="300" viewBox="0 0 0 50"><rect width="9" height="9"/></svg>'
    ]
  ])('viewBox scale stays finite for %s', async (_, svg) => {
    const result = await applyBlur({ blur: 12 }, Buffer.from(svg))
    expect(result).toContain('stdDeviation="12"')
    expect(result).not.toMatch(/blur\((NaN|Infinity)/)
  })

  test('blur undefined in plugin options falls back to the default', async () => {
    const result = await applyBlur({ blur: undefined })
    expect(result).toMatch(/<g filter="url\(#b12[\w-]*\)">/)
  })

  test.each([-5, '-5'])(
    'negative blur %s is clamped to no blur',
    async (blur) => {
      const result = await applyBlur({ blur })
      expect(result).toBe(sampleWithoutGroup.toString())
    }
  )

  test('legacy blur converts px to unitless stdDeviation', async () => {
    const result = await applyBlur({ blur: '3px', legacyBlur: true })
    expect(result).toContain('stdDeviation="3"')
  })

  test('legacy blur rejects units it cannot express in user units', async () => {
    await expect(applyBlur({ blur: '1rem', legacyBlur: true })).rejects.toThrow(
      /legacyBlur/
    )
  })

  test.each(['#fff0', '#0000'])(
    'skips background rect for transparent 4-digit hex %s',
    async (backgroundColor) => {
      const result = await applyBlur({ backgroundColor })
      expect(result).not.toContain('width="200%"')
    }
  )

  test('keeps background rect for opaque 4-digit hex', async () => {
    const result = await applyBlur({ backgroundColor: '#fffa' })
    expect(result).toContain('fill="#fffa"')
  })

  test.each(['-1rem', ' -2em', '-0.5px'])(
    'negative css length %s means no blur',
    async (blur) => {
      const result = await applyBlur({ blur })
      expect(result).not.toContain('blur(')
    }
  )

  test('skips background rect for transparent keyword', async () => {
    const result = await applyBlur({ backgroundColor: 'transparent' })
    expect(result).not.toContain('width="200%"')
  })
})
