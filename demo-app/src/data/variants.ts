export type Category = 'placeholder' | 'placeholder-blur' | 'artistic' | 'blur-test'

export interface VariantConfig {
  name: string
  title: string
  category: Category
  description: string
  pluginChain: string[]
  resultFileType: 'jpg' | 'webp' | 'svg'
  /** Code snippet showing how to reproduce this variant */
  configSnippet: string
  /** Non-trivial native dependencies (e.g. 'sharp', 'Go') */
  dependencies: string[]
  sqipConfig?: {
    plugins: (string | { name: string; options: Record<string, unknown> })[]
  }
  /** If set, this variant uses lqip-modern instead of sqip */
  lqipModern?: {
    outputFormat?: 'webp' | 'jpeg'
    resize?: number
  }
  /** If set, this variant is a sharp thumbnail */
  thumbnail?: boolean
  /**
   * If set, this variant derives from the named base variant's output.
   * The generate script runs the base variant once, then applies only this
   * variant's plugins (blur, svgo, data-uri) on the same base SVG.
   */
  deriveFrom?: string
}

export const categories: Record<Category, { label: string; description: string }> = {
  placeholder: {
    label: 'Placeholders',
    description: 'Fast, small placeholders for lazy-loading images',
  },
  'placeholder-blur': {
    label: 'Placeholders with Blur',
    description: 'Placeholders with the blur plugin applied for a smoother look',
  },
  artistic: {
    label: 'Artistic',
    description: 'Slow, detailed variants for decorative or artistic use',
  },
  'blur-test': {
    label: 'Blur Test',
    description: 'Compare different blur techniques side by side',
  },
}

export const variants: VariantConfig[] = [
  // === Placeholders ===
  {
    name: 'thumbnail',
    title: 'Thumbnail (300px)',
    category: 'placeholder',
    description: 'A 300px wide JPEG thumbnail via sharp — the baseline for size comparison.',
    pluginChain: ['sharp resize'],
    resultFileType: 'jpg',
    configSnippet: `import sharp from 'sharp'\nawait sharp('image.jpg').resize(300).jpeg().toBuffer()`,
    dependencies: ['sharp'],
    thumbnail: true,
  },
  {
    name: 'lqip-modern-webp',
    title: 'LQIP Modern WebP (16px)',
    category: 'placeholder',
    description: "Medium's approach: 16px resize + WebP quality 20 via lqip-modern.",
    pluginChain: ['lqip-modern'],
    resultFileType: 'webp',
    configSnippet: `import lqip from 'lqip-modern'\nconst { content } = await lqip('image.jpg')`,
    dependencies: ['sharp'],
    lqipModern: { outputFormat: 'webp' },
  },
  {
    name: 'lqip-modern-webp-hd',
    title: 'LQIP Modern WebP (32px)',
    category: 'placeholder',
    description: 'Double resolution (32px) WebP via lqip-modern — more detail at a small size cost.',
    pluginChain: ['lqip-modern(32px)'],
    resultFileType: 'webp',
    configSnippet: `import lqip from 'lqip-modern'\nconst { content } = await lqip('image.jpg', { resize: 32 })`,
    dependencies: ['sharp'],
    lqipModern: { outputFormat: 'webp', resize: 32 },
  },
  {
    name: 'lqip-modern-jpeg',
    title: 'LQIP Modern (JPEG)',
    category: 'placeholder',
    description: 'Same as LQIP Modern but with JPEG output via lqip-modern.',
    pluginChain: ['lqip-modern'],
    resultFileType: 'jpg',
    configSnippet: `import lqip from 'lqip-modern'\nconst { content } = await lqip('image.jpg', { outputFormat: 'jpeg' })`,
    dependencies: ['sharp'],
    lqipModern: { outputFormat: 'jpeg' },
  },
  {
    name: 'sqip-default',
    title: 'SQIP Primitive',
    category: 'placeholder',
    description: '8 geometric primitives + SVGO optimization.',
    pluginChain: ['primitive', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['primitive', 'svgo', 'data-uri'],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: ['primitive', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-pixels',
    title: 'SQIP Pixels',
    category: 'placeholder',
    description: 'Pixel art placeholder via sqip-plugin-pixels.',
    pluginChain: ['pixels', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['pixels', 'svgo', 'data-uri'],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: ['pixels', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-potrace',
    title: 'SQIP Potrace',
    category: 'placeholder',
    description: 'Vector tracing via sqip-plugin-potrace.',
    pluginChain: ['potrace', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['potrace', 'svgo', 'data-uri'],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: ['potrace', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-triangle',
    title: 'SQIP Triangle',
    category: 'placeholder',
    description: 'Delaunay triangulation via sqip-plugin-triangle.',
    pluginChain: ['triangle', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['triangle', 'svgo', 'data-uri'],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: ['triangle', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-shapes',
    title: 'SQIP Shapes',
    category: 'placeholder',
    description: 'Fitted shapes via sqip-plugin-shapes, no external binary needed.',
    pluginChain: ['shapes', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    'shapes',\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        'shapes',
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-blurhash',
    title: 'SQIP Blurhash',
    category: 'placeholder',
    description: 'BlurHash encoding — ultra-compact placeholder.',
    pluginChain: ['blurhash'],
    resultFileType: 'jpg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['blurhash'],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: ['blurhash'],
    },
  },
  {
    name: 'sqip-blurhash-hd',
    title: 'SQIP Blurhash HD',
    category: 'placeholder',
    description: 'BlurHash with increased resolution (width: 10) for more detail.',
    pluginChain: ['blurhash(width:10)'],
    resultFileType: 'jpg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'blurhash', options: { width: 10 } },\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [{ name: 'blurhash', options: { width: 10 } }],
    },
  },

  // === Placeholders with Blur ===
  {
    name: 'sqip-default-blur',
    title: 'SQIP Primitive + Blur',
    category: 'placeholder-blur',
    description: 'The default until beta.6: 8 geometric primitives smoothed with blur.',
    pluginChain: ['primitive', 'blur', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: ['primitive', 'blur', 'svgo', 'data-uri'],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: ['primitive', 'blur', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-shapes-blur',
    title: 'SQIP Default',
    category: 'placeholder-blur',
    description: 'The default preview: 8 fitted shapes in 16 colour levels, smoothed with blur.',
    pluginChain: ['shapes', 'blur', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({ input: 'image.jpg' })`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        'shapes',
        'blur',
        { name: 'svgo', options: { colorLevels: 16 } },
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-pixels-blur',
    title: 'SQIP Pixels + Blur',
    category: 'placeholder-blur',
    description: 'Pixel grid smoothed with a blur (12px).',
    pluginChain: ['pixels', 'blur', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\\nconst result = await sqip({\\n  input: 'image.jpg',\\n  plugins: ['pixels', 'blur', 'svgo', 'data-uri'],\\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: ['pixels', 'blur', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-potrace-blur',
    title: 'SQIP Potrace + Blur',
    category: 'placeholder-blur',
    description: 'Traced outlines softened with a light blur (6px).',
    pluginChain: ['potrace', 'blur(6)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    'potrace',\n    { name: 'blur', options: { blur: 6 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        'potrace',
        { name: 'blur', options: { blur: 6 } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-triangle-blur',
    title: 'SQIP Triangle + Blur',
    category: 'placeholder-blur',
    description: 'Delaunay triangulation smoothed with a blur (20px).',
    pluginChain: ['triangle', 'blur(20)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\\nconst result = await sqip({\\n  input: 'image.jpg',\\n  plugins: [\\n    'triangle',\\n    { name: 'blur', options: { blur: 20 } },\\n    'svgo', 'data-uri',\\n  ],\\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [
        'triangle',
        { name: 'blur', options: { blur: 20 } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-primitive-circles-blur',
    title: 'Primitive Circles + Blur',
    category: 'placeholder-blur',
    description: '30 circles smoothed with a blur (10px).',
    pluginChain: ['primitive(30, circles)', 'blur(10)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'primitive', options: { numberOfPrimitives: 30, mode: 4 } },\n    { name: 'blur', options: { blur: 10 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [
        { name: 'primitive', options: { numberOfPrimitives: 30, mode: 4 } },
        { name: 'blur', options: { blur: 10 } },
        'svgo',
        'data-uri',
      ],
    },
  },

  // === Artistic ===
  {
    name: 'sqip-potrace-posterize',
    title: 'Potrace Posterize',
    category: 'artistic',
    description: 'Multi-color posterized vector tracing — richer detail than single-color potrace.',
    pluginChain: ['potrace(posterize)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'potrace', options: { posterize: true } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [{ name: 'potrace', options: { posterize: true } }, 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-primitive-art',
    title: 'Primitive Art',
    category: 'artistic',
    description: '50 triangles — high-detail geometric art.',
    pluginChain: ['primitive(50, triangles)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'primitive', options: { numberOfPrimitives: 50, mode: 1 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [
        { name: 'primitive', options: { numberOfPrimitives: 50, mode: 1 } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-primitive-circles',
    title: 'Primitive Circles',
    category: 'placeholder',
    description: '30 circles — organic, bokeh-like placeholder.',
    pluginChain: ['primitive(30, circles)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'primitive', options: { numberOfPrimitives: 30, mode: 4 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [
        { name: 'primitive', options: { numberOfPrimitives: 30, mode: 4 } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-triangle-art',
    title: 'Triangle Art',
    category: 'artistic',
    description: 'High-detail low-poly art with 420 points.',
    pluginChain: ['triangle(pts:420)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'triangle', options: { pts: 420 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [{ name: 'triangle', options: { pts: 420 } }, 'svgo', 'data-uri'],
    },
  },
  {
    name: 'sqip-shapes-art',
    title: 'Shapes Art',
    category: 'artistic',
    description: '40 fitted shapes with the best quality preset.',
    pluginChain: ['shapes(40)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'shapes', options: { numberOfShapes: 40, quality: 'best' } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        { name: 'shapes', options: { numberOfShapes: 40, quality: 'best' } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-pixels-circles',
    title: 'Pixels as Circles',
    category: 'artistic',
    description: 'Every pixel becomes a circle via sqip-plugin-shape-transform.',
    pluginChain: ['pixels(16)', 'shape-transform', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'pixels', options: { pixels: 16, merge: false } },\n    { name: 'shape-transform', options: { shape: 'circle' } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        { name: 'pixels', options: { pixels: 16, merge: false } },
        { name: 'shape-transform', options: { shape: 'circle' } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-shapes-custom',
    title: 'Your Own Shape',
    category: 'artistic',
    description: '40 copies of a custom SVG file, fitted by sqip-plugin-shapes.',
    pluginChain: ['shapes(40)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'shapes', options: { numberOfShapes: 40, shape: 'custom', path: './shapes/osi-solid.svg' } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        { name: 'shapes', options: { numberOfShapes: 40, shape: 'custom', path: './shapes/osi-solid.svg' } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-pixels-mosaic',
    title: 'Pixel Mosaic',
    category: 'artistic',
    description: 'Large 16px pixel mosaic — bold, chunky pixel art.',
    pluginChain: ['pixels(16)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'pixels', options: { pixels: 16 } },\n    'svgo', 'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [{ name: 'pixels', options: { pixels: 16 } }, 'svgo', 'data-uri'],
    },
  },

  // === Blur Test ===
  // All blur-test variants derive from a shared base primitive SVG.
  // The generate script runs primitive once per image and caches the raw SVG.
  // Each variant then applies its own plugins (blur/svgo/data-uri) on that
  // same base, ensuring identical primitive shapes for fair comparison.
  {
    name: 'sqip-pixels-wide',
    title: 'Wide Pixels',
    category: 'artistic',
    description: 'Pixels twice as wide as they are high, with the cellRatio option.',
    pluginChain: ['pixels(16, wide)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'pixels', options: { pixels: 16, cellRatio: 2 } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        { name: 'pixels', options: { pixels: 16, cellRatio: 2 } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-heatmap',
    title: 'Heatmap',
    category: 'artistic',
    description: 'Wide pixels recoloured by brightness via sqip-plugin-palette.',
    pluginChain: ['pixels(12, wide)', 'palette', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    { name: 'pixels', options: { pixels: 12, cellRatio: 1.5 } },\n    { name: 'palette', options: { palette: ['#1b0c41', '#4a0c6b', '#a52c60', '#e25734', '#fb9b06', '#fcffa4'] } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['sharp'],
    sqipConfig: {
      plugins: [
        { name: 'pixels', options: { pixels: 12, cellRatio: 1.5 } },
        { name: 'palette', options: { palette: ['#1b0c41', '#4a0c6b', '#a52c60', '#e25734', '#fb9b06', '#fcffa4'] } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'sqip-triangle-palette',
    title: 'Triangles in Your Colours',
    category: 'artistic',
    description: 'Any SVG preview in your own colours via sqip-plugin-palette.',
    pluginChain: ['triangle', 'palette', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\nconst result = await sqip({\n  input: 'image.jpg',\n  plugins: [\n    'triangle',\n    { name: 'palette', options: { palette: ['#16324f', '#2a628f', '#3e92cc', '#9ad1d4', '#fff4d6'] } },\n    'svgo',\n    'data-uri',\n  ],\n})`,
    dependencies: ['Go', 'sharp'],
    sqipConfig: {
      plugins: [
        'triangle',
        { name: 'palette', options: { palette: ['#16324f', '#2a628f', '#3e92cc', '#9ad1d4', '#fff4d6'] } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'blur-none',
    title: 'No Blur',
    category: 'blur-test',
    description: 'Baseline: 8 geometric primitives without any blur applied.',
    pluginChain: ['primitive', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\\nconst result = await sqip({\\n  input: 'image.jpg',\\n  plugins: ['primitive', 'svgo', 'data-uri'],\\n})`,
    dependencies: ['Go', 'sharp'],
    deriveFrom: 'blur-test-base',
    sqipConfig: {
      plugins: ['svgo', 'data-uri'],
    },
  },
  {
    name: 'blur-legacy',
    title: 'Legacy SVG Blur (Plugin)',
    category: 'blur-test',
    description: 'sqip-plugin-blur with legacyBlur: the SVG filter of earlier versions, without a background.',
    pluginChain: ['primitive', 'blur(legacy)', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\\nconst result = await sqip({\\n  input: 'image.jpg',\\n  plugins: [\\n    'primitive',\\n    { name: 'blur', options: { legacyBlur: true } },\\n    'svgo', 'data-uri',\\n  ],\\n})`,
    dependencies: ['Go', 'sharp'],
    deriveFrom: 'blur-test-base',
    sqipConfig: {
      plugins: [
        { name: 'blur', options: { legacyBlur: true } },
        'svgo',
        'data-uri',
      ],
    },
  },
  {
    name: 'blur-css',
    title: 'SVG Blur (Plugin default)',
    category: 'blur-test',
    description: 'sqip-plugin-blur default: an SVG filter that works in every browser, with the background behind it.',
    pluginChain: ['primitive', 'blur', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `import { sqip } from 'sqip'\\nconst result = await sqip({\\n  input: 'image.jpg',\\n  plugins: [\\n    'primitive', 'blur', 'svgo', 'data-uri',\\n  ],\\n})`,
    dependencies: ['Go', 'sharp'],
    deriveFrom: 'blur-test-base',
    sqipConfig: {
      plugins: ['blur', 'svgo', 'data-uri'],
    },
  },
  {
    name: 'blur-browser',
    title: 'CSS Blur (Browser)',
    category: 'blur-test',
    description: 'No blur plugin — raw CSS filter:blur() applied on the <img> element by the browser.',
    pluginChain: ['primitive', 'svgo', 'data-uri'],
    resultFileType: 'svg',
    configSnippet: `<!-- No blur plugin needed -->\\n<img\\n  src="placeholder.svg"\\n  style="filter: blur(12px);"\\n/>`,
    dependencies: ['Go', 'sharp'],
    deriveFrom: 'blur-test-base',
    sqipConfig: {
      plugins: ['svgo', 'data-uri'],
    },
  },
  {
    name: 'blur-lqip-24',
    title: 'LQIP Modern WebP (24px)',
    category: 'placeholder',
    description: 'Raster LQIP at 24px width — inherently blurry when upscaled, no blur plugin needed.',
    pluginChain: ['lqip-modern(24px)'],
    resultFileType: 'webp',
    configSnippet: `import lqip from 'lqip-modern'\nconst { content } = await lqip('image.jpg', { resize: 24 })`,
    dependencies: ['sharp'],
    lqipModern: { outputFormat: 'webp', resize: 24 },
  },
]
