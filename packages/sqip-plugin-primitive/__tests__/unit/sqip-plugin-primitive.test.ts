import { vi, type MockedFunction } from 'vitest'
import { execa } from 'execa'
import { constants } from 'fs'
import fs from 'fs/promises'
import os from 'os'

import PrimitivePlugin, {
  simplifyShapes
} from '../../src/sqip-plugin-primitive'
import { SqipImageMetadata, loadSVG, mockedMetadata } from 'sqip'

const sqipMockedMetadata: SqipImageMetadata = {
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
    stdout: '<svg viewBox="0 0 1024 768"><rect fill="#bada5500"/><g></g></svg>'
  }
}) as any)

const mockedFsAccess = fs.access as MockedFunction<typeof fs.access>

mockedFsAccess.mockImplementation(async () =>
  Promise.reject(new Error('Mocked: Binary not available'))
)
const mockedOsArch = os.arch as MockedFunction<typeof os.arch>
const mockedOsPlatform = os.platform as MockedFunction<typeof os.platform>

const proccessExitSpy = vi
  .spyOn(process, 'exit')
  .mockImplementation(() => undefined as never)

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['primitive']
}

describe('checkForPrimitive', () => {
  const primitivePlugin = new PrimitivePlugin({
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
    proccessExitSpy.mockReset()
  })

  test('prefers the bundled Linux ARM64 executable over PATH', async () => {
    mockedOsPlatform.mockReturnValueOnce('linux')
    mockedOsArch.mockReturnValueOnce('arm64')
    mockedFsAccess.mockImplementationOnce(async () => Promise.resolve())

    await primitivePlugin.checkForPrimitive()

    expect(mockedFsAccess).toHaveBeenCalledWith(
      expect.stringMatching(/primitive-linux-arm64$/),
      constants.X_OK
    )
    expect(proccessExitSpy).not.toHaveBeenCalled()
    expect(mockedExeca).not.toHaveBeenCalled()
  })

  test('uses where for Windows', async () => {
    mockedOsPlatform.mockImplementationOnce(() => 'win32')
    await primitivePlugin.checkForPrimitive()
    expect(mockedExeca).toHaveBeenCalledWith('where', ['primitive'])
    expect(mockedFsAccess.mock.calls[0][0]).toMatch(/\.exe$/)
  })

  test('uses the shell PATH lookup when the Linux ARM64 bundle is unavailable', async () => {
    mockedOsPlatform.mockReturnValueOnce('linux')
    mockedOsArch.mockReturnValueOnce('arm64')

    await primitivePlugin.checkForPrimitive()

    expect(mockedFsAccess).toHaveBeenCalledWith(
      expect.stringMatching(/primitive-linux-arm64$/),
      constants.X_OK
    )
    expect(mockedExeca).toHaveBeenCalledWith('sh', [
      '-c',
      'command -v primitive'
    ])
  })

  test('bundled executable does not exist but primitive is globally installed', async () => {
    await expect(primitivePlugin.checkForPrimitive()).resolves.toBeUndefined()
    expect(proccessExitSpy).not.toHaveBeenCalled()
  })

  test('bundled executable does not exist, primitive not installed globally', async () => {
    mockedExeca.mockImplementationOnce(() => {
      throw new Error('not installed')
    })

    await expect(
      primitivePlugin.checkForPrimitive()
    ).rejects.toThrowErrorMatchingSnapshot()
  })
})

describe('runPrimitive', () => {
  // A real PNG file, because the primitive plugin pipes the buffer through
  // sharp.
  //
  // Source: https://www.mjt.me.uk/posts/smallest-png/
  const fileContent = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAAA1BMVEW10NBjBBbqAAAAH0lEQVRoge3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==',
    'base64'
  )

  afterEach(() => {
    mockedExeca.mockClear()
  })

  test('executes primitive with default config', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await primitivePlugin.apply(fileContent, { ...sqipMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(3)
    expect(mockedExeca.mock.calls[1][1]).toMatchSnapshot()
  })

  test('executes primitive with custom config, applying default number of primitives', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: { mode: 5 },
      options: {},

      sqipConfig: mockedConfig
    })
    await primitivePlugin.apply(fileContent, { ...sqipMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(3)
    expect(mockedExeca.mock.calls[1][1]).toMatchSnapshot()
  })

  test('executes primitive with landscape dimensions', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    await primitivePlugin.apply(fileContent, {
      ...sqipMockedMetadata,
      width: 600,
      height: 300
    })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(3)
    expect(mockedExeca.mock.calls[1][1]).toMatchSnapshot()
  })

  test('allows avg as value for background', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {
        background: 'avg'
      },
      options: {},
      sqipConfig: mockedConfig
    })
    await primitivePlugin.apply(fileContent, { ...sqipMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(3)
    expect(mockedExeca.mock.calls[1][1]).toMatchSnapshot()
  })

  test('allows hex as value for background', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {
        background: '#654321'
      },
      options: {},
      sqipConfig: mockedConfig
    })
    await primitivePlugin.apply(fileContent, { ...sqipMockedMetadata })
    expect(mockedExeca.mock.calls).toHaveLength(2)
    expect(mockedExeca.mock.calls[1]).toHaveLength(3)
    expect(mockedExeca.mock.calls[1][1]).toMatchSnapshot()
  })

  test('removes background rectangle when using fully transparent background', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {
        background: '#bada5500'
      },
      options: {},
      sqipConfig: mockedConfig
    })
    const res = await primitivePlugin.apply(fileContent, {
      ...sqipMockedMetadata
    })
    expect(res.toString()).toMatchSnapshot()
  })

  test('removes background rectangle when user asks for it', async () => {
    const primitivePlugin = new PrimitivePlugin({
      pluginOptions: {
        removeBackgroundElement: true
      },
      options: {},
      sqipConfig: mockedConfig
    })
    const res = await primitivePlugin.apply(fileContent, {
      ...sqipMockedMetadata
    })
    expect(res.toString()).toMatchSnapshot()
  })
})

test('cliOptions returns array of option definitions', () => {
  expect(Array.isArray(PrimitivePlugin.cliOptions)).toBe(true)
  expect(PrimitivePlugin.cliOptions.length).toBeGreaterThan(0)
})

test('throws when input is svg', async () => {
  const plugin = new PrimitivePlugin({
    pluginOptions: {},
    options: {},
    sqipConfig: mockedConfig
  })
  const svgMetadata: SqipImageMetadata = { ...sqipMockedMetadata, type: 'svg' }
  await expect(plugin.apply(Buffer.from('test'), svgMetadata)).rejects.toThrow(
    'raster image'
  )
})

describe('primitive options', () => {
  const fileContent = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAQAAAAEAAQMAAABmvDolAAAAA1BMVEW10NBjBBbqAAAAH0lEQVRoge3BAQ0AAADCoPdPbQ43oAAAAAAAAAAAvg0hAAABmmDh1QAAAABJRU5ErkJggg==',
    'base64'
  )

  afterEach(() => {
    mockedExeca.mockClear()
  })

  const run = async (pluginOptions: Record<string, unknown>) => {
    const plugin = new PrimitivePlugin({
      pluginOptions,
      options: {},
      sqipConfig: mockedConfig
    })
    const metadata = { ...sqipMockedMetadata }
    const result = await plugin.apply(fileContent, metadata)
    const call = mockedExeca.mock.calls[1] as unknown as [
      string,
      string[],
      { input: Buffer }
    ]
    const args = call[1]
    const arg = (flag: string) => args[args.indexOf(flag) + 1]
    return { result: result.toString(), metadata, arg, execaOptions: call[2] }
  }

  test('passes every option to primitive', async () => {
    const { arg } = await run({
      numberOfPrimitives: 42,
      mode: 3,
      rep: 2,
      alpha: 64,
      cores: 4,
      background: '#123456'
    })

    expect(arg('-n')).toBe('42')
    expect(arg('-m')).toBe('3')
    expect(arg('-rep')).toBe('2')
    expect(arg('-a')).toBe('64')
    expect(arg('-j')).toBe('4')
    expect(arg('-bg')).toBe('123456')
  })

  test('reads from stdin, writes to stdout and uses larger dimension as size', async () => {
    const { arg, execaOptions } = await run({})

    expect(arg('-i')).toBe('-')
    expect(arg('-o')).toBe('-')
    expect(arg('-s')).toBe('1024')
    // Image is handed over as png
    expect(execaOptions.input.subarray(1, 4).toString()).toBe('PNG')
  })

  test('resolves palette color names for background', async () => {
    const { arg } = await run({ background: 'DarkVibrant' })
    expect(arg('-bg')).toBe('040201')
  })

  test('marks result as svg', async () => {
    const { metadata } = await run({})
    expect(metadata.type).toBe('svg')
    expect(metadata.mimeType).toBe('image/svg+xml')
  })

  test('keeps and stretches solid background rectangle', async () => {
    mockedExeca.mockImplementationOnce((() => ({ stdout: '' })) as any)
    mockedExeca.mockImplementationOnce((() => ({
      stdout:
        '<svg viewBox="0 0 1024 768"><rect x="0" y="0" width="1024" height="768" fill="#bada55"/><g></g></svg>'
    })) as any)

    const { result } = await run({ background: '#bada55' })

    expect(result).toContain('fill="#bada55"')
    expect(result).toContain('width="100%"')
    expect(result).toContain('height="100%"')
  })

  test.each(['notacolor', 'ff#0000', 'a#vg', '##fff'])(
    'rejects a non-hex background %s',
    async (background) => {
      const plugin = new PrimitivePlugin({
        pluginOptions: { background },
        options: {},
        sqipConfig: mockedConfig
      })
      await expect(
        plugin.apply(fileContent, { ...sqipMockedMetadata })
      ).rejects.toThrow(/Invalid primitive background/)
    }
  )

  test('expands 4-digit transparent background and drops the rect', async () => {
    mockedExeca.mockImplementationOnce((() => ({ stdout: '' })) as any)
    mockedExeca.mockImplementationOnce((() => ({
      stdout:
        '<svg viewBox="0 0 1024 768"><rect x="0" y="0" width="1024" height="768" fill="#ff0000"/><g></g></svg>'
    })) as any)
    const { arg, result } = await run({ background: '#f000' })
    expect(arg('-bg')).toBe('ff000000')
    expect(result).not.toContain('<rect')
  })

  test('keeps rect for partial-alpha background', async () => {
    mockedExeca.mockImplementationOnce((() => ({ stdout: '' })) as any)
    mockedExeca.mockImplementationOnce((() => ({
      stdout:
        '<svg viewBox="0 0 1024 768"><rect x="0" y="0" width="1024" height="768" fill="#ff0000"/><g></g></svg>'
    })) as any)
    const { arg, result } = await run({ background: '#f008' })
    expect(arg('-bg')).toBe('ff000088')
    expect(result).toContain('<rect')
    expect(result).toContain('fill-opacity="0.533"')
  })

  test('keeps rect without fill-opacity for opaque 8-digit background', async () => {
    mockedExeca.mockImplementationOnce((() => ({ stdout: '' })) as any)
    mockedExeca.mockImplementationOnce((() => ({
      stdout:
        '<svg viewBox="0 0 1024 768"><rect x="0" y="0" width="1024" height="768" fill="#ff0000"/><g></g></svg>'
    })) as any)
    const { result } = await run({ background: '#ff0000ff' })
    expect(result).not.toContain('fill-opacity')
  })
})

describe('simplifyShapes', () => {
  const run = async (body: string, digits = 0) => {
    const loaded = await loadSVG(
      `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><g transform="scale(2) translate(0.5 0.5)">${body}</g></svg>`
    )
    simplifyShapes(loaded, digits)
    return loaded.svg.node.innerHTML.replaceAll(
      ' xmlns="http://www.w3.org/2000/svg"',
      ''
    )
  }

  test('folds all transforms into whole pixels', async () => {
    const result = await run(
      '<g transform="translate(20 10) rotate(30) scale(9 4)"><ellipse fill="#123456" fill-opacity="0.5" cx="0" cy="0" rx="1" ry="1"></ellipse></g><polygon fill="#abcdef" points="1,2 30.2,4 5,60"></polygon><g transform="translate(20 10) rotate(90) scale(4 2)"><rect fill="#fff" x="-0.5" y="-0.5" width="1" height="1"></rect></g>'
    )
    expect(result).toMatch(
      /^<ellipse cx="41" cy="21" rx="18" ry="8" transform="rotate\(30 41 21\)" fill="#123456" fill-opacity="0.5"/
    )
    expect(result).toContain('<polygon points="3,5 61,9 11,121" fill="#abcdef"')
    expect(result).toContain(
      '<rect x="37" y="19" width="8" height="4" transform="rotate(90 41 21)" fill="#fff"'
    )
    expect(result).not.toContain('<g')
  })

  test('keeps small shapes visible and more digits for small images', async () => {
    const shape = '<ellipse cx="1" cy="1" rx="0.1" ry="9"></ellipse>'
    expect(await run(shape)).toContain('rx="1" ry="18"')
    expect(await run(shape, 1)).toContain('rx="0.2" ry="18"')
  })

  test('leaves modes with curves alone', async () => {
    expect(await run('<path d="M0 0Q1 2 3 4" stroke="#123"></path>')).toContain(
      '<g transform="scale(2) translate(0.5 0.5)">'
    )
  })
})
