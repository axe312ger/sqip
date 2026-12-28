import { createRequire } from 'node:module'
import type { NextConfig } from 'next'
import type { SqipOptions as SqipRunOptions } from 'sqip'

export interface SqipOptions {
  /** Width used to generate the preview. Defaults to 300. */
  width?: number
  /**
   * SQIP plugins to run, ending with `data-uri`. Defaults to `shapes`,
   * `blur`, `svgo` and `data-uri`.
   */
  plugins?: SqipRunOptions['plugins']
}

const imageGlob = '*.{jpg,jpeg,png,gif,webp}'
const imageExtension = /\.(?:jpg|jpeg|png|gif|webp)$/
const sqipQuery = /(?:^\?|&)sqip(?:&|$)/

// The defaults of sqip, repeated so that the Next.js config does not load sqip
const defaultPlugins: SqipRunOptions['plugins'] = [
  { name: 'shapes', options: { numberOfShapes: 8 } },
  'blur',
  { name: 'svgo', options: { colorLevels: 16 } },
  'data-uri'
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function excludeSqipFromNextImages(rules: unknown[]): void {
  for (const rule of rules) {
    if (!isRecord(rule)) continue
    if (rule.loader === 'next-image-loader') {
      const excludeSqip = { not: sqipQuery }
      rule.resourceQuery =
        rule.resourceQuery === undefined
          ? excludeSqip
          : { and: [rule.resourceQuery, excludeSqip] }
    }
    if (Array.isArray(rule.oneOf)) excludeSqipFromNextImages(rule.oneOf)
    if (Array.isArray(rule.rules)) excludeSqipFromNextImages(rule.rules)
  }
}

/** React sends every preview twice, the same quotes let both compress as one. */
function encodeQuotes(plugin: NonNullable<SqipRunOptions['plugins']>[number]) {
  const { name, options, ...rest } =
    typeof plugin === 'string' ? { name: plugin, options: {} } : plugin
  return name === 'data-uri' || name === 'sqip-plugin-data-uri'
    ? { ...rest, name, options: { encodeQuotes: true, ...options } }
    : plugin
}

export function withSqip(
  nextConfig: NextConfig = {},
  options: SqipOptions = {}
): NextConfig {
  if (!isRecord(nextConfig)) {
    throw new TypeError('withSqip: expected a NextConfig object')
  }
  const { webpack, turbopack } = nextConfig
  if (webpack != null && typeof webpack !== 'function') {
    throw new TypeError('withSqip: NextConfig.webpack must be a function')
  }
  if (turbopack !== undefined && !isRecord(turbopack)) {
    throw new TypeError('withSqip: NextConfig.turbopack must be an object')
  }
  if (turbopack?.rules !== undefined && !isRecord(turbopack.rules)) {
    throw new TypeError(
      'withSqip: NextConfig.turbopack.rules must be an object'
    )
  }
  if (!isRecord(options)) {
    throw new TypeError('withSqip: options must be an object')
  }
  for (const key of Object.keys(options)) {
    if (key !== 'width' && key !== 'plugins') {
      throw new TypeError(`withSqip: unknown option ${key}`)
    }
  }
  const { width = 300, plugins = defaultPlugins } = options
  if (typeof width !== 'number' || !Number.isSafeInteger(width) || width <= 0) {
    throw new TypeError('withSqip: width must be a positive integer')
  }
  if (!Array.isArray(plugins)) {
    throw new TypeError('withSqip: plugins must be an array')
  }

  const loader = {
    loader: createRequire(import.meta.url).resolve('sqip-webpack-loader'),
    options: {
      width,
      plugins: plugins.map(encodeQuotes)
    }
  }
  const existing = [turbopack?.rules?.[imageGlob] ?? []].flat()
  const turboRule = {
    condition: { query: sqipQuery },
    loaders: [loader],
    as: '*.js'
  }

  return {
    ...nextConfig,
    turbopack: {
      ...turbopack,
      rules: {
        ...turbopack?.rules,
        [imageGlob]: [...existing, turboRule]
      }
    },
    webpack(config, context) {
      const result = webpack ? webpack.call(this, config, context) : config
      const rules = result?.module?.rules
      if (!Array.isArray(rules)) {
        throw new TypeError(
          'withSqip: webpack config must have a module.rules array'
        )
      }
      excludeSqipFromNextImages(rules)
      rules.push({
        test: imageExtension,
        resourceQuery: sqipQuery,
        use: [loader]
      })
      return result
    }
  }
}
