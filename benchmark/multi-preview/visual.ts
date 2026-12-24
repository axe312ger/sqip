// Visual diff: rasterise two SVGs with sharp (librsvg) at the preview size and compare pixels.
import sharp from 'sharp'

import { addXmlns } from './svg-tools.ts'

export const DIFF_THRESHOLD = 16

export async function rasterize(
  svg: string,
  width: number,
  height: number
): Promise<Buffer> {
  return sharp(Buffer.from(addXmlns(svg)))
    .resize(Math.round(width), Math.round(height), { fit: 'fill' })
    .flatten({ background: '#ffffff' })
    .removeAlpha()
    .raw()
    .toBuffer()
}

export interface Diff {
  /** Mean absolute RGB difference, 0–255. */
  meanAbs: number
  /** Share of pixels whose largest channel difference exceeds DIFF_THRESHOLD, in %. */
  overPct: number
}

export function diffPixels(a: Buffer, b: Buffer): Diff {
  if (a.length !== b.length) throw new Error('Raster sizes differ')
  let sum = 0
  let over = 0
  for (let i = 0; i < a.length; i += 3) {
    let max = 0
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(a[i + c] - b[i + c])
      sum += d
      if (d > max) max = d
    }
    if (max > DIFF_THRESHOLD) over++
  }
  const px = a.length / 3
  return { meanAbs: sum / a.length, overPct: (100 * over) / px }
}

export async function visualDiff(
  original: string,
  candidate: string,
  width: number,
  height: number
): Promise<Diff> {
  const [a, b] = await Promise.all([
    rasterize(original, width, height),
    rasterize(candidate, width, height)
  ])
  return diffPixels(a, b)
}
