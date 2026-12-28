import { resolve } from 'path'
import { tmpdir } from 'os'
import {
  stat,
  remove,
  readFile,
  pathExists,
  readJSON,
  readdir,
  mkdirp
} from 'fs-extra'

import { load as cheerioLoad } from 'cheerio'
import { vi } from 'vitest'
import { execa } from 'execa'
import { sqip, type SqipResult } from 'sqip'

const inputFile = resolve(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '__tests__',
  'fixtures',
  'beach.jpg'
)
const outputFile = resolve(process.cwd(), 'beach.svg')
const cliPath = resolve(__dirname, '..', '..', 'dist', 'wrapper.js')
const cliCmd = `node`

const getTmpPath = (extension: string) =>
  resolve(
    tmpdir(),
    `sqip-cli-e2e-test-${new Date().getTime()}-${Math.round(
      Math.random() * 100000
    )}${extension}`
  )

// primitive runs take over 20 s on a loaded machine
vi.setConfig({ testTimeout: 60000 })

function isValidStdout(stdout: string) {
  expect(stdout).toMatch(/Processing: \/([A-z0-9-_+.]+\/)*[A-z0-9-_]+\.jpg/)
  expect(stdout).toMatch(/Stored at: \/([A-z0-9-_+.]+\/)*[A-z0-9-_]+\.svg/)
  expect(stdout).toMatch(/originalWidth.+originalHeight.+width.+height.+type/)
  expect(stdout).toMatch(
    /Vibrant.+DarkVibrant.+LightVibrant.+Muted.+DarkMuted.+LightMuted/
  )
}

describe('cli api', () => {
  afterEach(async () => {
    // Without --output, the cli stores the result in the working directory
    await remove(outputFile)
  })

  test('no config exists programm and shows help', async () => {
    await expect(() =>
      execa(cliCmd, [cliPath], {
        stripFinalNewline: true,
        stdin: 'ignore'
      })
    ).rejects.toThrow('Please provide the following arguments: input')
  })
  test('--help shows help screen to user', async () => {
    const { stdout } = await execa(cliCmd, [cliPath, '--help'], {
      stripFinalNewline: true
    })
    // Normalize whitespace: strip ANSI codes and collapse runs of spaces
    // to a single space so output doesn't depend on terminal width
    const normalized = stdout
      // eslint-disable-next-line no-control-regex
      .replace(/\x1b\[[0-9;]*m/g, '')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ $/gm, '')
    expect(normalized).toMatchSnapshot()
  })
  test('--silent disables logging to stdout', async () => {
    const { stdout } = await execa(
      cliCmd,
      [cliPath, '--input', inputFile, '--silent', '-p', 'pixels'],
      {
        stripFinalNewline: true
      }
    )

    expect(stdout).toBe('')
  })
  test('basic svg structure is applied', async () => {
    const { stdout } = await execa(
      cliCmd,
      [cliPath, '-i', inputFile, '-p', 'pixels'],
      {
        stripFinalNewline: true
      }
    )
    isValidStdout(stdout)

    // Does the new file exist
    expect(await stat(outputFile)).toBeTruthy()

    const content = await readFile(outputFile)
    const $ = cheerioLoad(content, { xml: true })

    // File content is actually a parseable svg
    expect($('svg')).toHaveLength(1)

    await remove(outputFile)
  })
  test('-o saves file to given path', async () => {
    const tmpOutputFile = resolve(
      tmpdir(),
      `sqip-e2e-test-${new Date().getTime()}.svg`
    )

    const { stdout } = await execa(
      cliCmd,
      [cliPath, '-i', inputFile, '-o', tmpOutputFile, '-p', 'pixels'],
      {
        stripFinalNewline: true
      }
    )
    isValidStdout(stdout)

    // Does the new file exist
    expect(await stat(tmpOutputFile)).toBeTruthy()

    await remove(tmpOutputFile)
  })

  test('--version prints the version of the package', async () => {
    const { stdout } = await execa(cliCmd, [cliPath, '--version'])
    const { version } = await readJSON(
      resolve(__dirname, '..', '..', 'package.json')
    )
    expect(stdout).toBe(version)
  })

  test('default plugins create a blurred and optimized svg', async () => {
    const tmpOutputFile = getTmpPath('.svg')

    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-o',
      tmpOutputFile
    ])
    isValidStdout(stdout)

    const content = (await readFile(tmpOutputFile)).toString()
    const $ = cheerioLoad(content, { xml: true })
    expect($('svg')).toHaveLength(1)
    // Same result as the library
    const result = await sqip({ input: inputFile, silent: true })
    expect(content).toBe((result as SqipResult).content.toString())
    expect(content).toContain('<feGaussianBlur')

    await remove(tmpOutputFile)
  })

  test('plugin options are passed to plugins', async () => {
    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-p',
      'pixels',
      '--pixels-pixels',
      '4',
      '--silent',
      '--print'
    ])

    const $ = cheerioLoad(stdout, { xml: true })
    expect($('svg > g > rect')).toHaveLength(4 * 3)
  })

  test('multiple plugins can be chained', async () => {
    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-p',
      'pixels',
      '-p',
      'blur',
      '-p',
      'svgo',
      '--blur-blur',
      '5',
      '--silent',
      '--print'
    ])

    const $ = cheerioLoad(stdout, { xml: true })
    expect($('feGaussianBlur').attr('stdDeviation')).toBe('5')
    expect(stdout).not.toContain('\n')
  })

  test('--width sets the width of the result', async () => {
    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-p',
      'pixels',
      '-w',
      '100',
      '--silent',
      '--print'
    ])

    const $ = cheerioLoad(stdout, { xml: true })
    expect($('svg').attr('width')).toBe('100')
    expect($('svg').attr('height')).toBe('63')
  })

  test('--print adds the svg to the report', async () => {
    const tmpOutputFile = getTmpPath('.svg')

    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-o',
      tmpOutputFile,
      '-p',
      'pixels',
      '--print'
    ])

    isValidStdout(stdout)
    expect(stdout).toContain(
      `Resulting SVG:\n${(await readFile(tmpOutputFile)).toString()}`
    )

    await remove(tmpOutputFile)
  })

  test('--silent with --print prints nothing but the svg', async () => {
    const tmpOutputFile = getTmpPath('.svg')

    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      inputFile,
      '-o',
      tmpOutputFile,
      '-p',
      'pixels',
      '--silent',
      '--print'
    ])

    expect(stdout).toBe((await readFile(tmpOutputFile)).toString())

    await remove(tmpOutputFile)
  })

  test('--parseable-output prints plain tables without colors', async () => {
    const tmpOutputFile = getTmpPath('.svg')

    const { stdout } = await execa(
      cliCmd,
      [
        cliPath,
        '-i',
        inputFile,
        '-o',
        tmpOutputFile,
        '-p',
        'pixels',
        '--parseable-output'
      ],
      { env: { FORCE_COLOR: '1' } }
    )

    isValidStdout(stdout)
    expect(stdout).not.toMatch(/[│┌┐└┘├┤┬┴┼─]/)
    // eslint-disable-next-line no-control-regex
    expect(stdout).not.toMatch(/\x1b\[/)
    expect(stdout).toMatch(
      /^beach +1024 +640 +300 +188 +svg +image\/svg\+xml$/m
    )

    await remove(tmpOutputFile)
  })

  test('glob input stores one file per image in output directory', async () => {
    const tmpOutputDir = getTmpPath('')
    await mkdirp(tmpOutputDir)

    const { stdout } = await execa(cliCmd, [
      cliPath,
      '-i',
      resolve(inputFile, '..', '*.jpg'),
      '-o',
      tmpOutputDir,
      '-p',
      'pixels'
    ])

    expect(stdout.match(/Processing: /g)).toHaveLength(2)
    expect((await readdir(tmpOutputDir)).sort()).toEqual([
      'CMYK-example.svg',
      'beach.svg'
    ])
    for (const file of await readdir(tmpOutputDir)) {
      const $ = cheerioLoad(await readFile(resolve(tmpOutputDir, file)), {
        xml: true
      })
      expect($('svg')).toHaveLength(1)
    }

    await remove(tmpOutputDir)
  })

  test('glob input without --output stores one file per image in the current folder', async () => {
    const cwd = getTmpPath('')
    await mkdirp(cwd)

    await execa(
      cliCmd,
      [cliPath, '-i', resolve(inputFile, '..', '*.jpg'), '-p', 'pixels'],
      { cwd }
    )

    expect((await readdir(cwd)).sort()).toEqual([
      'CMYK-example.svg',
      'beach.svg'
    ])

    await remove(cwd)
  })

  test('refuses to overwrite the input image', async () => {
    const cwd = getTmpPath('')
    await mkdirp(cwd)
    const input = resolve(cwd, 'beach.svg')
    await execa(cliCmd, [cliPath, '-i', inputFile, '-p', 'pixels', '-o', input])
    const original = await readFile(input)

    const result = await execa(
      cliCmd,
      [cliPath, '-i', 'beach.svg', '-p', 'pixels'],
      { cwd, reject: false }
    )

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain('Refusing to overwrite the input image')
    expect(await readFile(input)).toEqual(original)

    await remove(cwd)
  })

  test('fails for unknown options', async () => {
    const result = await execa(
      cliCmd,
      [cliPath, '-i', inputFile, '-p', 'pixels', '--widht', '100'],
      { reject: false }
    )

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain('Unknown option: --widht')
  })

  test('fails for missing input file', async () => {
    const result = await execa(
      cliCmd,
      [cliPath, '-i', '/this/file/does/not/exist.jpg', '-p', 'pixels'],
      { reject: false }
    )

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain('Unable to find any files')
  })

  test('fails for unknown plugins', async () => {
    const result = await execa(
      cliCmd,
      [cliPath, '-i', inputFile, '-p', 'i-dont-exist'],
      { reject: false }
    )

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain(
      'Unable to load plugin "sqip-plugin-i-dont-exist"'
    )
  })

  describe('stdin', () => {
    const stdinOutputFile = resolve(process.cwd(), 'stdin.svg')

    // Ensures stdout contains nothing but a single parseable svg
    function isPlainSvg(stdout: string) {
      expect(stdout.startsWith('<svg')).toBe(true)
      expect(stdout.endsWith('</svg>')).toBe(true)
      expect(stdout).not.toMatch(/Processing:|Stored at:|originalWidth/)

      const $ = cheerioLoad(stdout, { xml: true })
      expect($('svg')).toHaveLength(1)
    }

    async function getTmpOutputFile() {
      return resolve(
        tmpdir(),
        `sqip-stdin-e2e-test-${new Date().getTime()}-${Math.round(
          Math.random() * 100000
        )}.svg`
      )
    }

    afterEach(async () => {
      // stdin input must never result in a guessed output file
      const exists = await pathExists(stdinOutputFile)
      await remove(stdinOutputFile)
      expect(exists).toBe(false)
    })

    test('shell pipe prints nothing but the SVG', async () => {
      const { stdout, stderr } = await execa(
        'cat',
        [`"${inputFile}"`, '|', cliCmd, `"${cliPath}"`, '-p', 'pixels'],
        { shell: true, stripFinalNewline: true }
      )

      isPlainSvg(stdout)
      expect(stderr).toBe('')
    })

    test('shell redirection is read as stdin', async () => {
      const { stdout } = await execa(cliCmd, [cliPath, '-p', 'pixels'], {
        stdin: { file: inputFile },
        stripFinalNewline: true
      })

      isPlainSvg(stdout)
    })

    test('input written by a parent node process is read as stdin', async () => {
      const { stdout } = await execa(cliCmd, [cliPath, '-p', 'pixels'], {
        input: await readFile(inputFile),
        stripFinalNewline: true
      })

      isPlainSvg(stdout)
    })

    test('"--input -" reads from stdin', async () => {
      const { stdout } = await execa(
        cliCmd,
        [cliPath, '-i', '-', '-p', 'pixels'],
        {
          input: await readFile(inputFile),
          stripFinalNewline: true
        }
      )

      isPlainSvg(stdout)
    })

    test('result equals the one of file input', async () => {
      const tmpOutputFile = await getTmpOutputFile()

      await execa(cliCmd, [
        cliPath,
        '-i',
        inputFile,
        '-o',
        tmpOutputFile,
        '-p',
        'pixels',
        '--silent'
      ])
      const { stdout } = await execa(cliCmd, [cliPath, '-p', 'pixels'], {
        input: await readFile(inputFile),
        stripFinalNewline: true
      })

      expect(stdout).toBe((await readFile(tmpOutputFile)).toString())

      await remove(tmpOutputFile)
    })

    test('output can be piped into another process', async () => {
      const { stdout } = await execa(
        'cat',
        [
          `"${inputFile}"`,
          '|',
          cliCmd,
          `"${cliPath}"`,
          '-p',
          'pixels',
          '|',
          'head',
          '-c',
          '4'
        ],
        { shell: true, stripFinalNewline: true }
      )

      expect(stdout).toBe('<svg')
    })

    test('-o writes file to given path and prints nothing', async () => {
      const tmpOutputFile = await getTmpOutputFile()

      const { stdout } = await execa(
        cliCmd,
        [cliPath, '-p', 'pixels', '-o', tmpOutputFile],
        {
          input: await readFile(inputFile),
          stripFinalNewline: true
        }
      )

      expect(stdout).toBe('')

      const content = await readFile(tmpOutputFile)
      const $ = cheerioLoad(content, { xml: true })
      expect($('svg')).toHaveLength(1)

      await remove(tmpOutputFile)
    })

    test('-o with --print writes file and prints the SVG', async () => {
      const tmpOutputFile = await getTmpOutputFile()

      const { stdout } = await execa(
        cliCmd,
        [cliPath, '-p', 'pixels', '-o', tmpOutputFile, '--print'],
        {
          input: await readFile(inputFile),
          stripFinalNewline: true
        }
      )

      isPlainSvg(stdout)
      expect(stdout).toBe((await readFile(tmpOutputFile)).toString())

      await remove(tmpOutputFile)
    })

    test('--input takes precedence over stdin', async () => {
      const tmpOutputFile = await getTmpOutputFile()

      const { stdout } = await execa(
        cliCmd,
        [cliPath, '-i', inputFile, '-o', tmpOutputFile, '-p', 'pixels'],
        {
          input: 'this is not an image',
          stripFinalNewline: true
        }
      )

      isValidStdout(stdout)

      await remove(tmpOutputFile)
    })

    test('fails for data which is not an image', async () => {
      const result = await execa(cliCmd, [cliPath, '-p', 'pixels'], {
        input: 'this is not an image',
        reject: false
      })

      expect(result.exitCode).toBe(1)
      expect(result.stdout).not.toContain('<svg')
    })

    test('empty stdin shows help', async () => {
      const result = await execa(cliCmd, [cliPath, '-p', 'pixels'], {
        input: '',
        reject: false
      })

      expect(result.exitCode).toBe(1)
      expect(result.stderr).toContain(
        'Please provide the following arguments: input'
      )
    })

    test('"--input -" with empty stdin fails with a clear message', async () => {
      const result = await execa(cliCmd, [cliPath, '-i', '-', '-p', 'pixels'], {
        input: '',
        reject: false
      })

      expect(result.exitCode).toBe(1)
      expect(result.stderr).toBe('No image data received on stdin')
      expect(result.stdout).toBe('')
    })
  })
})
