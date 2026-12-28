import { vi } from 'vitest'
import { resolve } from 'path'
import { readFileSync } from 'fs'

import { load as cheerioLoad } from 'cheerio'
import potrace from '@gatsbyjs/potrace'
import sharp from 'sharp'
import commandLineArgs from 'command-line-args'

import sqipPluginPotrace, { parseSteps } from '../../src/sqip-plugin-potrace'
import { SqipImageMetadata, mockedMetadata } from 'sqip'

const potraceMockedMetadata: SqipImageMetadata = {
  ...mockedMetadata,
  type: 'pixel'
}

const FILE_DEMO_BEACH = resolve(
  __dirname,
  '../../../../',
  '__tests__',
  'fixtures',
  'beach.jpg'
)
const fileContent = readFileSync(FILE_DEMO_BEACH)

// Tracing the full size fixture takes several seconds with coverage enabled
vi.setConfig({ testTimeout: 30000 })

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['pixels']
}

describe('sqip-plugin-potrace', () => {
  it('default output', async () => {
    const plugin = new sqipPluginPotrace({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...potraceMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)

    const $ = cheerioLoad(result, { xml: true })
    const $svg = $('svg')

    // Sets correct dimensions
    expect($svg.attr('width')).toEqual('1024')
    expect($svg.attr('height')).toEqual('640')
    expect($svg.attr('viewBox')).toEqual('0 0 1024 640')

    // Creates one single path
    const $path = $('svg path')
    expect($path).toHaveLength(1)
    expect($path.attr('fill')).toEqual('#040205')
  })

  it('posterize', async () => {
    const plugin = new sqipPluginPotrace({
      pluginOptions: { posterize: true, steps: 2 },
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...potraceMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)

    const $ = cheerioLoad(result, { xml: true })

    // Background
    const $bg = $('svg > rect')
    expect($bg.attr('fill')).toBe('#040200')

    // Foreground: Multiple paths with Light Vibrant Color
    const $paths = $('svg path')

    expect($paths).toHaveLength(2)
    expect($paths.first().attr('fill')).toEqual('#040203')
    expect($paths.last().attr('fill')).toEqual('#040203')
  })

  it('custom config', async () => {
    const plugin = new sqipPluginPotrace({
      pluginOptions: {
        color: '#Color',
        background: '#Background'
      },
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...potraceMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)

    const $ = cheerioLoad(result, { xml: true })

    // Background
    const $bg = $('svg > rect')
    expect($bg.attr('fill')).toBe('#Background')

    // Foreground: Single path
    const $path = $('svg path')

    expect($path).toHaveLength(1)
    expect($path.attr('fill')).toEqual('#Color')
  })

  test('cliOptions returns array of option definitions', () => {
    expect(Array.isArray(sqipPluginPotrace.cliOptions)).toBe(true)
    expect(sqipPluginPotrace.cliOptions.length).toBeGreaterThan(0)
  })

  test('throws when input is svg', async () => {
    const plugin = new sqipPluginPotrace({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const svgMetadata: SqipImageMetadata = {
      ...potraceMockedMetadata,
      type: 'svg'
    }
    await expect(
      plugin.apply(Buffer.from('test'), svgMetadata)
    ).rejects.toThrow('raster image')
  })
})

describe('potrace options', () => {
  // Tracing the full size fixture is slow, a small version is sufficient here
  let smallImage: Buffer

  beforeAll(async () => {
    smallImage = await sharp(fileContent).resize(300).toBuffer()
  })

  const run = async (pluginOptions: Record<string, unknown> = {}) => {
    const plugin = new sqipPluginPotrace({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...potraceMockedMetadata }
    const result = await plugin.apply(smallImage, metadata)
    return {
      plugin,
      metadata,
      svg: result.toString(),
      $: cheerioLoad(result, { xml: true })
    }
  }

  test('marks traced result as svg', async () => {
    const { metadata } = await run()
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
  })

  test('draws straight lines between whole pixels, alphaMax brings curves', async () => {
    expect((await run()).$('path').attr('d')).toMatch(/^[MLHVZ\d\s,-]+$/i)
    expect((await run({ alphaMax: 1 })).$('path').attr('d')).toMatch(
      /^(?=.*C)[^.]+$/
    )
  })

  test('marks posterized result as svg', async () => {
    const { metadata } = await run({ posterize: true, steps: 2 })
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
  })

  test('trace has no background by default', async () => {
    const { $ } = await run()
    expect($('svg > rect')).toHaveLength(0)
  })

  test('accepts palette color names for color and background', async () => {
    const { $ } = await run({
      color: 'DarkVibrant',
      background: 'LightMuted'
    })
    expect($('svg path').attr('fill')).toBe('#040201')
    expect($('svg > rect').attr('fill')).toBe('#040202')
  })

  test('posterize accepts custom colors', async () => {
    const { $ } = await run({
      posterize: true,
      steps: 2,
      color: '#123456',
      background: 'Muted'
    })
    expect($('svg path').first().attr('fill')).toBe('#123456')
    expect($('svg > rect').attr('fill')).toBe('#040204')
  })

  test('posterize creates one path per step', async () => {
    expect(
      (await run({ posterize: true, steps: 2 })).$('svg path')
    ).toHaveLength(2)
    expect(
      (await run({ posterize: true, steps: 3 })).$('svg path')
    ).toHaveLength(3)
  })

  test('threshold changes the traced shape', async () => {
    const dark = await run({ threshold: 40 })
    const bright = await run({ threshold: 200 })
    expect(dark.$('svg path').attr('d')).not.toBe(
      bright.$('svg path').attr('d')
    )
    // A higher threshold turns more of the image into the shape
    expect(bright.svg.length).not.toBe(dark.svg.length)
  })

  test('blackOnWhite inverts the traced shape', async () => {
    const regular = await run({ threshold: 120 })
    const inverted = await run({ threshold: 120, blackOnWhite: false })
    expect(inverted.$('svg path').attr('d')).not.toBe(
      regular.$('svg path').attr('d')
    )
  })

  test('turdSize suppresses speckles', async () => {
    const detailed = await run({ turdSize: 0 })
    const clean = await run({ turdSize: 500 })
    expect(clean.svg.length).toBeLessThan(detailed.svg.length)
  })

  test('maps turnPolicy names to potrace constants', async () => {
    const mapped = new sqipPluginPotrace({
      pluginOptions: { turnPolicy: 'TURNPOLICY_BLACK' },
      options: {},
      sqipConfig: mockedConfig
    })
    const fallback = new sqipPluginPotrace({
      pluginOptions: { turnPolicy: 'DOES_NOT_EXIST' },
      options: {},
      sqipConfig: mockedConfig
    })
    expect(mapped.options.turnPolicy).toBe(potrace.Potrace.TURNPOLICY_BLACK)
    expect(fallback.options.turnPolicy).toBe(
      potrace.Potrace.TURNPOLICY_MINORITY
    )
  })

  test('posterize accepts an array of thresholds for steps', async () => {
    const { svg, $ } = await run({ posterize: true, steps: [60, 180] })
    expect(svg).not.toContain('NaN')
    expect($('svg path').length).toBeGreaterThan(0)
  })

  test('CLI steps count stays a count, not a threshold list', async () => {
    const { steps } = commandLineArgs(sqipPluginPotrace.cliOptions, {
      argv: ['--steps', '4']
    })
    expect(steps).toEqual(['4'])
    const cli = await run({ posterize: true, steps })
    const api = await run({ posterize: true, steps: 4 })
    expect(cli.$('svg path').length).toBe(api.$('svg path').length)
    expect(cli.$('svg path').length).toBeGreaterThan(1)
  })

  test.each([
    [
      ['--steps', '60', '--steps', '180'],
      [60, 180]
    ],
    [
      ['--steps', '60,180'],
      [60, 180]
    ],
    [[], 4]
  ])('CLI steps %j parse to %j', (argv, expected) => {
    const { steps } = commandLineArgs(sqipPluginPotrace.cliOptions, { argv })
    expect(parseSteps(steps)).toEqual(expected)
  })

  test('repeated CLI thresholds posterize without NaN', async () => {
    const { steps } = commandLineArgs(sqipPluginPotrace.cliOptions, {
      argv: ['--steps', '60', '--steps', '180']
    })
    const { svg, $ } = await run({ posterize: true, steps })
    expect(svg).not.toContain('NaN')
    expect($('svg path').length).toBeGreaterThan(0)
  })

  test.each([
    [[4], [4]],
    [
      [60, 180],
      [60, 180]
    ],
    [[], 4],
    [4, 4],
    ['8', 8],
    [undefined, 4]
  ])('parseSteps(%j) is %j', (input, expected) => {
    expect(parseSteps(input)).toEqual(expected)
  })

  test.each([0, 2, 4])(
    'scalar steps %i posterizes exactly like the raw potrace call',
    async (steps) => {
      const options = { steps, threshold: 128 }
      const { $ } = await run({ posterize: true, ...options })
      const direct = await new Promise<string>((resolve, reject) =>
        potrace.posterize(smallImage, options, (err: Error, svg: string) =>
          err ? reject(err) : resolve(svg)
        )
      )
      expect($('svg path').length).toBe(
        cheerioLoad(direct, { xml: true })('svg path').length
      )
    }
  )

  test('empty and singleton API steps arrays never pass NaN', async () => {
    for (const steps of [[], [128]]) {
      const { svg, $ } = await run({ posterize: true, steps })
      expect(svg).not.toContain('NaN')
      expect($('svg path').length).toBeGreaterThan(0)
    }
  })

  test('blank image does not emit COLOR_AUTO as fill', async () => {
    const blank = await sharp({
      create: { width: 64, height: 64, channels: 3, background: '#ffffff' }
    })
      .png()
      .toBuffer()
    const plugin = new sqipPluginPotrace({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata: SqipImageMetadata = {
      ...potraceMockedMetadata,
      palette: {},
      backgroundColor: '#FFFFFF'
    }
    const result = await plugin.apply(blank, metadata)
    expect(result.toString()).not.toContain('COLOR_AUTO')

    const posterized = await new sqipPluginPotrace({
      pluginOptions: { posterize: true, steps: 2 },
      options: {},
      sqipConfig: mockedConfig
    }).apply(blank, {
      ...potraceMockedMetadata,
      palette: {},
      backgroundColor: '#FFFFFF'
    })
    expect(posterized.toString()).not.toContain('COLOR_AUTO')
  })

  test('optCurve and blackOnWhite can be disabled with "false"', () => {
    const plugin = new sqipPluginPotrace({
      pluginOptions: { optCurve: 'false', blackOnWhite: 'false' },
      options: {},
      sqipConfig: mockedConfig
    })
    expect(plugin.options.optCurve).toBe(false)
    expect(plugin.options.blackOnWhite).toBe(false)
  })

  test('CLI can disable optCurve and blackOnWhite', () => {
    const parsed = commandLineArgs(sqipPluginPotrace.cliOptions, {
      argv: ['--optCurve', 'false', '--blackOnWhite', 'false']
    })
    expect(parsed.optCurve).toBe('false')
    expect(parsed.blackOnWhite).toBe('false')
    const plugin = new sqipPluginPotrace({
      pluginOptions: parsed,
      options: {},
      sqipConfig: mockedConfig
    })
    expect(plugin.options.optCurve).toBe(false)
    expect(plugin.options.blackOnWhite).toBe(false)
  })

  test('CLI defaults keep optCurve and blackOnWhite enabled', () => {
    const defaults = commandLineArgs(sqipPluginPotrace.cliOptions, {
      argv: []
    })
    const plugin = new sqipPluginPotrace({
      pluginOptions: defaults,
      options: {},
      sqipConfig: mockedConfig
    })
    expect(plugin.options.optCurve).toBe(true)
    expect(plugin.options.blackOnWhite).toBe(true)
  })

  test('cli definitions use defaultValue', () => {
    const find = (name: string) =>
      sqipPluginPotrace.cliOptions.find(
        (o: { name: string }) => o.name === name
      )
    expect(find('optCurve')?.defaultValue).toBeDefined()
    expect(find('blackOnWhite')?.defaultValue).toBeDefined()
  })
})

test('repeated CLI steps flags can hold lists', () => {
  expect(parseSteps(['60,180', '220'])).toEqual([60, 180, 220])
})
