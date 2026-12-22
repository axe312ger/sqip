import { basename, resolve } from 'path'
import { tmpdir } from 'os'
import fs, { readFile } from 'fs-extra'
import sharp from 'sharp'

import {
  loadSVG,
  locateFiles,
  parseColor,
  findBackgroundColor
} from '../../src/helpers'

const DIR_ROOT = resolve(__dirname, '../../../..')
const DIR_FIXTURES = resolve(DIR_ROOT, '__tests__', 'fixtures')

const FILE_JPG = resolve(DIR_FIXTURES, 'beach.jpg')
const FILE_SVG = resolve(DIR_FIXTURES, 'beach-sqip.svg')
const FILE_TRANSPARENT = resolve(DIR_FIXTURES, 'transparent-background.png')

test('loadSVG', async () => {
  const svgContentBuffer = await readFile(FILE_SVG)
  const { svg } = await loadSVG(svgContentBuffer.toString())
  expect(svg).toBeDefined()
})

const cleanResultArray = (results: string[]) =>
  results.map((result) => result.replace(DIR_ROOT, ''))

describe('locateFiles', () => {
  test('invalid directory or files yields empty array', async () => {
    await expect(
      locateFiles('/foo/bar/baz')
    ).rejects.toThrowErrorMatchingSnapshot()
  })
  test('invalid glob', async () => {
    await expect(
      locateFiles('/foo/bar/baz/*')
    ).rejects.toThrowErrorMatchingSnapshot()
  })
  test('single file', async () => {
    const result = await locateFiles(FILE_JPG)
    expect(result).toHaveLength(1)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
  test('whole directory without glob', async () => {
    const result = await locateFiles(DIR_FIXTURES)
    expect(result).toHaveLength(4)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
  test('whole directory skips non-image files', async () => {
    const dir = await fs.mkdtemp(resolve(tmpdir(), 'sqip-locate-test-'))
    try {
      await fs.copyFile(FILE_JPG, resolve(dir, 'beach.jpg'))
      await fs.writeFile(resolve(dir, 'README.md'), '# not an image')
      const result = await locateFiles(dir)
      expect(result.map((file) => basename(file))).toEqual(['beach.jpg'])
    } finally {
      await fs.remove(dir)
    }
  })
  test('whole directory with glob "*"', async () => {
    const result = await locateFiles(`${DIR_FIXTURES}/*`)
    expect(result).toHaveLength(4)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
  test('whole directory with glob "*.{jpg,jpeg}"', async () => {
    const result = await locateFiles(`${DIR_FIXTURES}/*.{jpg,jpeg}`)
    expect(result).toHaveLength(2)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
  test('subdirectory glob "**/*"', async () => {
    const result = await locateFiles(`${resolve(DIR_FIXTURES, '..')}/**/*`)
    expect(result).toHaveLength(4)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
  test('expandes tilde in glob "~+/__tests__/fixtures"', async () => {
    const result = await locateFiles(`~+/__tests__/fixtures`)
    expect(result).toHaveLength(4)
    expect(cleanResultArray(result)).toMatchSnapshot()
  })
})

describe('parseColor', () => {
  test('returns hex from palette when key exists', () => {
    const palette = {
      Vibrant: { hex: '#ff0000' }
    } as any
    expect(parseColor({ palette, color: 'Vibrant' })).toBe('#ff0000')
  })

  test('falls back to color string when key is not in palette', () => {
    const palette = {} as any
    expect(parseColor({ palette, color: '#00ff00' })).toBe('#00ff00')
  })

  test('falls back to color string when palette entry has no hex', () => {
    const palette = {
      Muted: null
    } as any
    expect(parseColor({ palette, color: 'Muted' })).toBe('Muted')
  })

  test('uses the detected background when a requested palette key is missing', () => {
    const palette = {} as any
    expect(
      parseColor({ palette, color: 'Muted', backgroundColor: '#ffffffff' })
    ).toBe('#ffffffff')
  })

  test('keeps literal colors even when a background fallback is provided', () => {
    const palette = {} as any
    expect(
      parseColor({ palette, color: '#00ff00', backgroundColor: '#ffffffff' })
    ).toBe('#00ff00')
  })

  test('keeps the swatch hex over the background fallback', () => {
    const palette = {
      Vibrant: { hex: '#ff0000' }
    } as any
    expect(
      parseColor({ palette, color: 'Vibrant', backgroundColor: '#ffffffff' })
    ).toBe('#ff0000')
  })
})

describe('findBackgroundColor', () => {
  test('detects background color from a JPEG', async () => {
    const buffer = await readFile(FILE_JPG)
    const color = await findBackgroundColor(buffer)
    expect(color).toMatch(/^#[0-9a-f]+$/i)
  })

  test('detects transparent background from a PNG with alpha', async () => {
    const buffer = await readFile(FILE_TRANSPARENT)
    const color = await findBackgroundColor(buffer)
    // Transparent backgrounds have alpha < ff in the hex color
    expect(color).toMatch(/^#[0-9a-f]+$/i)
    // The alpha byte should indicate transparency (00)
    expect(color.slice(7, 9)).toBe('00')
  })
})

describe('findBackgroundColor with generated images', () => {
  const RED = [255, 0, 0]
  const GREEN = [0, 255, 0]
  const BLUE = [0, 0, 255]

  // Creates a 4x4 png filled with one color and individually colored corners
  async function createImage({
    fill,
    topLeft = fill,
    topRight = fill,
    bottomLeft = fill,
    bottomRight = fill
  }: {
    fill: number[]
    topLeft?: number[]
    topRight?: number[]
    bottomLeft?: number[]
    bottomRight?: number[]
  }) {
    const size = 4
    const pixels = Array.from({ length: size * size }, () => fill)
    pixels[0] = topLeft
    pixels[size - 1] = topRight
    pixels[size * (size - 1)] = bottomLeft
    pixels[size * size - 1] = bottomRight

    return sharp(Buffer.from(pixels.flat()), {
      raw: { width: size, height: size, channels: 3 }
    })
      .png()
      .toBuffer()
  }

  test('returns the color of a solid image', async () => {
    const buffer = await createImage({ fill: GREEN })
    expect(await findBackgroundColor(buffer)).toBe('#00ff00')
  })

  test('returns the most common color of the four corners', async () => {
    const buffer = await createImage({
      fill: RED,
      topLeft: GREEN,
      topRight: BLUE,
      bottomLeft: BLUE,
      bottomRight: BLUE
    })
    expect(await findBackgroundColor(buffer)).toBe('#0000ff')
  })

  test('takes the top right corner into account', async () => {
    // The inner pixels are red and must not be used as corner
    const buffer = await createImage({
      fill: RED,
      topLeft: GREEN,
      topRight: BLUE,
      bottomLeft: BLUE,
      bottomRight: RED
    })
    expect(await findBackgroundColor(buffer)).toBe('#0000ff')
  })
})
