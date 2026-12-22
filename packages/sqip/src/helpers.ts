import path from 'path'

import { SVG, registerWindow, Element } from '@svgdotjs/svg.js'
import Debug from 'debug'
import expandTilde from 'expand-tilde'
import fastGlob from 'fast-glob'
import fs from 'fs-extra'
import mime from 'mime'
import sharp from 'sharp'

import type { Palette } from '@behold/sharp-vibrant/lib/color.js'

const debug = Debug('sqip')

export const loadSVG = async (
  svg: string
): Promise<{ svg: Element; SVG: typeof SVG }> => {
  const { createSVGWindow } = await import('svgdom')
  const window = createSVGWindow()
  const document = window.document
  registerWindow(window, document)

  return { svg: SVG(svg), SVG }
}

export function isError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error
}

export async function locateFiles(input: string): Promise<string[]> {
  const enhancedInput = expandTilde(input)
  let globPattern = enhancedInput
  let isDirectory = false
  try {
    const stat = await fs.lstat(enhancedInput)

    if (stat.isFile()) {
      debug(`input ${input} is a file. Skip file search.`)
      return [enhancedInput]
    }

    if (stat.isDirectory()) {
      debug(
        `input ${input} is a directory. Enhancing with * to match all files.`
      )
      globPattern = `${path.resolve(enhancedInput)}/*`
      isDirectory = true
    }
  } catch (err) {
    if (isError(err) && err.code !== 'ENOENT') {
      throw err
    }
    // ENOENT is expected when input is a glob pattern, not a real path
  }

  // Find all files matching the enhanced glob
  let files = await fastGlob(globPattern, {
    onlyFiles: true,
    extglob: true,
    absolute: true
  })

  // A folder may hold other files, like a README, keep only images
  if (isDirectory) {
    files = files.filter((file) => mime.getType(file)?.startsWith('image/'))
  }

  // Test if files are found
  if (!files.length) {
    throw new Error(
      `Unable to find any files via ${globPattern}. Make sure the file exists.

If you are using globbing patterns, the following features are supported:

https://github.com/micromatch/micromatch#matching-features`
    )
  }

  return files
}

interface ParseColorOptions {
  palette: Palette
  color: string
  backgroundColor?: string
}

export const PALETTE_KEYS: (keyof Palette)[] = [
  'Background',
  'Vibrant',
  'DarkVibrant',
  'LightVibrant',
  'Muted',
  'DarkMuted',
  'LightMuted'
]

export function parseColor({
  palette,
  color,
  backgroundColor
}: ParseColorOptions): string {
  const swatch = palette[color]?.hex
  if (swatch) {
    return swatch
  }

  // A requested palette key may be missing entirely (e.g. blank images yield
  // no palette at all). Falling back to the detected background keeps literal
  // colors and swatches untouched while avoiding invalid CSS color names.
  if (backgroundColor && PALETTE_KEYS.includes(color)) {
    return backgroundColor
  }

  return color
}

export async function findBackgroundColor(
  imageBuffer: Buffer
): Promise<string> {
  const image = sharp(imageBuffer)
  const { width, height } = await image.metadata()

  if (!width || !height) {
    throw new Error(
      'Unable to detect image sizes for background color extraction.'
    )
  }

  // Sample edge pixels
  const edgePixels = await Promise.all([
    // Top left corner
    image
      .clone()
      .extract({ left: 0, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer(),
    // Top right corner
    image
      .clone()
      .extract({ left: width - 1, top: 0, width: 1, height: 1 })
      .raw()
      .toBuffer(),
    // Bottom left corner
    image
      .clone()
      .extract({ left: 0, top: height - 1, width: 1, height: 1 })
      .raw()
      .toBuffer(),
    // Bottom right corner
    image
      .clone()
      .extract({ left: width - 1, top: height - 1, width: 1, height: 1 })
      .raw()
      .toBuffer()
  ])

  // Process edge pixels to find the most common color including alpha channel
  const colors = edgePixels.map((pixel) => {
    // Convert raw pixel data (RGBA) to hex color, including alpha
    return '#' + pixel.toString('hex')
  })

  // Count occurrences of each color, considering the alpha channel
  const colorCount = colors.reduce<{
    [color: string]: number
  }>((acc, color) => {
    acc[color] = (acc[color] || 0) + 1
    return acc
  }, {})

  // Find the most frequent color, taking into account transparency
  return Object.keys(colorCount).reduce((a, b) =>
    colorCount[a] > colorCount[b] ? a : b
  )
}
