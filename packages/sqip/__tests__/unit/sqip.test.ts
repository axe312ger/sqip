import { resolve } from 'path'
import { tmpdir } from 'os'
import { vi, type MockedClass } from 'vitest'

import fs from 'fs-extra'

import {
  sqip,
  resolvePlugins,
  mockedMetadata,
  SqipPlugin,
  SqipImageMetadata,
  SqipResult
} from '../../src/sqip'
import pixels from 'sqip-plugin-pixels'
import shapes from 'sqip-plugin-shapes'
import blur from 'sqip-plugin-blur'
import svgo from 'sqip-plugin-svgo'
import datauri from 'sqip-plugin-data-uri'

const mockedConfig = {
  input: 'mocked'
}

const FILE_TRANSPARENT_PNG = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'transparent-background.png'
)
const DIR_FIXTURES = resolve(__dirname, '../../../..', '__tests__', 'fixtures')
const GLOB_FIXTURES = `${DIR_FIXTURES}/*.{jpg,png}`
const FIXTURE_NAMES = ['CMYK-example', 'beach', 'transparent-background']
const FILE_NOT_EXIST = '/this/file/does/not/exist.jpg'
const FILE_DEMO_BEACH = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'beach.jpg'
)
const EXAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="red" stroke="#000" stroke-width="3"/></svg>'

const logSpy = vi.spyOn(global.console, 'log')
const errorSpy = vi.spyOn(global.console, 'error')

vi.mock('sqip-plugin-shapes')
vi.mock('sqip-plugin-blur')
vi.mock('sqip-plugin-svgo')
vi.mock('sqip-plugin-data-uri')

const mockedShapes = shapes as unknown as MockedClass<typeof shapes>
mockedShapes.prototype.apply.mockImplementation(async () =>
  Buffer.from(EXAMPLE_SVG)
)

const mockedBlur = blur as unknown as MockedClass<typeof blur>
mockedBlur.prototype.apply.mockImplementation(
  async (buffer: Buffer, _metadata: SqipImageMetadata) => buffer
)

const mockedSVGO = svgo as unknown as MockedClass<typeof svgo>
mockedSVGO.prototype.apply.mockImplementation((buffer: Buffer) => buffer)

const mockedDatauri = datauri as unknown as MockedClass<typeof datauri>
mockedDatauri.prototype.apply.mockImplementation(
  (buffer: Buffer, metadata: SqipImageMetadata) => {
    metadata.dataURI = 'data:image/svg+xml,dataURI'
    metadata.dataURIBase64 = 'data:image/svg+xml;base64,dataURIBase64=='
    return buffer
  }
)
interface JSONCompatibleResult {
  metadata: SqipImageMetadata
  content: string | Buffer
}

function expectValidResult(result: SqipResult | SqipResult[]) {
  if (Array.isArray(result)) {
    result = result[0]
  }
  // Metadata has valid palette
  expect(Object.keys(result.metadata.palette).sort()).toStrictEqual(
    [
      'Vibrant',
      'LightVibrant',
      'DarkVibrant',
      'Muted',
      'LightMuted',
      'DarkMuted'
    ].sort()
  )
  expect(result.metadata.palette?.Vibrant?.constructor?.name).toBe('Swatch')

  // Clean result from values that depend on OS and snapshot test it
  const jsonCompatibleResult: JSONCompatibleResult = result
  jsonCompatibleResult.content = jsonCompatibleResult.content.toString()
  expect(jsonCompatibleResult).toMatchSnapshot()
}

describe('node api', () => {
  afterEach(() => {
    logSpy.mockClear()
    errorSpy.mockClear()
  })

  test('throws when empty input is passed', async () => {
    await expect(
      sqip({
        input: ''
      })
    ).rejects.toThrowErrorMatchingSnapshot()
  })

  test('throws when invalid input path is passed', async () => {
    await expect(
      sqip({ ...mockedConfig, input: FILE_NOT_EXIST })
    ).rejects.toThrowErrorMatchingSnapshot()
  })

  test('resolves valid input path', async () => {
    const result = await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH })
    expectValidResult(result)
  })

  test('accepts buffers as input', async () => {
    const input = await fs.readFile(FILE_DEMO_BEACH)
    const result = await sqip({
      ...mockedConfig,
      input,
      outputFileName: 'buffer-test.svg'
    })
    expectValidResult(result)
  })

  describe('output', () => {
    let output: string
    beforeAll(() => {
      output = resolve(tmpdir(), `sqip-index-test-${new Date().getTime()}.svg`)
    })

    afterAll(async () => {
      await fs.unlink(output)
    })

    test('outputs to file path', async () => {
      const result = await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        output
      })
      expectValidResult(result)
    })
  })

  test('throws nicely when plugin not found', async () => {
    await expect(
      sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        plugins: ['i-dont-exist']
      })
    ).rejects.toThrowErrorMatchingSnapshot()
  })

  describe('width', () => {
    test('default resizes as expected', async () => {
      let result = await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH })
      if (Array.isArray(result)) {
        result = result[0]
      }
      expect(result.metadata.width).toBe(300)
      expect(result.metadata.height).toBe(188)
    })

    test('custom resizes as expected', async () => {
      let result = await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        width: 600
      })
      if (Array.isArray(result)) {
        result = result[0]
      }
      expect(result.metadata.width).toBe(600)
      expect(result.metadata.height).toBe(375)
    })

    test('value 0 falls back to original', async () => {
      let result = await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        width: 0
      })
      if (Array.isArray(result)) {
        result = result[0]
      }
      expect(result.metadata.width).toBe(1024)
      expect(result.metadata.height).toBe(640)
    })

    test('negative value falls back to original', async () => {
      let result = await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        width: -1
      })
      if (Array.isArray(result)) {
        result = result[0]
      }
      expect(result.metadata.width).toBe(1024)
      expect(result.metadata.height).toBe(640)
    })
  })

  describe('silent', () => {
    test('does not log by default on node', async () => {
      await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH })
      expect(logSpy).not.toHaveBeenCalled()
    })
    test('does not log when enabled', async () => {
      await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, silent: true })
      expect(logSpy).not.toHaveBeenCalled()
    })
    test('logs when disabled', async () => {
      await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, silent: false })
      expect(logSpy).toHaveBeenCalled()
    })
  })

  test('parseableOutput disables chalk colors', async () => {
    const chalk = await import('chalk')
    const originalLevel = chalk.default.level
    const result = await sqip({
      ...mockedConfig,
      input: FILE_DEMO_BEACH,
      parseableOutput: true,
      silent: false
    })
    expectValidResult(result)
    expect(logSpy).toHaveBeenCalled()
    expect(chalk.default.level).toBe(0)
    chalk.default.level = originalLevel
  })

  describe('buffer input', () => {
    test('detects mime type of jpg from buffer contents', async () => {
      const input = await fs.readFile(FILE_DEMO_BEACH)
      const result = (await sqip({
        ...mockedConfig,
        input,
        outputFileName: 'from-buffer'
      })) as SqipResult
      expect(result.metadata.mimeType).toBe('image/jpeg')
    })

    test('detects mime type of png from buffer contents', async () => {
      const input = await fs.readFile(FILE_TRANSPARENT_PNG)
      const result = (await sqip({
        ...mockedConfig,
        input,
        outputFileName: 'from-buffer'
      })) as SqipResult
      expect(result.metadata.mimeType).toBe('image/png')
    })

    test('uses outputFileName as filename in metadata', async () => {
      const input = await fs.readFile(FILE_DEMO_BEACH)
      const result = (await sqip({
        ...mockedConfig,
        input,
        outputFileName: 'from-buffer'
      })) as SqipResult
      expect(result.metadata.filename).toBe('from-buffer')
    })

    test('rejects buffers that are not an image', async () => {
      await expect(
        sqip({
          ...mockedConfig,
          input: Buffer.from('this is not an image'),
          outputFileName: 'from-buffer'
        })
      ).rejects.toThrow()
    })

    test('writes result to output path', async () => {
      const output = resolve(
        tmpdir(),
        `sqip-buffer-test-${new Date().getTime()}.svg`
      )
      const input = await fs.readFile(FILE_DEMO_BEACH)
      await sqip({
        ...mockedConfig,
        input,
        outputFileName: 'from-buffer',
        output
      })
      expect((await fs.readFile(output)).toString()).toBe(EXAMPLE_SVG)
      await fs.unlink(output)
    })
  })

  describe('print', () => {
    const stdoutSpy = vi.spyOn(process.stdout, 'write')

    // The result is only printed when a plugin marks the result as SVG
    const markAsSvg = () =>
      mockedShapes.prototype.apply.mockImplementationOnce(
        async (_buffer: Buffer, metadata: SqipImageMetadata) => {
          metadata.type = 'svg'
          return Buffer.from(EXAMPLE_SVG)
        }
      )

    // Only look at what sqip writes itself, console.log ends up in
    // process.stdout.write as well.
    const rawSvgWrites = () =>
      stdoutSpy.mock.calls.filter(([chunk]) => chunk === `${EXAMPLE_SVG}\n`)

    beforeEach(() => {
      stdoutSpy.mockImplementation(() => true)
    })

    afterEach(() => {
      stdoutSpy.mockReset()
    })

    afterAll(() => {
      stdoutSpy.mockRestore()
    })

    test('prints plain svg to stdout when silent', async () => {
      markAsSvg()
      await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        silent: true,
        print: true
      })
      expect(stdoutSpy.mock.calls).toEqual([[`${EXAMPLE_SVG}\n`]])
      expect(logSpy).not.toHaveBeenCalled()
    })

    test('prints plain svg for buffer input', async () => {
      markAsSvg()
      await sqip({
        ...mockedConfig,
        input: await fs.readFile(FILE_DEMO_BEACH),
        outputFileName: 'from-buffer',
        print: true
      })
      expect(stdoutSpy.mock.calls).toEqual([[`${EXAMPLE_SVG}\n`]])
    })

    test('prints svg once as part of the report when not silent', async () => {
      markAsSvg()
      await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        silent: false,
        parseableOutput: true,
        print: true
      })
      expect(logSpy).toHaveBeenCalledWith(`Resulting SVG:\n${EXAMPLE_SVG}`)
      expect(rawSvgWrites()).toHaveLength(0)
    })

    test('does not print by default', async () => {
      markAsSvg()
      await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, silent: true })
      expect(stdoutSpy).not.toHaveBeenCalled()
    })

    test('does not print results that are not svg', async () => {
      await sqip({
        ...mockedConfig,
        input: FILE_DEMO_BEACH,
        silent: true,
        print: true
      })
      expect(stdoutSpy).not.toHaveBeenCalled()
    })
  })

  test('throws when buffer input is missing outputFileName', async () => {
    const input = await fs.readFile(FILE_DEMO_BEACH)
    await expect(sqip({ ...mockedConfig, input })).rejects.toThrow(
      'OutputFileName is required when passing image as buffer'
    )
  })
})

describe('plugins', () => {
  const allMocks = [mockedShapes, mockedBlur, mockedSVGO, mockedDatauri]

  beforeEach(() => {
    allMocks.forEach((mock) => {
      mock.mockClear()
      mock.prototype.apply.mockClear()
    })
  })

  test('uses shapes, blur, svgo and data-uri by default', async () => {
    await sqip({ input: FILE_DEMO_BEACH })

    allMocks.forEach((mock) => {
      expect(mock).toHaveBeenCalledTimes(1)
      expect(mock.prototype.apply).toHaveBeenCalledTimes(1)
    })
    expect(mockedShapes.mock.calls[0][0].pluginOptions).toEqual({
      numberOfShapes: 8
    })
    expect(mockedSVGO.mock.calls[0][0].pluginOptions).toEqual({
      colorLevels: 16
    })
  })

  test('only applies configured plugins', async () => {
    await sqip({ input: FILE_DEMO_BEACH, plugins: ['shapes', 'svgo'] })

    expect(mockedShapes.prototype.apply).toHaveBeenCalledTimes(1)
    expect(mockedSVGO.prototype.apply).toHaveBeenCalledTimes(1)
    expect(mockedBlur.prototype.apply).not.toHaveBeenCalled()
    expect(mockedDatauri.prototype.apply).not.toHaveBeenCalled()
  })

  test('applies plugins in configured order', async () => {
    await sqip({
      input: FILE_DEMO_BEACH,
      plugins: ['svgo', 'blur', 'shapes']
    })

    const order = [mockedSVGO, mockedBlur, mockedShapes].map(
      (mock) => mock.prototype.apply.mock.invocationCallOrder[0]
    )
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  test('passes plugin options and sqip config to plugins', async () => {
    await sqip({
      input: FILE_DEMO_BEACH,
      width: 123,
      plugins: [
        { name: 'shapes', options: { numberOfShapes: 42 } },
        'blur',
        { name: 'sqip-plugin-svgo' }
      ]
    })

    const shapesArgs = mockedShapes.mock.calls[0][0]
    expect(shapesArgs.pluginOptions).toEqual({ numberOfShapes: 42 })
    expect(shapesArgs.sqipConfig.input).toBe(FILE_DEMO_BEACH)
    expect(shapesArgs.sqipConfig.width).toBe(123)

    // Plugins without options get an empty object
    expect(mockedBlur.mock.calls[0][0].pluginOptions).toEqual({})
    expect(mockedSVGO.mock.calls[0][0].pluginOptions).toEqual({})
  })

  test('hands result and metadata of a plugin over to the next one', async () => {
    const firstResult = Buffer.from('<svg id="first"/>')
    mockedShapes.prototype.apply.mockImplementationOnce(
      async (_buffer: Buffer, metadata: SqipImageMetadata) => {
        metadata.type = 'svg'
        metadata.custom = 'from-shapes'
        return firstResult
      }
    )

    const result = (await sqip({
      input: FILE_DEMO_BEACH,
      plugins: ['shapes', 'blur']
    })) as SqipResult

    const [buffer, metadata] = mockedBlur.prototype.apply.mock.calls[0]
    expect(buffer).toBe(firstResult)
    expect(metadata.custom).toBe('from-shapes')
    expect(result.content).toBe(firstResult)
    expect(result.metadata.type).toBe('svg')
    expect(result.metadata.custom).toBe('from-shapes')
  })

  test('passes resized image to the first plugin', async () => {
    await sqip({ input: FILE_DEMO_BEACH, width: 64, plugins: ['shapes'] })

    const [buffer, metadata] = mockedShapes.prototype.apply.mock.calls[0]
    const { default: sharp } = await import('sharp')
    const { width, height } = await sharp(buffer).metadata()
    expect(width).toBe(64)
    expect(height).toBe(40)
    expect(metadata.width).toBe(64)
    expect(metadata.originalWidth).toBe(1024)
  })

  test('rejects and names the plugin when a plugin throws', async () => {
    logSpy.mockImplementation(() => null)
    const dirSpy = vi
      .spyOn(global.console, 'dir')
      .mockImplementation(() => null)
    mockedShapes.prototype.apply.mockImplementationOnce(async () => {
      throw new Error('plugin exploded')
    })

    await expect(
      sqip({ input: FILE_DEMO_BEACH, plugins: ['shapes', 'blur'] })
    ).rejects.toThrow('plugin exploded')

    expect(logSpy).toHaveBeenCalledWith('Error thrown in plugin shapes.')
    expect(mockedBlur.prototype.apply).not.toHaveBeenCalled()

    dirSpy.mockRestore()
    logSpy.mockReset()
  })

  describe('resolvePlugins', () => {
    test('resolves short and full plugin names', async () => {
      const [short, full] = await resolvePlugins([
        'pixels',
        'sqip-plugin-pixels'
      ])
      expect(short.Plugin).toBe(pixels)
      expect(full.Plugin).toBe(pixels)
      expect(short.name).toBe('pixels')
    })

    test('keeps options of plugin config objects', async () => {
      const [plugin] = await resolvePlugins([
        { name: 'pixels', options: { pixels: 4 } }
      ])
      expect(plugin.options).toEqual({ pixels: 4 })
      expect(plugin.Plugin).toBe(pixels)
    })

    test('takes an imported plugin instead of loading one by name', async () => {
      const options = { numberOfShapes: 2 }
      const [plugin] = await resolvePlugins([
        { name: 'not-installed', Plugin: shapes, options }
      ])
      expect(plugin).toEqual({
        name: 'not-installed',
        Plugin: shapes,
        options
      })
    })

    test('throws when plugin config has no name', async () => {
      await expect(
        resolvePlugins([{ options: {} } as unknown as string])
      ).rejects.toThrow('Unable to read plugin name')
    })
  })

  test('SqipPlugin base class stores config and returns image untouched', () => {
    logSpy.mockImplementationOnce(() => null)
    const sqipConfig = { input: 'mocked', plugins: [] }
    const plugin = new SqipPlugin({
      sqipConfig,
      pluginOptions: {},
      options: {}
    })
    const buffer = Buffer.from('untouched')

    expect(plugin.sqipConfig).toBe(sqipConfig)
    expect(plugin.options).toEqual({})
    expect(plugin.apply(buffer, mockedMetadata)).toBe(buffer)
  })
})

describe('parseableOutput', () => {
  test('prints tables without borders and colors', async () => {
    logSpy.mockImplementation(() => null)
    const chalk = await import('chalk')
    const originalLevel = chalk.default.level

    await sqip({
      ...mockedConfig,
      input: FILE_DEMO_BEACH,
      silent: false,
      parseableOutput: true
    })

    const output = logSpy.mock.calls.map(([line]) => String(line)).join('\n')
    expect(output).not.toMatch(/[│┌┐└┘├┤┬┴┼─]/)
     
    expect(output).not.toMatch(/\x1b\[/)
    expect(output).toMatch(
      /^beach +1024 +640 +300 +188 +unknown +image\/jpeg$/m
    )
    expect(output).toMatch(/^Background +Vibrant +DarkVibrant/m)

    chalk.default.level = originalLevel
    logSpy.mockReset()
  })

  test('prints tables with borders by default', async () => {
    logSpy.mockImplementation(() => null)

    await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, silent: false })

    const output = logSpy.mock.calls.map(([line]) => String(line)).join('\n')
    expect(output).toMatch(/[│┌┐└┘]/)
    expect(output).toContain('originalWidth')

    logSpy.mockReset()
  })
})

describe('metadata', () => {
  test('contains image information of a jpg', async () => {
    const { metadata } = (await sqip({
      ...mockedConfig,
      input: FILE_DEMO_BEACH
    })) as SqipResult

    expect(metadata.filename).toBe('beach')
    expect(metadata.mimeType).toBe('image/jpeg')
    expect(metadata.originalWidth).toBe(1024)
    expect(metadata.originalHeight).toBe(640)
    expect(metadata.backgroundColor).toMatch(/^#[0-9a-f]{6}$/)
    for (const swatch of Object.values(metadata.palette)) {
      expect(swatch?.hex).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  test('contains image information of a png with transparency', async () => {
    const { metadata } = (await sqip({
      ...mockedConfig,
      input: FILE_TRANSPARENT_PNG
    })) as SqipResult

    expect(metadata.filename).toBe('transparent-background')
    expect(metadata.mimeType).toBe('image/png')
    // 8 digit hex with alpha channel set to fully transparent
    expect(metadata.backgroundColor).toMatch(/^#[0-9a-f]{6}00$/)
  })
})

describe('exif orientation', () => {
  // Asymmetric 40x20 source image with a red 10x10 marker in its top left
  // corner and a blue background. EXIF orientation 6 means "rotate 90° CW
  // for display", so the marker must end up in the top right corner of a
  // 20x40 displayed image.
  async function createExifRotatedImage(): Promise<Buffer> {
    const { default: sharp } = await import('sharp')
    const width = 40
    const height = 20
    const raw = Buffer.alloc(width * height * 3)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 3
        const isMarker = x < 10 && y < 10
        raw[offset] = isMarker ? 250 : 20
        raw[offset + 1] = 20
        raw[offset + 2] = isMarker ? 20 : 250
      }
    }
    return sharp(raw, { raw: { width, height, channels: 3 } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer()
  }

  async function readPixel(
    buffer: Buffer,
    x: number,
    y: number
  ): Promise<{ r: number; g: number; b: number }> {
    const { default: sharp } = await import('sharp')
    const { data, info } = await sharp(buffer)
      .raw()
      .toBuffer({ resolveWithObject: true })
    const offset = (y * info.width + x) * info.channels
    return { r: data[offset], g: data[offset + 1], b: data[offset + 2] }
  }

  beforeEach(() => {
    mockedShapes.prototype.apply.mockClear()
  })

  test('reports original and resized geometry of the oriented image', async () => {
    const input = await createExifRotatedImage()
    const result = (await sqip({
      ...mockedConfig,
      input,
      outputFileName: 'exif'
    })) as SqipResult

    // Raw pixels are 40x20, displayed (EXIF oriented) size is 20x40
    expect(result.metadata.originalWidth).toBe(20)
    expect(result.metadata.originalHeight).toBe(40)
    // Default width 300 applied to the oriented image
    expect(result.metadata.width).toBe(300)
    expect(result.metadata.height).toBe(600)
  })

  test('hands the oriented pixels to plugins', async () => {
    const input = await createExifRotatedImage()
    await sqip({
      ...mockedConfig,
      input,
      outputFileName: 'exif',
      plugins: ['shapes']
    })

    const [buffer, metadata] = mockedShapes.prototype.apply.mock.calls[0]
    expect(metadata.originalWidth).toBe(20)
    expect(metadata.originalHeight).toBe(40)
    expect(metadata.width).toBe(300)
    expect(metadata.height).toBe(600)

    const topLeft = await readPixel(buffer, 5, 5)
    const topRight = await readPixel(buffer, 294, 5)
    // Marker rotated from top left into the top right of the displayed image
    expect(topRight.r).toBeGreaterThan(200)
    expect(topRight.b).toBeLessThan(100)
    expect(topLeft.b).toBeGreaterThan(200)
    expect(topLeft.r).toBeLessThan(100)
  })

  test('passes images without EXIF orientation through unchanged', async () => {
    const input = await fs.readFile(FILE_DEMO_BEACH)
    await sqip({
      ...mockedConfig,
      input,
      outputFileName: 'plain',
      width: 0,
      plugins: ['shapes']
    })

    const [buffer] = mockedShapes.prototype.apply.mock.calls[0]
    // No orientation: the original buffer must not be re-encoded
    expect(buffer.equals(input)).toBe(true)
  })
})

describe('multiple files', () => {
  test('glob results in an array of results', async () => {
    const results = (await sqip({
      ...mockedConfig,
      input: GLOB_FIXTURES
    })) as SqipResult[]

    expect(Array.isArray(results)).toBe(true)
    expect(results.map(({ metadata }) => metadata.filename).sort()).toEqual(
      FIXTURE_NAMES
    )
  })

  test('directory results in an array of results', async () => {
    const results = (await sqip({
      ...mockedConfig,
      input: DIR_FIXTURES
    })) as SqipResult[]

    expect(Array.isArray(results)).toBe(true)
    expect(results.length).toBeGreaterThanOrEqual(FIXTURE_NAMES.length)
  })

  test('glob matching a single file results in a single result', async () => {
    const result = (await sqip({
      ...mockedConfig,
      input: `${DIR_FIXTURES}/bea*.jpg`
    })) as SqipResult

    expect(Array.isArray(result)).toBe(false)
    expect(result.metadata.filename).toBe('beach')
  })

  test('logs every processed file', async () => {
    logSpy.mockImplementation(() => null)
    await sqip({
      ...mockedConfig,
      input: GLOB_FIXTURES,
      silent: false,
      parseableOutput: true
    })
    const processed = logSpy.mock.calls
      .map(([line]) => String(line))
      .filter((line) => line.startsWith('Processing: '))
    expect(processed).toHaveLength(FIXTURE_NAMES.length)
    logSpy.mockReset()
  })
})

describe('output handling', () => {
  let dir: string

  beforeEach(async () => {
    dir = await fs.mkdtemp(resolve(tmpdir(), 'sqip-output-test-'))
  })

  afterEach(async () => {
    await fs.remove(dir)
  })

  test('creates file at given path', async () => {
    const output = resolve(dir, 'custom-name.svg')
    await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, output })

    expect((await fs.readFile(output)).toString()).toBe(EXAMPLE_SVG)
  })

  test('stores file within existing directory', async () => {
    await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, output: dir })

    expect(await fs.readdir(dir)).toEqual(['beach.svg'])
    expect((await fs.readFile(resolve(dir, 'beach.svg'))).toString()).toBe(
      EXAMPLE_SVG
    )
  })

  test('uses outputFileName within existing directory', async () => {
    await sqip({
      ...mockedConfig,
      input: FILE_DEMO_BEACH,
      output: dir,
      outputFileName: 'renamed'
    })

    expect(await fs.readdir(dir)).toEqual(['renamed.svg'])
  })

  test('stores one file per input within existing directory', async () => {
    await sqip({ ...mockedConfig, input: GLOB_FIXTURES, output: dir })

    expect((await fs.readdir(dir)).sort()).toEqual(
      FIXTURE_NAMES.map((name) => `${name}.svg`)
    )
  })

  test('names the file after the MIME type of the result', async () => {
    mockedShapes.prototype.apply.mockImplementationOnce(
      async (_buffer: Buffer, metadata: SqipImageMetadata) => {
        metadata.type = 'pixel'
        metadata.mimeType = 'image/jpeg'
        return Buffer.from('jpeg')
      }
    )
    await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, output: dir })

    expect(await fs.readdir(dir)).toEqual(['beach.jpg'])
  })

  test('refuses to overwrite the input image', async () => {
    const input = resolve(dir, 'beach.jpg')
    await fs.copyFile(FILE_DEMO_BEACH, input)
    const original = await fs.readFile(input)

    await expect(
      sqip({ ...mockedConfig, input, output: input })
    ).rejects.toThrow(`Refusing to overwrite the input image ${input}`)
    expect(await fs.readFile(input)).toEqual(original)
  })

  test('refuses to overwrite the input image within the output directory', async () => {
    const input = resolve(dir, 'beach.jpg')
    await fs.copyFile(FILE_DEMO_BEACH, input)
    const original = await fs.readFile(input)
    mockedShapes.prototype.apply.mockImplementationOnce(
      async (_buffer: Buffer, metadata: SqipImageMetadata) => {
        metadata.type = 'pixel'
        metadata.mimeType = 'image/jpeg'
        return Buffer.from('jpeg')
      }
    )

    await expect(sqip({ ...mockedConfig, input, output: dir })).rejects.toThrow(
      'Refusing to overwrite the input image'
    )
    expect(await fs.readFile(input)).toEqual(original)
  })

  // Both names, as the processing order of the files is not guaranteed
  test.each(['a.jpg', 'b.jpg'])(
    'refuses to overwrite %s when it is one of several inputs',
    async (name) => {
      const original = await fs.readFile(FILE_DEMO_BEACH)
      await fs.writeFile(resolve(dir, 'a.jpg'), original)
      await fs.writeFile(resolve(dir, 'b.jpg'), original)

      await expect(
        sqip({ ...mockedConfig, input: dir, output: resolve(dir, name) })
      ).rejects.toThrow('Refusing to overwrite the input image')
      expect(await fs.readFile(resolve(dir, 'a.jpg'))).toEqual(original)
      expect(await fs.readFile(resolve(dir, 'b.jpg'))).toEqual(original)
    }
  )

  test('refuses to overwrite the input image through a hardlink', async () => {
    const original = await fs.readFile(FILE_DEMO_BEACH)
    const input = resolve(dir, 'source.jpg')
    const output = resolve(dir, 'link.jpg')
    await fs.writeFile(input, original)
    await fs.link(input, output)

    await expect(sqip({ ...mockedConfig, input, output })).rejects.toThrow(
      'Refusing to overwrite the input image'
    )
    expect(await fs.readFile(input)).toEqual(original)
  })

  test('replaces existing files', async () => {
    const output = resolve(dir, 'existing.svg')
    await fs.writeFile(output, 'old content')

    await sqip({ ...mockedConfig, input: FILE_DEMO_BEACH, output })

    expect((await fs.readFile(output)).toString()).toBe(EXAMPLE_SVG)
  })

  test('does not write a file when no output is given', async () => {
    // Unique name: e2e tests write into the same directory in parallel
    const input = resolve(dir, 'unwritten.jpg')
    await fs.copyFile(FILE_DEMO_BEACH, input)
    await sqip({ ...mockedConfig, input })
    expect(await fs.readdir(dir)).toEqual(['unwritten.jpg'])
    expect(await fs.readdir(process.cwd())).not.toContain('unwritten.svg')
  })

  test('reports location of stored file when not silent', async () => {
    logSpy.mockImplementation(() => null)
    const output = resolve(dir, 'reported.svg')
    await sqip({
      ...mockedConfig,
      input: FILE_DEMO_BEACH,
      output,
      silent: false,
      parseableOutput: true
    })
    expect(logSpy).toHaveBeenCalledWith(`Stored at: ${output}`)
    logSpy.mockReset()
  })
})

describe('input errors', () => {
  test('throws when file is not readable', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'sqip-unreadable-test-'))
    const file = resolve(dir, 'unreadable.jpg')
    await fs.copyFile(FILE_DEMO_BEACH, file)
    await fs.chmod(file, 0o000)

    try {
      await expect(sqip({ ...mockedConfig, input: file })).rejects.toThrow(
        `Unable to read file ${file}`
      )
    } finally {
      await fs.chmod(file, 0o644)
      await fs.remove(dir)
    }
  })

  test('throws when glob does not match any file', async () => {
    await expect(
      sqip({ ...mockedConfig, input: `${DIR_FIXTURES}/*.does-not-exist` })
    ).rejects.toThrow('Unable to find any files')
  })

  test('throws when file is not an image', async () => {
    await expect(
      sqip({ ...mockedConfig, input: resolve(__dirname, 'sqip.test.ts') })
    ).rejects.toThrow()
  })
})
