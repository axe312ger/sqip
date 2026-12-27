import { vi, type MockedFunction } from 'vitest'
import clipboard from 'clipboardy'
import { fstatSync } from 'fs'
import { sqip, resolvePlugins } from 'sqip'
import sqipCLI from '../../src/sqip-cli'

import semver from 'semver'

vi.mock('clipboardy', () => ({ default: { write: vi.fn() } }))

vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>()
  return { ...actual, fstatSync: vi.fn(actual.fstatSync) }
})

const mockedFstatSync = fstatSync as MockedFunction<typeof fstatSync>

vi.mock('sqip', () => ({
  defaultPlugins: [
    { name: 'shapes', options: { numberOfShapes: 8 } },
    'blur',
    { name: 'svgo', options: { colorLevels: 16 } },
    'data-uri'
  ],
  sqip: vi.fn(async () => []),
  resolvePlugins: vi.fn(() => [
    {
      name: 'mocked',
      Plugin: {
        cliOptions: [
          {
            name: 'mocked-plugin-option',
            type: Boolean,
            description: 'This is mocked'
          }
        ]
      }
    }
  ])
}))

const mockedSqip = sqip as MockedFunction<typeof sqip>
const mockedResolvePlugins = resolvePlugins as MockedFunction<
  typeof resolvePlugins
>

const logSpy = vi.spyOn(global.console, 'log').mockImplementation(() => null)
const errorSpy = vi
  .spyOn(global.console, 'error')
  .mockImplementation(() => null)

const proccessExitSpy = vi
  .spyOn(process, 'exit')
  .mockImplementation(() => undefined as never)

const originalArgv = process.argv

type StdinKind = 'fifo' | 'file' | 'socket' | 'tty'

// Fakes the result of fstatSync(0), so tests do not depend on what is attached
// to the stdin of the test runner itself.
function mockStdinKind(kind: StdinKind) {
  mockedFstatSync.mockReturnValue({
    isFIFO: () => kind === 'fifo',
    isFile: () => kind === 'file',
    isSocket: () => kind === 'socket'
  } as ReturnType<typeof fstatSync>)
}

describe('sqip-plugin-cli', () => {
  beforeEach(() => {
    mockStdinKind('tty')
  })

  const previousExitCode = process.exitCode
  afterEach(() => {
    process.exitCode = previousExitCode
    vi.mocked(clipboard.write).mockClear()
    logSpy.mockClear()
    errorSpy.mockClear()
    proccessExitSpy.mockClear()
    mockedSqip.mockClear()
    mockedResolvePlugins.mockClear()
    mockedFstatSync.mockReset()
    process.argv = originalArgv
  })

  afterAll(() => {
    logSpy.mockReset()
    errorSpy.mockReset()
    proccessExitSpy.mockReset()
  })

  it('no args: show help and require input option', async () => {
    process.argv = ['', '']

    await sqipCLI()

    expect(mockedSqip).not.toHaveBeenCalled()
    expect(mockedResolvePlugins.mock.calls).toMatchSnapshot('resolve')
    expect(logSpy.mock.calls[0][0]).toMatch(/-h.*Show help/)
    expect(logSpy.mock.calls[0][0]).toMatch(/-p.*One or more plugins/)
    expect(logSpy.mock.calls[0][0]).toMatch(
      /--output.*Define the path of the resulting file/
    )
    expect(logSpy.mock.calls[0][0]).toMatch(/Examples/)
    expect(errorSpy).toHaveBeenCalledWith(
      '\nPlease provide the following arguments: input'
    )
    expect(global.process.exit).toHaveBeenCalledWith(1)
  })

  it('--version: show version', async () => {
    process.argv = ['', '', '--version']

    await sqipCLI()

    expect(mockedSqip).not.toHaveBeenCalled()
    expect(mockedResolvePlugins.mock.calls).toMatchSnapshot('resolve')
    expect(semver.valid(logSpy.mock.calls[0][0])).toBe(logSpy.mock.calls[0][0])
    expect(errorSpy.mock.calls).toMatchSnapshot('error')
    expect(global.process.exit).toHaveBeenCalledWith(0)
  })

  it('--help: show help', async () => {
    process.argv = ['', '', '--help']

    await sqipCLI()

    expect(mockedSqip).not.toHaveBeenCalled()
    expect(mockedResolvePlugins.mock.calls).toMatchSnapshot('resolve')
    expect(logSpy.mock.calls[0][0]).toMatch(/-h.*Show help/)
    expect(logSpy.mock.calls[0][0]).toMatch(/-p.*One or more plugins/)
    expect(logSpy.mock.calls[0][0]).toMatch(
      /--output.*Define the path of the resulting file/
    )
    expect(logSpy.mock.calls[0][0]).toMatch(/Examples/)
    expect(errorSpy.mock.calls).toMatchSnapshot('error')
    expect(global.process.exit).toHaveBeenCalledWith(0)
  })

  it('throws on missing input', async () => {
    process.argv = ['', '']

    await sqipCLI()

    expect(errorSpy.mock.calls).toMatchSnapshot('error')
    expect(mockedSqip).not.toHaveBeenCalled()
  })

  it('passes all given args to library', async () => {
    process.argv = [
      '',
      '',
      '-p',
      'shapes',
      'blur',
      'svgo',
      '-i',
      'mocked-image.jpg',
      '-o',
      '/tmp/mocked-image.svg'
    ]

    await sqipCLI()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(mockedSqip).toHaveBeenCalled()
    expect(mockedSqip.mock.calls).toMatchSnapshot()
  })

  it('parses plugin-specific options from CLI args', async () => {
    process.argv = [
      '',
      '',
      '-i',
      'mocked-image.jpg',
      '--mocked-mocked-plugin-option'
    ]

    await sqipCLI()

    expect(mockedSqip).toHaveBeenCalled()
    const callArgs = mockedSqip.mock.calls[0][0]
    const mockedPlugin = callArgs.plugins?.find(
      (p: { name: string }) => p.name === 'mocked'
    ) as { name: string; options: Record<string, unknown> } | undefined
    expect(mockedPlugin).toBeDefined()
    expect(mockedPlugin?.options).toEqual({ 'mocked-plugin-option': true })
  })

  it('rejects unknown options', async () => {
    process.argv = ['', '', '-i', 'mocked-image.jpg', '--widht', '100']

    await sqipCLI()

    expect(mockedSqip).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith('Unknown option: --widht')
    expect(proccessExitSpy).toHaveBeenCalledWith(1)
  })

  it('stores results in the current folder by default', async () => {
    process.argv = ['', '', '-i', '/some/images/*.jpg']

    await sqipCLI()

    expect(mockedSqip.mock.calls[0][0].output).toBe(process.cwd())
  })

  it('handles resolvePlugins errors gracefully', async () => {
    mockedResolvePlugins.mockRejectedValueOnce(new Error('plugin not found'))
    process.argv = ['', '', '-i', 'mocked-image.jpg']

    // process.exit is mocked so execution continues past the catch block,
    // causing a secondary TypeError. We only care that the error was reported.
    await sqipCLI().catch(() => {})

    expect(errorSpy).toHaveBeenCalled()
    expect(proccessExitSpy).toHaveBeenCalledWith(1)
  })

  it('handles sqip errors gracefully', async () => {
    mockedSqip.mockRejectedValueOnce(new Error('test error'))
    process.argv = ['', '', '-i', 'mocked-image.jpg']

    await sqipCLI()

    expect(errorSpy).toHaveBeenCalled()
    expect(process.exitCode).toBe(1)
    expect(proccessExitSpy).not.toHaveBeenCalled()
  })

  describe('--copy', () => {
    const content = Buffer.from('<svg><title>café</title></svg>')

    beforeEach(() => {
      process.argv = ['', '', '-i', 'input.jpg', '--copy']
    })

    async function svgResult() {
      const { mockedMetadata } =
        await vi.importActual<typeof import('sqip')>('sqip')
      return { content, metadata: mockedMetadata }
    }

    it('copies the resulting SVG as text', async () => {
      mockedSqip.mockResolvedValueOnce(await svgResult())
      await sqipCLI()

      expect(clipboard.write).toHaveBeenCalledExactlyOnceWith(
        content.toString()
      )
    })

    it.each([
      Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><svg/>'),
      Buffer.from('<svg>café</svg>', 'latin1')
    ])(
      'rejects non-UTF-8 SVG without writing to the clipboard',
      async (bytes) => {
        mockedSqip.mockResolvedValueOnce({
          ...(await svgResult()),
          content: bytes
        })
        await sqipCLI()

        expect(clipboard.write).not.toHaveBeenCalled()
        expect(process.exitCode).toBe(1)
      }
    )

    it('rejects unknown non-SVG content', async () => {
      const result = await svgResult()
      mockedSqip.mockResolvedValueOnce({
        content: Buffer.from('not an image'),
        metadata: { ...result.metadata, type: 'unknown' }
      })
      await sqipCLI()
      expect(clipboard.write).not.toHaveBeenCalled()
      expect(process.exitCode).toBe(1)
    })

    it('leaves the clipboard alone by default', async () => {
      mockedSqip.mockResolvedValueOnce(await svgResult())
      process.argv.pop()
      await sqipCLI()

      expect(clipboard.write).not.toHaveBeenCalled()
    })

    it('reports clipboard errors', async () => {
      mockedSqip.mockResolvedValueOnce(await svgResult())
      const error = new Error('Clipboard unavailable')
      vi.mocked(clipboard.write).mockRejectedValueOnce(error)
      await sqipCLI()

      expect(errorSpy).toHaveBeenCalledWith(error)
      expect(process.exitCode).toBe(1)
      expect(proccessExitSpy).not.toHaveBeenCalled()
    })

    it.each(['multiple', 'raster'])('rejects %s results', async (kind) => {
      const result = await svgResult()
      mockedSqip.mockResolvedValueOnce(
        kind === 'multiple'
          ? [result, result]
          : { content, metadata: { ...result.metadata, type: 'pixel' } }
      )
      await sqipCLI()

      expect(clipboard.write).not.toHaveBeenCalled()
      expect(errorSpy).toHaveBeenCalledWith(
        new Error('--copy requires a single SVG result')
      )
      expect(process.exitCode).toBe(1)
      expect(proccessExitSpy).not.toHaveBeenCalled()
    })
  })

  describe('stdin support', () => {
    const fakeImageBuffer = Buffer.from('fake-image-data')

    const originalToArray = process.stdin.toArray
    const toArrayMock = vi.fn()

    beforeEach(() => {
      toArrayMock.mockReset()
      process.stdin.toArray = toArrayMock as typeof process.stdin.toArray
    })

    afterEach(() => {
      process.stdin.toArray = originalToArray
    })

    function mockStdin(data: Buffer, kind: StdinKind = 'fifo') {
      mockStdinKind(kind)
      toArrayMock.mockResolvedValue(data.length ? [data] : [])
    }

    it.each(['fifo', 'file', 'socket'] as const)(
      'reads input from stdin when no --input flag is given (%s)',
      async (kind) => {
        mockStdin(fakeImageBuffer, kind)
        process.argv = ['', '', '-p', 'mocked']

        await sqipCLI()

        expect(errorSpy).not.toHaveBeenCalled()
        expect(mockedSqip).toHaveBeenCalledTimes(1)
        const callArgs = mockedSqip.mock.calls[0][0]
        expect(Buffer.isBuffer(callArgs.input)).toBe(true)
        expect(callArgs.input).toEqual(fakeImageBuffer)
      }
    )

    it('concatenates multiple stdin chunks', async () => {
      mockStdinKind('fifo')
      toArrayMock.mockResolvedValue([
        Buffer.from('fake-'),
        Buffer.from('image')
      ])
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      expect(mockedSqip.mock.calls[0][0].input).toEqual(
        Buffer.from('fake-image')
      )
    })

    it('does not touch stdin when it is a terminal', async () => {
      mockStdin(fakeImageBuffer, 'tty')
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      expect(toArrayMock).not.toHaveBeenCalled()
      expect(mockedSqip).not.toHaveBeenCalled()
      expect(errorSpy).toHaveBeenCalledWith(
        '\nPlease provide the following arguments: input'
      )
      expect(proccessExitSpy).toHaveBeenCalledWith(1)
    })

    it('does not read stdin when it can not be inspected', async () => {
      mockedFstatSync.mockImplementation(() => {
        throw new Error('EBADF')
      })
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      expect(toArrayMock).not.toHaveBeenCalled()
      expect(mockedSqip).not.toHaveBeenCalled()
      expect(proccessExitSpy).toHaveBeenCalledWith(1)
    })

    it('shows help when piped stdin is empty', async () => {
      mockStdin(Buffer.alloc(0))
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      expect(toArrayMock).toHaveBeenCalled()
      expect(mockedSqip).not.toHaveBeenCalled()
      expect(logSpy.mock.calls[0][0]).toMatch(/Examples/)
      expect(errorSpy).toHaveBeenCalledWith(
        '\nPlease provide the following arguments: input'
      )
      expect(proccessExitSpy).toHaveBeenCalledWith(1)
    })

    it('--input flag takes precedence over stdin', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-i', 'mocked-image.jpg', '-p', 'mocked']

      await sqipCLI()

      expect(toArrayMock).not.toHaveBeenCalled()
      expect(mockedSqip).toHaveBeenCalled()
      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.input).toBe('mocked-image.jpg')
      expect(callArgs.outputFileName).toBeUndefined()
      expect(callArgs.print).toBe(false)
      expect(callArgs.silent).toBe(false)
    })

    it('"--input -" reads stdin even when it looks like a terminal', async () => {
      mockStdin(fakeImageBuffer, 'tty')
      process.argv = ['', '', '-i', '-', '-p', 'mocked']

      await sqipCLI()

      expect(errorSpy).not.toHaveBeenCalled()
      expect(mockedSqip).toHaveBeenCalledTimes(1)
      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.input).toEqual(fakeImageBuffer)
      expect(callArgs.outputFileName).toBe('stdin')
    })

    it('"--input -" fails without help screen when stdin is empty', async () => {
      mockStdin(Buffer.alloc(0))
      process.argv = ['', '', '-i', '-', '-p', 'mocked']

      // process.exit is mocked, so execution continues after the error.
      // We only care about the first reported error.
      await sqipCLI()

      expect(mockedSqip).not.toHaveBeenCalled()
      expect(errorSpy.mock.calls[0][0]).toBe('No image data received on stdin')
      expect(proccessExitSpy).toHaveBeenCalledWith(1)
    })

    it('defaults to printing the result silently', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.print).toBe(true)
      expect(callArgs.silent).toBe(true)
    })

    it('does not guess an output file for stdin input', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.output).toBeUndefined()
      expect(callArgs.outputFileName).toBe('stdin')
    })

    it('writes to -o without printing', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-p', 'mocked', '-o', '/tmp/out.svg']

      await sqipCLI()

      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.output).toBe('/tmp/out.svg')
      expect(callArgs.print).toBe(false)
      expect(callArgs.silent).toBe(true)
    })

    it('prints with -o when --print is given', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-p', 'mocked', '-o', '/tmp/out.svg', '--print']

      await sqipCLI()

      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.output).toBe('/tmp/out.svg')
      expect(callArgs.print).toBe(true)
    })

    it('passes width and plugin options for stdin input', async () => {
      mockStdin(fakeImageBuffer)
      process.argv = ['', '', '-w', '42', '--mocked-mocked-plugin-option']

      await sqipCLI()

      const callArgs = mockedSqip.mock.calls[0][0]
      expect(callArgs.width).toBe(42)
      expect(callArgs.plugins).toEqual([
        { name: 'mocked', options: { 'mocked-plugin-option': true } }
      ])
    })

    it('reports errors of the library for stdin input', async () => {
      mockStdin(fakeImageBuffer)
      mockedSqip.mockRejectedValueOnce(new Error('unsupported image format'))
      process.argv = ['', '', '-p', 'mocked']

      await sqipCLI()

      expect(errorSpy).toHaveBeenCalled()
      expect(process.exitCode).toBe(1)
      expect(proccessExitSpy).not.toHaveBeenCalled()
    })
  })
})
