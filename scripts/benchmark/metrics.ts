import { gzipSync } from 'node:zlib'
import sharp from 'sharp'

// Compare packed 8-bit RGB on a white matte, including transparent SVGs.
export async function rasterize(
  input: Buffer | string,
  width: number,
  height: number
): Promise<Buffer> {
  // Its own step: sharp resizes before it rotates within one pipeline
  const upright =
    typeof input === 'string'
      ? input
      : ((await sharp(input).metadata()).orientation ?? 1) > 1
        ? await sharp(input).autoOrient().toBuffer()
        : input
  return sharp(upright)
    .toColourspace('srgb')
    .flatten({ background: '#fff' })
    .resize(width, height, { fit: 'fill' })
    .raw()
    .toBuffer()
}

export function rmse(a: Uint8Array, b: Uint8Array): number {
  if (!a.length || a.length !== b.length) {
    throw new RangeError('RMSE requires equally sized, nonempty RGB buffers')
  }
  let squaredError = 0
  for (let i = 0; i < a.length; i++) squaredError += (a[i] - b[i]) ** 2
  return Math.sqrt(squaredError / a.length)
}

const luminance = (rgb: Uint8Array, i: number): number =>
  0.299 * rgb[i] + 0.587 * rgb[i + 1] + 0.114 * rgb[i + 2]

export function ssim(
  a: Uint8Array,
  b: Uint8Array,
  width: number,
  height: number
): number {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    a.length !== width * height * 3 ||
    b.length !== a.length
  ) {
    throw new RangeError(
      'SSIM requires two RGB buffers matching width and height'
    )
  }
  const c1 = (0.01 * 255) ** 2
  const c2 = (0.03 * 255) ** 2
  let total = 0
  let windows = 0
  // Uniform, nonoverlapping 8×8 windows; include partial edge windows.
  for (let top = 0; top < height; top += 8) {
    for (let left = 0; left < width; left += 8) {
      let sumA = 0
      let sumB = 0
      let sumAA = 0
      let sumBB = 0
      let sumAB = 0
      let n = 0
      for (let y = top; y < Math.min(top + 8, height); y++) {
        for (let x = left; x < Math.min(left + 8, width); x++) {
          const i = (y * width + x) * 3
          const lumaA = luminance(a, i)
          const lumaB = luminance(b, i)
          sumA += lumaA
          sumB += lumaB
          sumAA += lumaA ** 2
          sumBB += lumaB ** 2
          sumAB += lumaA * lumaB
          n++
        }
      }
      const meanA = sumA / n
      const meanB = sumB / n
      const denominator = Math.max(1, n - 1)
      const varianceA = (sumAA - sumA * meanA) / denominator
      const varianceB = (sumBB - sumB * meanB) / denominator
      const covariance = (sumAB - sumA * meanB) / denominator
      total +=
        ((2 * meanA * meanB + c1) * (2 * covariance + c2)) /
        ((meanA ** 2 + meanB ** 2 + c1) * (varianceA + varianceB + c2))
      windows++
    }
  }
  return total / windows
}

export function svgMetrics(svg: string | Buffer): {
  rawBytes: number
  gzipBytes: number
  elements: number
} {
  const content = Buffer.from(svg)
  const markup = content
    .toString()
    .replace(/<!--[\s\S]*?-->|<defs\b[^>]*>[\s\S]*?<\/defs\s*>/g, '')
  return {
    rawBytes: content.length,
    gzipBytes: gzipSync(content, { level: 9 }).length,
    elements:
      markup.match(
        /<(?:path|polygon|polyline|rect|ellipse|circle|line|use)(?=[\s/>])/g
      )?.length ?? 0
  }
}
