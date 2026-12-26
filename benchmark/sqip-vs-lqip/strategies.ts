// Embeddings per method kind. All except blurhash are multi-preview strategies.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import {
  inlineSvg,
  miniUriImg,
  nativeImg
} from '../multi-preview/strategies/baselines.ts'
import { groupPreviewsStrategy } from '../multi-preview/strategies/built.ts'
import { hoistedInline } from '../multi-preview/strategies/hoisted.ts'
import type { Strategy } from '../multi-preview/types.ts'
import type { Kind } from './corpus.ts'

/** Canvas size a blurhash is decoded at (CSS scales it up). */
export const BLURHASH_DECODE_WIDTH = 32
export const BLURHASH_DECODER_PATH = path.join(
  import.meta.dirname,
  'corpus/blurhash-decoder.js'
)
/** Minified `decode` of the blurhash package plus canvas glue, pinned by --regenerate. */
export const BLURHASH_DECODER = (() => {
  try {
    return readFileSync(BLURHASH_DECODER_PATH, 'utf8')
  } catch {
    return ''
  }
})()

/**
 * One SVG filter for the whole page softens every placeholder. The radius is a share of the
 * placeholder's size. Raising the alpha afterwards keeps the edges filled, where a plain
 * CSS blur() fades them. backdrop-filter did not render in Firefox and WebKit here.
 */
export const SOFT_FILTER =
  '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="soft" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation=".04"/><feComponentTransfer><feFuncA type="linear" slope="99"/></feComponentTransfer></filter></svg>'

export const blurhashCanvas: Strategy = {
  name: 'canvas-js',
  render: (previews) => {
    if (!BLURHASH_DECODER) throw new Error('Run run.ts --regenerate blurhash')
    return {
      perPreview: previews.map(
        (p) =>
          `<canvas data-bh="${p.svg}" width="${BLURHASH_DECODE_WIDTH}" height="${Math.round((BLURHASH_DECODE_WIDTH * p.height) / p.width)}"></canvas>`
      ),
      bodyEnd: `<script>${BLURHASH_DECODER}</script>`,
      standalone: []
    }
  }
}

/** Root `<svg>` with a viewBox, so inline markup scales to the card like an `<img>` does. */
export function withViewBox(markup: string, width: number, height: number): string {
  const end = markup.indexOf('>')
  const root = markup.slice(0, end)
  if (!root.startsWith('<svg') || /\sviewBox=/.test(root)) return markup
  return `<svg viewBox="0 0 ${width} ${height}"${markup.slice(4)}`
}

/**
 * An inline strategy whose previews scale to the displayed size: primitive, pixels and
 * logo-grid output has no root viewBox, so inline it would stay at its intrinsic 300 px.
 */
const scaled = (s: Strategy): Strategy => ({
  name: `${s.name}-vb`,
  render: (previews, ctx) => {
    const r = s.render(previews, ctx)
    return { ...r, perPreview: r.perPreview.map((m, i) => withViewBox(m, previews[i].width, previews[i].height)) }
  }
})

export const inlineSvgScaled = scaled(inlineSvg)
export const hoistedScaled = scaled(hoistedInline)

/** Every embedding here scales to the card; data URIs and CSS backgrounds scale by themselves. */
export const STRATEGIES: Record<Kind, Strategy[]> = {
  lqip: [nativeImg, groupPreviewsStrategy],
  blurhash: [blurhashCanvas],
  svg: [miniUriImg, inlineSvgScaled, groupPreviewsStrategy, hoistedScaled]
}
