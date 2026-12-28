import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import { defaultPlugins } from 'sqip'
import { withSqip } from '../../src/index.js'

const imageGlob = '*.{jpg,jpeg,png,gif,webp}'
const require = createRequire(import.meta.url)

describe('withSqip', () => {
  it('adds a JavaScript loader to Turbopack without replacing existing rules or options', () => {
    const existing = { loaders: ['some-loader'] }
    const rules = { '*.md': ['markdown-loader'], [imageGlob]: existing }
    const resolveAlias = { alias: './module' }
    const base = { reactStrictMode: true, turbopack: { rules, resolveAlias } }
    const wrapped = withSqip(base)
    const [original, sqip] = wrapped.turbopack!.rules![imageGlob] as [
      typeof existing,
      { loaders: unknown[]; as: string; condition: { query: RegExp } }
    ]

    expect(wrapped.reactStrictMode).toBe(true)
    expect(wrapped.turbopack!.resolveAlias).toBe(resolveAlias)
    expect(wrapped.turbopack!.rules!['*.md']).toBe(rules['*.md'])
    expect(base.turbopack.rules[imageGlob]).toBe(existing)
    expect(original).toBe(existing)
    expect(sqip.as).toBe('*.js')
    expect(sqip.loaders).toEqual([
      {
        loader: require.resolve('sqip-webpack-loader'),
        options: {
          width: 300,
          plugins: defaultPlugins.map((plugin) =>
            plugin === 'data-uri'
              ? { name: plugin, options: { encodeQuotes: true } }
              : plugin
          )
        }
      }
    ])
    for (const match of ['?sqip', '?foo=1&sqip', '?sqip&foo=1']) {
      expect(sqip.condition.query.test(match), match).toBe(true)
    }
    for (const miss of ['', '?notsqip', '?sqip2', '?sqip=no', '?foo=sqip']) {
      expect(sqip.condition.query.test(miss), miss).toBe(false)
    }
    const shorthand = ['existing-loader']
    const withShorthand = withSqip({
      turbopack: { rules: { [imageGlob]: shorthand } }
    })
    expect(withShorthand.turbopack!.rules![imageGlob]).toEqual([
      ...shorthand,
      sqip
    ])
  })

  it('keeps a given encodeQuotes', () => {
    const plugin = {
      name: 'sqip-plugin-data-uri',
      options: { encodeQuotes: false }
    }
    const wrapped = withSqip({}, { plugins: [plugin] })
    const [rule] = wrapped.turbopack!.rules![imageGlob] as [
      { loaders: [{ options: { plugins: unknown[] } }] }
    ]
    expect(rule.loaders[0].options.plugins).toEqual([plugin])
  })

  it('runs the given SQIP plugins in both bundlers', () => {
    const plugins = ['shapes', 'svgo', 'data-uri']
    const wrapped = withSqip({}, { plugins })
    const [rule] = wrapped.turbopack!.rules![imageGlob] as [
      { loaders: [{ options: unknown }] }
    ]
    expect(rule.loaders[0].options).toEqual({
      width: 300,
      plugins: [
        'shapes',
        'svgo',
        { name: 'data-uri', options: { encodeQuotes: true } }
      ]
    })
    const config = { module: { rules: [] as { use: unknown[] }[] } }
    wrapped.webpack!(config, {} as never)
    expect(config.module.rules[0].use).toEqual(rule.loaders)
    expect(() => withSqip({}, { plugins: 'shapes' as never })).toThrow(
      'plugins must be an array'
    )
  })

  it('preserves webpack hook context and returned config, nesting and query exclusions', () => {
    const exclusions = { not: [/metadata/] }
    const images = { loader: 'next-image-loader', resourceQuery: exclusions }
    const ordinary = { loader: 'another-loader' }
    const config = { module: { rules: [{ oneOf: [images, ordinary] }] } }
    const original = { module: { rules: [] } }
    const context = { dev: true } as Parameters<
      NonNullable<ReturnType<typeof withSqip>['webpack']>
    >[1]
    const webpack = vi.fn(function (this: unknown) {
      expect(this).toBe(owner)
      return config
    })
    const owner = withSqip({ webpack }, { width: 64 })

    expect(owner.webpack!(original, context)).toBe(config)
    expect(webpack).toHaveBeenCalledExactlyOnceWith(original, context)
    expect(original.module.rules).toEqual([])
    expect(config.module.rules[0].oneOf[1]).toBe(ordinary)
    expect(exclusions.not).toEqual([/metadata/])
    expect(images.resourceQuery).toEqual({
      and: [exclusions, { not: expect.any(RegExp) }]
    })
    expect(config.module.rules[1]).toMatchObject({
      test: expect.any(RegExp),
      resourceQuery: expect.any(RegExp),
      use: [
        {
          loader: require.resolve('sqip-webpack-loader'),
          options: { width: 64 }
        }
      ]
    })
    const rule = config.module.rules[1] as unknown as {
      test: RegExp
      resourceQuery: RegExp
    }
    expect(rule.test.test('image.jpg')).toBe(true)
    expect(rule.test.test('page.js')).toBe(false)
    expect(rule.resourceQuery.test('?sqip')).toBe(true)
    expect(rule.resourceQuery.test('?notsqip')).toBe(false)
    expect(rule.resourceQuery.test('')).toBe(false)
  })

  it('accepts webpack configs without Next static images', () => {
    const config = { module: { rules: [null, false, '...'] } }
    const wrapped = withSqip({ images: { disableStaticImages: true } })
    expect(wrapped.webpack!(config, {} as never)).toBe(config)
    expect(config.module.rules).toHaveLength(4)
  })

  it('reports invalid options and config without hiding hook failures', () => {
    for (const width of [0, -1, 1.5, Infinity, '128']) {
      expect(() => withSqip({}, { width } as never)).toThrow(
        /width.*positive integer/
      )
    }
    expect(() => withSqip({}, { quality: 1 } as never)).toThrow(
      /unknown option quality/
    )
    expect(() => withSqip(null as never)).toThrow(/NextConfig object/)
    expect(() => withSqip({ webpack: true } as never)).toThrow(
      /webpack.*function/
    )
    expect(() => withSqip({ turbopack: { rules: [] } } as never)).toThrow(
      /turbopack.rules.*object/
    )
    expect(() => withSqip().webpack!({}, {} as never)).toThrow(/module.rules/)

    const error = new Error('webpack hook failed')
    const wrapped = withSqip({
      webpack() {
        throw error
      }
    })
    expect(() => wrapped.webpack!({}, {} as never)).toThrow(error)
  })
})
