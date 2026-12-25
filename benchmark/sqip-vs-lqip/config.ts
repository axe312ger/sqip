// What is compared: placeholder methods (generators) and how each is embedded (strategies).
import path from 'node:path'

import { ROOT } from './photos.ts'

/** sqip `width` (sqip default) and the preview width/height attributes of every method. */
export const PREVIEW_WIDTH = 300
/** CSS width a card shows its placeholder at; similarity is measured at this size. */
export const DISPLAY_WIDTH = 400
export const NS = [1, 5, 10, 25]
/** Seeded image orders: the first N photos of each order are put on the page. */
export const ORDER_SEEDS = [1, 2, 3, 4, 5, 6]
export const LAYOUTS = ['adjacent', 'spread'] as const

export const LQIP_WIDTHS = [8, 16, 32]
export const LQIP_FORMATS = ['webp', 'jpeg', 'avif', 'png'] as const
export type LqipFormat = (typeof LQIP_FORMATS)[number]
/** Encoder settings: what a typical LQIP build step uses (sharp). */
export const LQIP_OPTIONS: Record<LqipFormat, object> = {
  webp: { quality: 50, effort: 6 },
  jpeg: { quality: 50, mozjpeg: true },
  avif: { quality: 50, effort: 9 },
  png: { compressionLevel: 9, effort: 10 }
}
/** blurhash components (the library's documented default 4×3). */
export const BLURHASH_COMPONENTS = { x: 4, y: 3 }

export const OSI_SHAPE = path.join(ROOT, 'demo-app/shapes/osi-solid.svg')

/** A deliberate style: four neutral greys, dark to light. */
export const NEUTRAL_PALETTE = ['#2e2e2e', '#6e6e6e', '#a9a9a9', '#e3e3e3']

const blur = {
  name: 'blur',
  options: { blur: 12, legacyBlur: false, backgroundColor: 'Muted' }
}

export interface Family {
  name: string
  plugins: { name: string; options: Record<string, unknown> }[]
  /** Generators taken from one sqip run: svgo applied to the final or the raw (first plugin) output, optionally with colorLevels 16. */
  stages: { generator: string; from: 'final' | 'raw'; q16: boolean; variant: 'A' | 'B'; label: string }[]
}

export const FAMILIES: Family[] = [
  {
    name: 'primitive',
    plugins: [
      { name: 'primitive', options: { numberOfPrimitives: 8, mode: 0 } },
      blur
    ],
    stages: [
      { generator: 'sqip-default', from: 'final', q16: false, variant: 'A', label: 'SQIP default (primitive 8 + blur + svgo)' },
      { generator: 'sqip-default-q16', from: 'final', q16: true, variant: 'A', label: 'SQIP default, colorLevels 16' },
      { generator: 'primitive-noblur', from: 'raw', q16: false, variant: 'B', label: 'primitive 8, no blur' },
      { generator: 'primitive-noblur-q16', from: 'raw', q16: true, variant: 'B', label: 'primitive 8, no blur, colorLevels 16' }
    ]
  },
  {
    name: 'triangle',
    plugins: [{ name: 'triangle', options: {} }],
    stages: [
      { generator: 'triangle', from: 'final', q16: false, variant: 'B', label: 'triangle (no blur)' },
      { generator: 'triangle-q16', from: 'final', q16: true, variant: 'B', label: 'triangle, colorLevels 16' }
    ]
  },
  {
    name: 'shapes',
    plugins: [{ name: 'shapes', options: {} }],
    stages: [
      { generator: 'shapes', from: 'final', q16: false, variant: 'B', label: 'shapes 8 combo (no blur)' },
      { generator: 'shapes-q16', from: 'final', q16: true, variant: 'B', label: 'shapes, colorLevels 16' }
    ]
  },
  {
    name: 'logo-grid',
    plugins: [
      { name: 'pixels', options: { pixels: 8, backgroundColor: 'DETECT' } },
      { name: 'shape-transform', options: { shape: OSI_SHAPE } }
    ],
    stages: [
      { generator: 'logo-grid', from: 'final', q16: false, variant: 'B', label: 'pixels 8 + shape-transform (osi-solid symbol)' },
      { generator: 'logo-grid-q16', from: 'final', q16: true, variant: 'B', label: 'logo grid, colorLevels 16' }
    ]
  },
  // sqip-plugin-pixels v2 (merged cells) and sqip-plugin-palette, from beta.5
  {
    name: 'pixels',
    plugins: [{ name: 'pixels', options: { pixels: 8 } }],
    stages: [
      { generator: 'pixels', from: 'final', q16: false, variant: 'B', label: 'pixels 8 (v2, merged cells)' },
      { generator: 'pixels-q16', from: 'final', q16: true, variant: 'B', label: 'pixels 8, colorLevels 16' }
    ]
  },
  {
    name: 'pixels-palette',
    plugins: [
      { name: 'pixels', options: { pixels: 8 } },
      { name: 'palette', options: { palette: NEUTRAL_PALETTE } }
    ],
    stages: [
      { generator: 'pixels-palette', from: 'final', q16: false, variant: 'B', label: 'pixels 8 + palette (4 neutral greys)' }
    ]
  },
  {
    name: 'pixels5-palette',
    plugins: [
      { name: 'pixels', options: { pixels: 5 } },
      { name: 'palette', options: { palette: NEUTRAL_PALETTE } }
    ],
    stages: [
      { generator: 'pixels5-palette', from: 'final', q16: false, variant: 'B', label: 'pixels 5 + palette (4 neutral greys)' }
    ]
  },
  {
    name: 'logo-shapes',
    plugins: [{ name: 'shapes', options: { shape: 'custom', path: OSI_SHAPE } }],
    stages: [
      { generator: 'logo-shapes', from: 'final', q16: false, variant: 'B', label: 'shapes fitted with the osi-solid shape' },
      { generator: 'logo-shapes-q16', from: 'final', q16: true, variant: 'B', label: 'logo shapes, colorLevels 16' }
    ]
  }
]

export const lqipName = (w: number, f: LqipFormat) => `lqip-${w}-${f}`
