import { resolve } from 'path'

import { load as cheerioLoad } from 'cheerio'
import { isBlurhashValid } from 'blurhash'
import sharp from 'sharp'
import { vi } from 'vitest'

import { sqip, parseSvgPaint, SqipResult, PluginType } from '../../src/sqip.js'

// Runs the node api with the real plugins and their binaries, nothing is
// mocked. Ensures all plugins work on their own and combined with each other.

const DIR_FIXTURES = resolve(__dirname, '../../../..', '__tests__', 'fixtures')
const FILE_DEMO_BEACH = resolve(DIR_FIXTURES, 'beach.jpg')
const FILE_TRANSPARENT = resolve(DIR_FIXTURES, 'transparent-background.png')

vi.setConfig({ testTimeout: 30000 })

const run = async (plugins?: PluginType[], input = FILE_DEMO_BEACH) =>
  (await sqip({ input, ...(plugins ? { plugins } : {}) })) as SqipResult

function expectSvg(result: SqipResult) {
  expect(result.metadata.type).toBe('svg')

  const content = result.content.toString()
  expect(content.startsWith('<svg')).toBe(true)

  const $ = cheerioLoad(content, { xml: true })
  expect($('svg')).toHaveLength(1)
  return { $, content }
}

describe('plugins e2e', () => {
  test('default plugins create a blurred, optimized svg with data uris', async () => {
    const result = await run()
    const { $, content } = expectSvg(result)

    // shapes: up to 8, plus one background
    const shapes = $('svg g > *').length
    expect(shapes).toBeGreaterThan(4)
    expect(shapes).toBeLessThanOrEqual(8)
    // blur
    expect(content).toContain('<feGaussianBlur')
    // svgo with 16 levels: only short colors
    expect(content).not.toMatch(/#[0-9a-f]{6}/i)
    // svgo
    expect(content).not.toContain('\n')
    // data-uri
    expect(result.metadata.dataURI).toMatch(/^data:image\/svg\+xml,%3csvg/)
    expect(
      Buffer.from(
        String(result.metadata.dataURIBase64).replace(
          'data:image/svg+xml;base64,',
          ''
        ),
        'base64'
      ).toString()
    ).toBe(content.replace(/\bs[0-9a-f]{6}__/g, ''))

    expect(result.metadata.width).toBe(300)
    expect(result.metadata.height).toBe(188)
    expect(content.length).toBeLessThan(1500)
  })

  test('primitive', async () => {
    const result = await run([
      { name: 'primitive', options: { numberOfPrimitives: 4, mode: 1 } }
    ])
    const { $ } = expectSvg(result)

    // Mode 1 creates triangles only
    expect($('svg > polygon')).toHaveLength(4)
    expect($('svg > rect')).toHaveLength(1)
  })

  test('triangle', async () => {
    const result = await run(['triangle'])
    const { $ } = expectSvg(result)

    expect($('svg path, svg polygon').length).toBeGreaterThan(10)
    expect($('svg rect')).toHaveLength(0)
  })

  test('pixels', async () => {
    const result = await run(['pixels'])
    const { $ } = expectSvg(result)

    expect($('svg > g > rect')).toHaveLength(8 * 5)
    expect($('svg').attr('width')).toBe('300')
    expect($('svg').attr('height')).toBe('188')
  })

  describe('palette chains', () => {
    const palette = ['#182c43', '#426e79', '#cb895c', '#f5e1b5']
    const transformer = { name: 'palette', options: { palette } }
    const rgb = (colour: string) => parseSvgPaint(colour)?.slice(0, 3)

    function expectPalette(
      $: ReturnType<typeof cheerioLoad>,
      selector: string
    ) {
      const paints = $(selector)
        .toArray()
        .flatMap((node) => [$(node).attr('fill'), $(node).attr('stroke')])
        .filter(
          (value): value is string => value !== undefined && value !== 'none'
        )
      expect(paints.length).toBeGreaterThan(0)
      for (const paint of paints)
        expect(palette.map(rgb)).toContainEqual(rgb(paint))
    }

    test.each(['pixels', 'shapes', 'primitive', 'triangle', 'potrace'])(
      'recolours output from %s',
      async (generator) => {
        const { $ } = expectSvg(await run([generator, transformer]))
        expectPalette($, '[fill], [stroke]')
      }
    )

    test('recolours use elements after shape-transform', async () => {
      const { $ } = expectSvg(
        await run(['pixels', 'shape-transform', transformer])
      )
      const href = $('use').first().attr('href')
      expect(href).toBe(`#${$('symbol').attr('id')}`)
      expectPalette($, 'use')
    })

    test('runs before SVGO and data-uri', async () => {
      const result = await run(['pixels', transformer, 'svgo', 'data-uri'])
      const { $, content } = expectSvg(result)
      expectPalette($, '[fill], [stroke]')
      expect(result.metadata.dataURIBase64).toBe(
        'data:image/svg+xml;base64,' + Buffer.from(content).toString('base64')
      )
    })
  })

  test('pixels with options', async () => {
    const result = await run([{ name: 'pixels', options: { pixels: 4 } }])
    const { $ } = expectSvg(result)

    expect($('svg > g > rect')).toHaveLength(4 * 3)
  })

  test('pixels keeps transparency', async () => {
    const result = await run(['pixels'], FILE_TRANSPARENT)
    const { $ } = expectSvg(result)

    expect(result.metadata.backgroundColor).toMatch(/^#[0-9a-f]{6}00$/)
    expect($('svg > g > rect').length).toBeGreaterThan(0)
    expect($('svg > g > rect').length).toBeLessThan(8 * 8)
  })

  test('potrace', async () => {
    const result = await run(['potrace'])
    const { $ } = expectSvg(result)

    expect($('svg path')).toHaveLength(1)
    expect($('svg path').attr('fill')).toBe(
      result.metadata.palette.Vibrant?.hex
    )
  })

  test('potrace posterize', async () => {
    const result = await run([
      { name: 'potrace', options: { posterize: true, steps: 3 } }
    ])
    const { $ } = expectSvg(result)

    expect($('svg path')).toHaveLength(3)
    expect($('svg > rect').attr('fill')).toBe(
      result.metadata.palette.DarkMuted?.hex
    )
  })

  test('blurhash', async () => {
    const result = await run(['blurhash'])

    expect(result.metadata.type).toBe('pixel')
    expect(result.metadata.mimeType).toBe('image/jpeg')
    expect(isBlurhashValid(String(result.metadata.blurhash)).result).toBe(true)
    expect(result.metadata.dataURIBase64).toMatch(/^data:image\/jpeg;base64,/)
    expect((await sharp(result.content).metadata()).format).toBe('jpeg')
  })

  test.each([['pixels'], ['potrace'], ['triangle'], ['primitive']])(
    '%s combined with blur, svgo and data-uri',
    async (plugin) => {
      const plain = await run([plugin])
      const result = await run([plugin, 'blur', 'svgo', 'data-uri'])
      const { $, content } = expectSvg(result)

      // blur wraps everything into one blurred group
      expect($('svg > g')).toHaveLength(1)
      expect($('svg > g').attr('filter')).toBe(
        `url(#${$('filter').attr('id')})`
      )
      expect($('feGaussianBlur')).toHaveLength(1)
      // svgo
      expect(content).not.toContain('\n')
      // data-uri
      expect(String(result.metadata.dataURI).length).toBeGreaterThan(
        content.length
      )
      expect(result.metadata.dataURIBase64).toMatch(
        /^data:image\/svg\+xml;base64,/
      )
      // Still the same image
      expect(result.metadata.width).toBe(plain.metadata.width)
      expect(result.metadata.height).toBe(plain.metadata.height)
    }
  )

  test('svgo reduces the size of the result', async () => {
    const plain = await run(['pixels'])
    const optimized = await run(['pixels', 'svgo'])

    expectSvg(optimized)
    expect(optimized.content.length).toBeLessThan(plain.content.length * 0.8)
  })

  test('legacy blur', async () => {
    const result = await run([
      'pixels',
      { name: 'blur', options: { legacyBlur: true, blur: 20 } }
    ])
    const { $ } = expectSvg(result)

    expect($('svg filter#b > feGaussianBlur').attr('stdDeviation')).toBe('20')
    expect($('svg > g').attr('filter')).toBe('url(#b)')
  })

  test('raster plugins refuse to run after a plugin that created a svg', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => null)
    vi.spyOn(console, 'dir').mockImplementation(() => null)

    await expect(run(['pixels', 'primitive'])).rejects.toThrow(
      'needs a raster image'
    )

    vi.restoreAllMocks()
  })

  test('multiple files are processed with real plugins', async () => {
    const results = (await sqip({
      input: `${DIR_FIXTURES}/*.{jpg,png}`,
      plugins: ['pixels', 'svgo']
    })) as unknown as SqipResult[]

    expect(results.map(({ metadata }) => metadata.filename).sort()).toEqual([
      'CMYK-example',
      'beach',
      'transparent-background'
    ])
    results.forEach((result) => expectSvg(result))
  })

  test.each(['webp', 'png', 'tiff', 'gif', 'avif'] as const)(
    'accepts %s as input',
    async (format) => {
      const input = await sharp(FILE_DEMO_BEACH)
        .resize(200)
        .toFormat(format)
        .toBuffer()
      const result = (await sqip({
        input,
        outputFileName: `from-${format}`,
        plugins: ['pixels']
      })) as SqipResult

      expectSvg(result)
      expect(result.metadata.originalWidth).toBe(200)
      expect(result.metadata.originalHeight).toBe(125)
    }
  )

  test('width resizes the result of real plugins', async () => {
    const result = (await sqip({
      input: FILE_DEMO_BEACH,
      width: 100,
      plugins: ['pixels']
    })) as SqipResult
    const { $ } = expectSvg(result)

    expect($('svg').attr('width')).toBe('100')
    expect($('svg').attr('height')).toBe('63')
  })

  describe('blank palette backgrounds', () => {
    const createBlank = (alpha: number) =>
      sharp({
        create: {
          width: 16,
          height: 16,
          channels: 4,
          background: { r: 255, g: 255, b: 255, alpha }
        }
      })
        .png()
        .toBuffer()

    test.each(['Muted', 'Vibrant'])(
      'white input requests %s background without palette',
      async (backgroundColor) => {
        const result = (await sqip({
          input: await createBlank(1),
          outputFileName: 'white',
          plugins: ['pixels', { name: 'blur', options: { backgroundColor } }]
        })) as SqipResult
        const { $ } = expectSvg(result)

        // Blank images yield no palette entry, so the requested palette name
        // must resolve to the detected background instead of staying a name.
        expect(result.metadata.palette.Vibrant).toBeFalsy()
        expect(result.metadata.backgroundColor).toBe('#ffffffff')
        expect($('svg > rect').first().attr('fill')).toBe('#ffffffff')
      }
    )

    test.each(['Muted', 'Vibrant'])(
      'transparent input requests %s background without palette',
      async (backgroundColor) => {
        const result = (await sqip({
          input: await createBlank(0),
          outputFileName: 'transparent',
          plugins: ['pixels', { name: 'blur', options: { backgroundColor } }]
        })) as SqipResult
        const { content } = expectSvg(result)

        // Requested palette names are absent on a blank image, so the lookup
        // resolves to the detected transparent background color.
        expect(result.metadata.palette[backgroundColor]).toBeFalsy()
        expect(result.metadata.backgroundColor).toBe('#ffffff00')
        // Fully transparent fallback legitimately omits the blur rect, but no
        // palette *name* may leak into the SVG as an invalid CSS color.
        expect(content).not.toMatch(/fill="(muted|vibrant)"/i)
      }
    )

    test('transparent input keeps its exact alpha in metadata', async () => {
      const result = (await sqip({
        input: await createBlank(0),
        outputFileName: 'transparent',
        plugins: ['pixels']
      })) as SqipResult
      const { $, content } = expectSvg(result)

      expect(result.metadata.backgroundColor).toBe('#ffffff00')
      // Fully transparent pixels are skipped, nothing invalid is emitted.
      expect($('svg > g > rect')).toHaveLength(0)
      expect(content).not.toMatch(/fill="(muted|vibrant|darkmuted)"/i)
    })

    test.each([
      ['trace', { background: 'Muted' }],
      ['posterize', { posterize: true, background: 'Muted' }]
    ])(
      'potrace %s resolves a missing background palette key',
      async (_mode, options) => {
        const result = (await sqip({
          input: await createBlank(1),
          outputFileName: 'white',
          plugins: [{ name: 'potrace', options }]
        })) as SqipResult
        const { content } = expectSvg(result)

        expect(result.metadata.palette.Muted).toBeFalsy()
        expect(content).not.toContain('"Muted"')
        expect(content).toContain('#ffffffff')
      }
    )

    test('potrace keeps literal backgrounds and automatic colors', async () => {
      const literal = (await sqip({
        input: await createBlank(1),
        outputFileName: 'white',
        plugins: [{ name: 'potrace', options: { background: '#ff0000' } }]
      })) as SqipResult
      expect(literal.content.toString()).toContain('fill="#ff0000"')

      const automatic = (await sqip({
        input: FILE_DEMO_BEACH,
        plugins: ['potrace']
      })) as SqipResult
      expect(automatic.content.toString()).toContain(
        `fill="${automatic.metadata.palette.Vibrant?.hex}"`
      )
    })
  })
})
