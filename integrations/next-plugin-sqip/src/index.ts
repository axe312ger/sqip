import { createRequire } from 'node:module'
import type { NextConfig } from 'next'

export interface SqipOptions {
  /** Width used to generate the preview. Defaults to 128. */
  width?: number
}

const imageGlob = '*.{jpg,jpeg,png,gif,webp}'
const imageExtension = /\.(?:jpg|jpeg|png|gif|webp)$/
const sqipQuery = /(?:^\?|&)sqip(?:&|$)/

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
    if (key !== 'width') throw new TypeError(`withSqip: unknown option ${key}`)
  }
  const { width = 128 } = options
  if (typeof width !== 'number' || !Number.isSafeInteger(width) || width <= 0) {
    throw new TypeError('withSqip: width must be a positive integer')
  }

  const loader = {
    loader: createRequire(import.meta.url).resolve('sqip-webpack-loader'),
    options: {
      width,
      plugins: [
        { name: 'primitive', options: { numberOfPrimitives: 4, mode: 0 } },
        'blur',
        'svgo',
        'data-uri'
      ]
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
