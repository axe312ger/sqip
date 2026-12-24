import type { Preview } from './types.ts'

/** Generator output as stored in the corpus snapshot. */
export interface Cached {
  mimeType: string
  content: string // base64
  width: number
  height: number
}

/** Normalise generator output to SVG: raster output is wrapped in an SVG `<image>` and kept as `raster`. */
export function toPreview(sourceId: string, c: Cached): Preview {
  const { width, height } = c
  if (c.mimeType === 'image/svg+xml') {
    return {
      sourceId,
      svg: Buffer.from(c.content, 'base64').toString('utf8'),
      width,
      height
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="100%" height="100%" preserveAspectRatio="none" href="data:${c.mimeType};base64,${c.content}"/></svg>`
  return {
    sourceId,
    svg,
    width,
    height,
    raster: { mimeType: c.mimeType, base64: c.content }
  }
}
