// Candidates that rewrite each SVG independently (canonical form, precision, colours).
import svgToMiniDataURI from 'mini-svg-data-uri'

import {
  dataUriToSvg,
  addXmlns,
  memo,
  svgo,
  SVGO_PRECISION,
  walk,
  type XElement
} from '../svg-tools.ts'
import type { Preview, Strategy } from '../types.ts'
import { canonicalOrder, LEVELS, quantizeColors } from './transforms.ts'

type Plugins = Parameters<typeof svgo>[1]

interface Rewrite {
  /** Plugins added after preset-default. */
  plugins?: Plugins
  /** preset-default overrides. */
  overrides?: Record<string, unknown>
  transforms?: ((root: XElement) => void)[]
}

const GEOMETRY = [
  'x',
  'y',
  'cx',
  'cy',
  'rx',
  'ry',
  'r',
  'width',
  'height',
  'points'
]

/** Round geometry attributes to integers (percentages kept). */
export const roundGeometry = (root: XElement) =>
  walk(root, (el) => {
    if (el.name === 'svg') return // root size stays exact
    for (const a of GEOMETRY) {
      const v = el.attributes[a]
      if (v && !v.includes('%'))
        el.attributes[a] = v.replace(/-?\d*\.\d+(e-?\d+)?/g, (n) =>
          String(Math.round(+n))
        )
    }
  })

function rewrite(svg: string, index: number | null, r: Rewrite): string {
  // SAFETY: overrides are plugin params keyed by preset-default plugin names
  const preset = {
    name: 'preset-default',
    params: { overrides: r.overrides ?? {} }
  } as Plugins[number]
  const plugins: Plugins =
    index === null
      ? [preset, ...(r.plugins ?? [])]
      : [
          preset,
          ...(r.plugins ?? []),
          'removeXMLNS',
          { name: 'prefixIds', params: { prefix: `p${index}`, delim: '' } }
        ]
  const transforms = r.transforms ?? []
  // preset overrides (precision variants) win over the global precision
  return svgo(
    svg,
    plugins,
    transforms.length
      ? (root) => transforms.forEach((t) => t(root))
      : undefined,
    SVGO_PRECISION
  )
}

/** Inline `<svg>` per card, ids prefixed per preview. */
export function inlineCandidate(name: string, r: Rewrite): Strategy {
  const one = memo((svg: string, i: number) => rewrite(svg, i, r))
  return {
    name,
    render: (previews) => {
      const perPreview = previews.map((p, i) => one(p.svg, i))
      return { perPreview, standalone: perPreview.map(addXmlns) }
    }
  }
}

/** `<img>` with a mini-svg-data-uri source. */
export function uriCandidate(name: string, r: Rewrite): Strategy {
  const one = memo((svg: string) => rewrite(svg, null, r))
  const img = (p: Preview, uri: string) =>
    `<img src="${uri}" width="${p.width}" height="${p.height}" alt="">`
  return {
    name,
    render: (previews) => {
      const uris = previews.map((p) => svgToMiniDataURI(one(p.svg)))
      return {
        perPreview: previews.map((p, i) => img(p, uris[i])),
        standalone: previews.map((p, i) =>
          dataUriToSvg(uris[i], p.width, p.height)
        )
      }
    }
  }
}

export const CANONICAL: Rewrite = {
  plugins: [{ name: 'convertShapeToPath', params: { convertArcs: true } }],
  transforms: [canonicalOrder]
}

/** Precision only (no shape conversion): paths at 0 decimals, geometry rounded, optional relative paths and colour levels. */
const precision = (rel: boolean, levels?: number[]): Rewrite => ({
  overrides: { convertPathData: { floatPrecision: 0, utilizeAbsolute: !rel } },
  transforms: [roundGeometry, ...(levels ? [quantizeColors(levels)] : [])]
})

export const canonicalOrderInline = inlineCandidate('canonical-order', {
  transforms: [canonicalOrder]
})
export const canonicalInline = inlineCandidate('canonical-inline', CANONICAL)
export const canonicalUri = uriCandidate('canonical-uri', CANONICAL)
export const colorsQ16 = inlineCandidate('colors-q16', {
  transforms: [quantizeColors(LEVELS[16])]
})
export const precisionP0 = inlineCandidate('precision-p0', precision(false))
export const precisionP0Rel = inlineCandidate(
  'precision-p0-rel',
  precision(true)
)
export const precisionP0Q16 = inlineCandidate(
  'precision-p0-q16',
  precision(true, LEVELS[16])
)
export const precisionP0Q8 = inlineCandidate(
  'precision-p0-q8',
  precision(true, LEVELS[8])
)
export { precision, rewrite }
