// Shared shapes of the multi-preview benchmark.

/** One generated preview, normalised to an SVG document string. */
export interface Preview {
  sourceId: string
  /** SVG markup. Raster generator output (blurhash JPEG) is wrapped in an SVG `<image>`. */
  svg: string
  width: number
  height: number
  /** Raster generator output (blurhash JPEG); `svg` then wraps it in an `<image>`. */
  raster?: { mimeType: string; base64: string }
}

export interface RenderContext {
  layout: Layout
  n: number
}

export interface RenderResult {
  /** Markup inserted per card, same order and length as the previews. */
  perPreview: string[]
  /** Shared CSS/defs/script inserted once into `<head>`. */
  head?: string
  /** Shared markup inserted once before `</body>`. */
  bodyEnd?: string
  /** Separate same-origin files the page references (e.g. a shape sprite); sized separately. */
  assets?: { path: string; content: string }[]
  /** Per preview: standalone SVG equivalent to what the browser renders (visual diff input). */
  standalone: string[]
  /** Per preview: markup a client-side decoder inserts into the DOM (DOM node count). */
  runtimeDom?: string[]
}

/** An encoding strategy: how previews are embedded into a page. */
export interface Strategy {
  name: string
  render(previews: Preview[], ctx: RenderContext): RenderResult
  /** Whether the strategy applies to these previews (default: always). */
  applies?(previews: Preview[]): boolean
}

export interface PluginEntry {
  name: string
  options: Record<string, unknown>
}

/** One sqip run per source; previews are taken from stages of this chain. */
export interface SqipFamily {
  name: string
  /** sqip `width` option (sqip default 300). */
  width: number
  /** sqip plugins before svgo; the first one generates the shapes. */
  plugins: PluginEntry[]
  /** sqip-plugin-svgo options of the chain's last step; absent = no svgo. */
  svgo?: Record<string, unknown>
}

/** raw = output of the first (shape) plugin; chain = whole chain; q16 = chain with svgo `colorLevels: 16`. */
export type Stage = 'raw' | 'chain' | 'q16'

export interface Generator {
  name: string
  /** What produced the previews, for the report. */
  label: string
  source:
    | { family: string; stage: Stage }
    /** Checked-in fixtures (`fixtures/shapes/<prefix>-*.svg`), optionally run through sqip-plugin-svgo. */
    | { fixture: string; svgo?: Record<string, unknown> }
  /** `all` strategies, or `core` (baselines + groupPreviews) for variants. */
  strategies: 'all' | 'core'
  /** Generator whose previews are the visual-diff reference (default: itself). */
  visualReference?: string
}

export type Layout = 'adjacent' | 'spread' | 'far'

export interface Sizes {
  raw: number
  gzip6: number
  gzip9: number
  br5: number
  br11: number
}

export type SizeKey = keyof Sizes
