import { resolve } from 'path'
import { tmpdir } from 'os'
import { vi, type MockedClass } from 'vitest'

import fs from 'fs-extra'

import { sqip, SqipImageMetadata, SqipResult } from '../../src/sqip'
import primitive from 'sqip-plugin-primitive'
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

vi.mock('sqip-plugin-primitive')
vi.mock('sqip-plugin-blur')
vi.mock('sqip-plugin-svgo')
vi.mock('sqip-plugin-data-uri')

const mockedPrimitive = primitive as unknown as MockedClass<typeof primitive>
mockedPrimitive.prototype.apply.mockImplementation(async () =>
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
      mockedPrimitive.prototype.apply.mockImplementationOnce(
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
