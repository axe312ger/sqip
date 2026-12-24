// Benchmark matrix. Adding a generator/chain or an encoding strategy is one list entry.
import {
  base64Img,
  inlineSvg,
  miniUriImg,
  nativeImg
} from './strategies/baselines.ts'
import {
  groupPreviewsHashedStrategy,
  groupPreviewsStrategy
} from './strategies/built.ts'
import { cssBgBase64, cssClassMini, cssClassMiniQ16 } from './strategies/css.ts'
import { jsDecoder, jsDecoderP0Q16 } from './strategies/decoder.ts'
import { externalSprite, hoistedInline } from './strategies/hoisted.ts'
import {
  canonicalInline,
  canonicalOrderInline,
  canonicalUri,
  colorsQ16,
  precisionP0,
  precisionP0Q16,
  precisionP0Q8,
  precisionP0Rel
} from './strategies/inline.ts'
import { expandSources, type Source } from './sources.ts'
import type { Layout, Strategy } from './types.ts'

const svgo = {} // sqip-plugin-svgo defaults (multipass, floatPrecision 1)
const blur = {
  name: 'blur',
  options: { blur: 12, legacyBlur: false, backgroundColor: 'Muted' }
}

/** Generator sources: adding a chain or a fixture set is one entry (expanded by sources.ts). */
export const SOURCES: Source[] = [
  {
    name: 'primitive',
    label: 'primitive + blur + svgo (sqip default)',
    width: 300,
    plugins: [
      { name: 'primitive', options: { numberOfPrimitives: 8, mode: 0 } },
      blur
    ],
    svgo,
    stages: ['chain', 'raw', 'q16']
  },
  // plugin defaults (bl 2, pts 6, …)
  {
    name: 'triangle',
    width: 300,
    plugins: [{ name: 'triangle', options: {} }],
    svgo,
    stages: ['chain', 'raw', 'q16']
  },
  {
    name: 'pixels',
    width: 300,
    plugins: [
      { name: 'pixels', options: { pixels: 8, backgroundColor: 'DETECT' } }
    ],
    svgo,
    stages: ['chain', 'raw', 'q16']
  },
  {
    name: 'potrace',
    width: 300,
    plugins: [{ name: 'potrace', options: { posterize: false, steps: 4 } }],
    svgo,
    stages: ['chain', 'raw']
  },
  // returns a JPEG; wrapped in an SVG <image> for the SVG strategies, `native-img` uses it as is
  {
    name: 'blurhash',
    label: 'blurhash (JPEG)',
    width: 300,
    plugins: [{ name: 'blurhash', options: { resizeWidth: 64, width: 4 } }],
    stages: ['chain']
  },
  // custom-shape previews from checked-in solid-shape samples (no sqip run), see fixtures.ts
  {
    name: 'shape',
    label: 'shape fixtures (osi-5)',
    fixture: 'osi-5',
    stages: ['chain', 'svgo', 'q16']
  },
  {
    name: 'shape-swap',
    label: 'shape-swap fixtures (osi-2)',
    fixture: 'osi-2',
    stages: ['chain', 'q16']
  }
]

export const { families: FAMILIES, generators: GENERATORS } =
  expandSources(SOURCES)

export const BASELINES: Strategy[] = [
  base64Img,
  miniUriImg,
  inlineSvg,
  nativeImg
]

/** Candidate strategies under test; break-even is computed against the best baseline. */
export const CANDIDATES: Strategy[] = [
  canonicalOrderInline,
  canonicalInline,
  canonicalUri,
  colorsQ16,
  precisionP0,
  precisionP0Rel,
  precisionP0Q16,
  precisionP0Q8,
  hoistedInline,
  externalSprite,
  cssBgBase64,
  cssClassMini,
  cssClassMiniQ16,
  jsDecoder,
  jsDecoderP0Q16,
  // built code: sqip groupPreviews (colorLevels is measured via the *-q16 generators)
  groupPreviewsStrategy,
  // the same helper with `hashClassNames: true` (abbreviated hashes can collide across calls)
  groupPreviewsHashedStrategy
]

/** Strategy set for `strategies: 'core'` generators. */
export const CORE = ['group-previews', 'group-previews-hashed']

export const LAYOUTS: Layout[] = ['adjacent', 'spread', 'far']

/** The far layout (>32 KiB between previews) is big: fewer N and a strategy subset. */
export const FAR = {
  ns: [1, 10, 50],
  strategies: [
    'group-previews',
    'group-previews-hashed',
    'css-class-mini',
    'hoisted',
    'external-sprite',
    'colors-q16',
    'js-decoder'
  ]
}

export const FULL = {
  generators: GENERATORS.map((g) => g.name),
  ns: [1, 10, 50, 100],
  corpus: 100,
  layouts: LAYOUTS
}
export const QUICK = {
  generators: ['primitive', 'primitive-q16', 'shape'],
  ns: [1, 10],
  corpus: 10,
  layouts: ['adjacent', 'spread'] as Layout[]
}

/** Previews per generator used for the visual diff. */
export const VISUAL_SAMPLE = 20
