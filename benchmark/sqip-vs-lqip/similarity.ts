// Similarity of each placeholder to its photo at the displayed size, and the contact sheet.
import { decode } from 'blurhash'
import sharp, { type OverlayOptions } from 'sharp'

import { diffPixels } from '../multi-preview/visual.ts'
import type { Preview } from '../multi-preview/types.ts'
import { rasterize, ssim } from '../../scripts/benchmark/metrics.ts'
import { DISPLAY_WIDTH } from './config.ts'
import type { Kind, Method } from './corpus.ts'
import { spread, type Spread } from './measure.ts'
import { photoPath } from './photos.ts'
import { BLURHASH_DECODE_WIDTH } from './strategies.ts'

export const displaySize = (p: Preview) => ({
  width: DISPLAY_WIDTH,
  height: Math.round((DISPLAY_WIDTH * p.height) / p.width)
})

/** What the browser scales up: the SVG, the LQIP bytes, or the decoded blurhash canvas. */
async function placeholderImage(kind: Kind, p: Preview): Promise<Buffer> {
  if (kind === 'svg') return Buffer.from(p.svg)
  if (kind === 'lqip') return Buffer.from(p.raster?.base64 as string, 'base64')
  const w = BLURHASH_DECODE_WIDTH
  const h = Math.round((w * p.height) / p.width)
  return sharp(Buffer.from(decode(p.svg, w, h)), {
    raw: { width: w, height: h, channels: 4 }
  })
    .png()
    .toBuffer()
}

/** RGB at display size. Upscaling uses sharp's default (lanczos3), not the browser's filter. */
export async function placeholderRgb(kind: Kind, p: Preview) {
  const { width, height } = displaySize(p)
  if (kind !== 'svg')
    return rasterize(await placeholderImage(kind, p), width, height)
  // librsvg fades a blur filter to transparent at the edges where browsers keep the
  // oversized background rect opaque: matte on that rect's colour, not white
  const bg = /<rect[^>]*fill="(#[0-9a-f]{3,6})"/i.exec(p.svg)?.[1] ?? '#ffffff'
  return sharp(Buffer.from(p.svg))
    .flatten({ background: bg })
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer()
}

const photoRgb = new Map<string, Promise<Buffer>>()
export function referenceRgb(p: Preview) {
  const { width, height } = displaySize(p)
  if (!photoRgb.has(p.sourceId))
    photoRgb.set(p.sourceId, rasterize(photoPath(p.sourceId), width, height))
  return photoRgb.get(p.sourceId) as Promise<Buffer>
}

export interface Similarity {
  method: string
  /** Over the 25 photos. */
  ssim: Spread & { mean: number }
  meanAbs: Spread & { mean: number }
}

const withMean = (v: number[]) => ({
  ...spread(v),
  mean: v.reduce((a, b) => a + b, 0) / v.length
})

export async function similarity(m: Method): Promise<Similarity> {
  const s: number[] = []
  const d: number[] = []
  for (const p of m.previews) {
    const { width, height } = displaySize(p)
    const [a, b] = await Promise.all([referenceRgb(p), placeholderRgb(m.kind, p)])
    s.push(ssim(a, b, width, height))
    d.push(diffPixels(a, b).meanAbs)
  }
  return { method: m.name, ssim: withMean(s), meanAbs: withMean(d) }
}

const TILE_W = 160
const LABEL_H = 28

/** Photos down, methods across (first column: the photo). */
export async function contactSheet(
  methods: Method[],
  sourceIds: string[],
  out: string
) {
  const first = methods[0].previews
  const rows = sourceIds.map((id) => first.find((p) => p.sourceId === id) as Preview)
  const tileH = (p: Preview) => Math.round((TILE_W * p.height) / p.width)
  const heights = rows.map(tileH)
  const width = TILE_W * (methods.length + 1)
  const height = LABEL_H + heights.reduce((a, b) => a + b, 0)
  const tiles: OverlayOptions[] = []
  const labels = ['photo', ...methods.map((m) => m.name)]
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  tiles.push({
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${LABEL_H}">${labels
        .map((l, i) => `<text x="${i * TILE_W + 4}" y="19" font-family="sans-serif" font-size="12">${esc(l)}</text>`)
        .join('')}</svg>`
    ),
    left: 0,
    top: 0
  })
  let top = LABEL_H
  for (const [r, ref] of rows.entries()) {
    const h = heights[r]
    const fit = (b: Buffer) => sharp(b).resize(TILE_W, h, { fit: 'fill' }).png().toBuffer()
    tiles.push({ input: await fit(await sharp(photoPath(ref.sourceId)).png().toBuffer()), left: 0, top })
    for (const [c, m] of methods.entries()) {
      const p = m.previews.find((q) => q.sourceId === ref.sourceId) as Preview
      const { width: w, height: hh } = displaySize(p)
      const rgb = await placeholderRgb(m.kind, p)
      const png = await sharp(rgb, { raw: { width: w, height: hh, channels: 3 } }).png().toBuffer()
      tiles.push({ input: await fit(png), left: (c + 1) * TILE_W, top })
    }
    top += h
  }
  await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
    .composite(tiles)
    .webp({ quality: 80 })
    .toFile(out)
}
