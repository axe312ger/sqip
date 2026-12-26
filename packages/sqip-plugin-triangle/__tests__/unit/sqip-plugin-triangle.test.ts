import { vi, type MockedFunction } from 'vitest'
import { execa } from 'execa'
import { constants } from 'fs'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'

import sharp from 'sharp'

import TrianglePlugin from '../../src/sqip-plugin-triangle'
import { SqipImageMetadata, mockedMetadata } from 'sqip'

const triangleMockedMetadata: SqipImageMetadata = {
  ...mockedMetadata,
  type: 'pixel'
}

vi.mock('execa')
vi.mock('fs/promises')
vi.mock('os', async () => {
  const actual = await vi.importActual<typeof os>('os')
  return {
    ...actual,
    default: {
      ...actual,
      platform: vi.fn(() => 'unknownOS'),
      arch: vi.fn(() => 'nonExistingArch'),
      cpus: () => [1]
    },
    platform: vi.fn(() => 'unknownOS'),
    arch: vi.fn(() => 'nonExistingArch'),
    cpus: () => [1]
  }
})

const mockedExeca = execa as unknown as MockedFunction<typeof execa>
mockedExeca.mockImplementation((() => {
  return {
    stdout:
      '<svg viewBox="0 0 1024 768"><path fill="#fff" d="M300,188 L0,188 L174,146 L300,188"/></svg>'
  }
}) as any)

const mockedFsAccess = fs.access as MockedFunction<typeof fs.access>

const mockedFsReadFile = fs.readFile as MockedFunction<typeof fs.readFile>
mockedFsReadFile.mockImplementation(() =>
  Promise.resolve(
    Buffer.from(
      '<svg viewBox="0 0 1024 768"><path fill="#fff" d="M300,188 L0,188 L174,146 L300,188"/></svg>'
    )
  )
)

mockedFsAccess.mockImplementation(async () =>
  Promise.reject(new Error('Mocked: Binary not available'))
)

const TMP_DIR = path.join('tmp', 'triangle-mocked')
const mockedMkdtemp = fs.mkdtemp as MockedFunction<typeof fs.mkdtemp>
const mockedRm = fs.rm as MockedFunction<typeof fs.rm>
mockedMkdtemp.mockResolvedValue(TMP_DIR)
const mockedOsArch = os.arch as MockedFunction<typeof os.arch>
const mockedOsPlatform = os.platform as MockedFunction<typeof os.platform>

const proccessExitSpy = vi
  .spyOn(process, 'exit')
  .mockImplementation(() => undefined as never)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['triangle']
}

describe('checkForTriangle', () => {
  const trianglePlugin = new TrianglePlugin({
    pluginOptions: {},
    options: {},
    sqipConfig: mockedConfig
  })

  afterEach(() => {
    mockedExeca.mockClear()
    mockedFsAccess.mockClear()
    mockedOsArch.mockClear()
    mockedOsPlatform.mockClear()
    proccessExitSpy.mockClear()
  })

  afterAll(() => {
    proccessExitSpy.mockRestore()
  })

  test('prefers the bundled Linux ARM64 executable over PATH', async () => {
    mockedOsPlatform.mockReturnValueOnce('linux')
    mockedOsArch.mockReturnValueOnce('arm64')
    mockedFsAccess.mockImplementationOnce(async () => Promise.resolve())

    await trianglePlugin.checkForTriangle()

    expect(mockedFsAccess).toHaveBeenCalledWith(
      expect.stringMatching(/triangle-linux-arm64$/),
      constants.X_OK
    )
    expect(global.process.exit).not.toHaveBeenCalled()
    expect(mockedExeca).not.toHaveBeenCalled()
  })

  test('uses where for Windows', async () => {
    mockedOsPlatform.mockImplementationOnce(() => 'win32')
    await trianglePlugin.checkForTriangle()
    expect(mockedExeca).toHaveBeenCalledWith('where', ['triangle'])
    expect(mockedFsAccess.mock.calls[0][0]).toMatch(/\.exe$/)
  })

  test('uses the shell PATH lookup when the Linux ARM64 bundle is unavailable', async () => {
    mockedOsPlatform.mockReturnValueOnce('linux')
    mockedOsArch.mockReturnValueOnce('arm64')

    await trianglePlugin.checkForTriangle()

    expect(mockedFsAccess).toHaveBeenCalledWith(
      expect.stringMatching(/triangle-linux-arm64$/),
      constants.X_OK
    )
    expect(mockedExeca).toHaveBeenCalledWith('sh', [
      '-c',
      'command -v triangle'
    ])
  })

  test('bundled executable does not exist but triangle is globally installed', async () => {
    await expect(trianglePlugin.checkForTriangle()).resolves.toBeUndefined()
  })

  test('bundled executable does not exist, triangle not installed globally', async () => {
    mockedExeca.mockImplementationOnce(() => {
      throw new Error('not installed')
    })

    await expect(
      trianglePlugin.checkForTriangle()
    ).rejects.toThrowErrorMatchingSnapshot()
  })
})

describe('runTriangle', () => {
  // Source: https://www.mjt.me.uk/posts/smallest-png/
  const fileContent = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAAA1BMVEW10NBjBBbqAAAAH0lEQVRoge3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==',
    'base64'
  )

  afterEach(() => {
    mockedExeca.mockClear()
  })

  test('executes triangle with default config', async () => {
    const trianglePlugin = new TrianglePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await trianglePlugin.apply(fileContent, { ...triangleMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(2)
    const args = (mockedExeca.mock.calls[1][1] as string[]) || []
    args[1] = 'mocked'
    args[args.length - 1] = 'mocked'
    expect(args).toMatchSnapshot()
  })

  test('executes triangle with custom config, applying default number of triangles', async () => {
    const trianglePlugin = new TrianglePlugin({
      pluginOptions: { nf: 1 },
      options: {},

      sqipConfig: mockedConfig
    })
    await trianglePlugin.apply(fileContent, { ...triangleMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(2)
    const args = (mockedExeca.mock.calls[1][1] as string[]) || []
    args[1] = 'mocked'
    args[args.length - 1] = 'mocked'
    expect(args).toMatchSnapshot()
  })

  test('executes triangle with landscape dimensions', async () => {
    const trianglePlugin = new TrianglePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await trianglePlugin.apply(fileContent, {
      ...triangleMockedMetadata,
      width: 600,
      height: 300
    })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(2)
    const args = (mockedExeca.mock.calls[1][1] as string[]) || []
    args[1] = 'mocked'
    args[args.length - 1] = 'mocked'
    expect(args).toMatchSnapshot()
  })

  test('allows hex as value for background', async () => {
    const trianglePlugin = new TrianglePlugin({
      pluginOptions: {
        bg: '#654321'
      },
      options: {},
      sqipConfig: mockedConfig
    })
    await trianglePlugin.apply(fileContent, { ...triangleMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(2)
    const args = (mockedExeca.mock.calls[1][1] as string[]) || []
    args[1] = 'mocked'
    args[args.length - 1] = 'mocked'
    expect(args).toMatchSnapshot()
  })
})

test('cliOptions returns array of option definitions', () => {
  expect(Array.isArray(TrianglePlugin.cliOptions)).toBe(true)
  expect(TrianglePlugin.cliOptions.length).toBeGreaterThan(0)
})

test('throws when input is svg', async () => {
  const plugin = new TrianglePlugin({
    pluginOptions: {},
    options: {},
    sqipConfig: mockedConfig
  })
  const svgMetadata: SqipImageMetadata = {
    ...triangleMockedMetadata,
    type: 'svg'
  }
  await expect(plugin.apply(Buffer.from('test'), svgMetadata)).rejects.toThrow(
    'raster image'
  )
})

describe('triangle options', () => {
  const fileContent = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAAA1BMVEW10NBjBBbqAAAAH0lEQVRoge3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==',
    'base64'
  )

  afterEach(() => {
    mockedExeca.mockClear()
  })

  const run = async (pluginOptions: Record<string, unknown>) => {
    const plugin = new TrianglePlugin({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...triangleMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)
    const args = (mockedExeca.mock.calls[1][1] as string[]) || []
    const arg = (flag: string) => args[args.indexOf(flag) + 1]
    return { result: result.toString(), metadata, args, arg }
  }

  test('passes every numeric option to triangle', async () => {
    const { arg } = await run({
      bl: 3,
      nf: 1,
      bf: 2,
      ef: 7,
      pr: 0.1,
      pth: 11,
      pts: 12,
      so: 13,
      wf: 1,
      st: 2
    })

    expect(arg('-bl')).toBe('3')
    expect(arg('-nf')).toBe('1')
    expect(arg('-bf')).toBe('2')
    expect(arg('-ef')).toBe('7')
    expect(arg('-pr')).toBe('0.1')
    expect(arg('-pth')).toBe('11')
    expect(arg('-pts')).toBe('12')
    expect(arg('-so')).toBe('13')
    expect(arg('-wf')).toBe('1')
    expect(arg('-st')).toBe('2')
  })

  test('boolean flags are omitted by default', async () => {
    const { args } = await run({})
    expect(args).not.toContain('-sl')
    expect(args).not.toContain('-gr')
    expect(args).not.toContain('-web')
  })

  test('the binary receives the input converted to PNG', async () => {
    const webp = await sharp(fileContent).webp().toBuffer()
    vi.mocked(fs.writeFile).mockClear()
    const plugin = new TrianglePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await plugin.apply(webp, { ...triangleMockedMetadata })
    const args = mockedExeca.mock.calls[1][1] as string[]
    const input = args[args.indexOf('-in') + 1]
    expect(input).toMatch(/\.png$/)
    const [file, data] = vi.mocked(fs.writeFile).mock.calls[0]
    expect(file).toBe(input)
    expect((await sharp(data as Buffer).metadata()).format).toBe('png')
  })

  test('undecodable input fails with a clear decode error', async () => {
    const plugin = new TrianglePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await expect(
      plugin.apply(Buffer.from('not an image'), { ...triangleMockedMetadata })
    ).rejects.toThrow(/could not decode the input image/)
  })

  test('web option is not supported and never passed', async () => {
    const { args } = await run({ web: true } as never)
    expect(args).not.toContain('-web')
  })

  test('throws a clear error when the binary writes empty output', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.resolve(Buffer.alloc(0))
    )
    await expect(run({})).rejects.toThrow(/empty output/)
  })

  test('throws a clear error when the binary writes only whitespace', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.resolve(Buffer.from(' \n\t  \n'))
    )
    await expect(run({})).rejects.toThrow(/empty output/)
  })

  test('throws a clear error when the binary writes only an xml header and doctype', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.resolve(
        Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE svg>\n')
      )
    )
    await expect(run({})).rejects.toThrow(/empty output/)
  })

  test.each([
    '<?xml version="1.0"?>\n<!-- nothing here -->\n',
    '<!-- <svg></svg> -->'
  ])(
    'throws a clear error when the output has no svg element: %j',
    async (out) => {
      mockedFsReadFile.mockImplementationOnce(() =>
        Promise.resolve(Buffer.from(out))
      )
      await expect(run({})).rejects.toThrow(/Triangle produced empty output/)
    }
  )

  test('throws a clear error when the binary writes no output file', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.reject(
        Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' })
      )
    )
    await expect(run({})).rejects.toThrow(/Triangle produced empty output/)
  })

  test('other read errors are not hidden as empty output', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.reject(
        Object.assign(new Error('EACCES: denied'), { code: 'EACCES' })
      )
    )
    await expect(run({})).rejects.toThrow(/EACCES/)
  })

  test('boolean flags are passed when enabled', async () => {
    const { args } = await run({ sl: true, gr: true })
    expect(args).toContain('-sl')
    expect(args).toContain('-gr')
  })

  test('resolves palette color names for background', async () => {
    const { arg } = await run({ bg: 'DarkVibrant' })
    expect(arg('-bg')).toBe('#040201')
  })

  test('hands image over as file and reads result from file', async () => {
    const { arg } = await run({})
    const mockedWriteFile = fs.writeFile as MockedFunction<typeof fs.writeFile>

    const lastWrite = mockedWriteFile.mock.calls.at(-1)
    expect(lastWrite?.[0]).toBe(arg('-in'))
    // Written bytes are the sharp-converted PNG, not the original buffer
    expect((await sharp(lastWrite?.[1] as Buffer).metadata()).format).toBe(
      'png'
    )
    expect(arg('-out')).toMatch(/\.svg$/)
    expect(mockedFsReadFile.mock.calls.at(-1)?.[0]).toBe(arg('-out'))

    // Input and output live in a fresh temp dir that is removed recursively
    expect(arg('-in')).toBe(path.join(TMP_DIR, 'input.png'))
    expect(arg('-out')).toBe(path.join(TMP_DIR, 'output.svg'))
    expect(mockedRm).toHaveBeenCalledWith(TMP_DIR, {
      recursive: true,
      force: true
    })
  })

  test('marks result as svg and strips doctype', async () => {
    mockedFsReadFile.mockImplementationOnce(() =>
      Promise.resolve(
        Buffer.from(
          '<?xml version="1.0" ?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg viewBox="0 0 300 188"><path fill="#abc" d="M0,0 L10,10 L0,10"/></svg>'
        )
      )
    )
    const { result, metadata } = await run({})

    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
    expect(result.startsWith('<svg')).toBe(true)
    expect(result).toContain('<path')
  })
})

describe('temporary files', () => {
  const fileContent = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAAA1BMVEW10NBjBBbqAAAAH0lEQVRoge3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==',
    'base64'
  )
  const newPlugin = () =>
    new TrianglePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })

  beforeEach(() => {
    mockedExeca.mockClear()
    mockedRm.mockClear()
    mockedMkdtemp.mockReset()
    mockedMkdtemp.mockResolvedValue(TMP_DIR)
  })

  test('concurrent runs with the same filename get distinct paths', async () => {
    // Frozen clock: timestamp-based names collide for both runs
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    mockedMkdtemp
      .mockResolvedValueOnce(path.join('tmp', 'run-1'))
      .mockResolvedValueOnce(path.join('tmp', 'run-2'))
    const metadata = { ...triangleMockedMetadata, filename: 'same-name' }
    try {
      await Promise.all([
        newPlugin().apply(fileContent, { ...metadata }),
        newPlugin().apply(fileContent, { ...metadata })
      ])
    } finally {
      dateNow.mockRestore()
    }

    const runs = mockedExeca.mock.calls
      .map(([, args]) => args as string[])
      .filter((args) => args.includes('-out'))
    expect(runs).toHaveLength(2)
    const valueOf = (args: string[], flag: string) =>
      args[args.indexOf(flag) + 1]
    expect(new Set(runs.map((a) => valueOf(a, '-in'))).size).toBe(2)
    expect(new Set(runs.map((a) => valueOf(a, '-out'))).size).toBe(2)
  })

  test.each([
    [
      'write',
      () =>
        vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error('write failed'))
    ],
    [
      'exec',
      () => {
        vi.mocked(fs.access).mockResolvedValueOnce(undefined)
        vi.mocked(execa).mockRejectedValueOnce(new Error('exec failed'))
      }
    ],
    [
      'read',
      () =>
        vi.mocked(fs.readFile).mockRejectedValueOnce(new Error('read failed'))
    ]
  ])('removes the temp dir when %s fails', async (_stage, failNext) => {
    failNext()
    await expect(
      newPlugin().apply(fileContent, { ...triangleMockedMetadata })
    ).rejects.toThrow(/failed$/)
    expect(mockedRm).toHaveBeenCalledWith(TMP_DIR, {
      recursive: true,
      force: true
    })
  })
})
