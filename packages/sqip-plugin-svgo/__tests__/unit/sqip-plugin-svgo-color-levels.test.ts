import { optimize } from 'svgo'

import SvgoPlugin from '../../src/sqip-plugin-svgo.js'
import { quantizeColor } from '../../src/quantize-colors.js'

// Runs the real svgo (no mock) to check the opt-in colour quantisation.

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['svgo']
}

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="188">
  <rect width="100%" height="100%" fill="#4c83ac"/>
  <g fill-opacity=".5">
    <path fill="rgb(83, 136, 176)" stroke="none" d="M0 0h10v10z"/>
    <path fill="url(#a)" d="M5 5h10v10z"/>
    <path fill="currentColor" d="M9 9h10v10z"/>
    <path style="fill:#7a1e09;opacity:.5" d="M7 7h10v10z"/>
  </g>
  <linearGradient id="a"><stop offset="0" stop-color="#2b7798"/></linearGradient>
</svg>`

const run = (pluginOptions: Record<string, unknown> = {}, svg = SVG) =>
  new SvgoPlugin({ pluginOptions, options: {}, sqipConfig: mockedConfig })
    .apply(Buffer.from(svg))
    .toString()

describe('sqip-plugin-svgo colorLevels', () => {
  test('colorLevels: 16 snaps colours to the nearest #rgb', () => {
    const out = run({ colorLevels: 16 })
    expect(out).toContain('fill="#48a"') // #4c83ac
    expect(out).toContain('fill="#58a"') // rgb(83,136,176) = #5388b0
    expect(out).toContain('stop-color="#379"') // #2b7798
    expect(out).toContain('#721') // #7a1e09 from the style declaration
    expect(out).not.toMatch(/#[0-9a-f]{6}\b/)
  })

  test('8-digit hex keeps its alpha (regression)', () => {
    const out = run(
      { colorLevels: 16 },
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path fill="#4c83ac80" d="M0 0h10v10z"/><path style="fill:#4c83ac80" d="M0 0h5v5z"/></svg>'
    )
    expect(out).not.toContain('4c83ac')
    expect(out).toMatch(/#4488aa80|#48a8/)
  })

  test('keeps url(), currentColor and none', () => {
    const out = run({ colorLevels: 16 })
    expect(out).toContain('url(#')
    expect(out).toMatch(/currentColor/i)
  })

  test('default output of a curve only differs from plain svgo in the unique id prefix', () => {
    const plugin = new SvgoPlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: mockedConfig
    })
    const curve = `<svg xmlns="http://www.w3.org/2000/svg"><path id="a" fill="#4c83ac" d="M0 0q9 9 20 0z"/><use href="#a" x="9"/></svg>`
    expect(run({}, curve).replace(/s[0-9a-f]{6}__/g, 'prefix__')).toBe(
      optimize(curve, plugin.options).data
    )
  })

  test('styles: keeps strings and urls, handles !important, stays fast', () => {
    const style = (value: string) =>
      run(
        { colorLevels: 16, plugins: [] },
        `<svg xmlns="http://www.w3.org/2000/svg"><path style="${value}"/></svg>`
      )
    for (const kept of [
      `fill:url('paint.svg?x=1;fill:red;v=1#gradient')`,
      `fill:url(paint.svg?x=1;fill:red;v=1#gradient)`,
      `--text:';fill:red;'`
    ]) {
      expect(style(kept)).toContain(kept)
    }
    expect(style('fill:#7a1e09 !important;stroke:#7a1e09')).toContain(
      'fill:#721 !important;stroke:#721'
    )
    // strings elsewhere in the style no longer block quantising
    expect(style(`fill:#7a1e09;--n:'x'`)).toContain(`fill:#721;--n:'x'`)
    const start = performance.now()
    style(`fill:${' '.repeat(5000)}!invalid`)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test('colorLevels never reaches the svgo config', () => {
    const plugin = new SvgoPlugin({
      pluginOptions: { colorLevels: 16 },
      options: {},
      sqipConfig: mockedConfig
    })
    expect(plugin.options).not.toHaveProperty('colorLevels')
  })

  test('rejects invalid levels', () => {
    expect(() => run({ colorLevels: 1 })).toThrow(/colorLevels/)
    expect(() => run({ colorLevels: 2.5 })).toThrow(/colorLevels/)
  })

  test('exposes a CLI option', () => {
    expect(SvgoPlugin.cliOptions.map((o: { name: string }) => o.name)).toEqual([
      'colorLevels'
    ])
  })
})

describe('quantizeColor', () => {
  test.each([
    ['#4c83ac', 16, '#48a'],
    ['#fff', 16, '#fff'],
    ['red', 16, '#f00'],
    ['rgba(10, 20, 30, 0.5)', 16, 'rgba(17,17,34,0.5)'],
    ['rgb(100%, 0%, 50%)', 16, '#f08'],
    // full CSS <number>/<percentage> grammar, comma and space syntax
    ['rgb(7.6e1 131 172)', 16, '#48a'],
    ['rgb(+76, 131, 172)', 16, '#48a'],
    ['RGB(7.6E1, 1.31e2, 172)', 16, '#48a'],
    ['rgb(29.8% 51.4% 67.5% / .5)', 16, 'rgba(68,136,170,0.5)'],
    ['rgba(76 131 172 / 50%)', 16, 'rgba(68,136,170,0.5)'],
    ['rgb(76 131 172 / 1)', 16, '#48a'],
    ['rgb(-20, 300, 172)', 16, '#0fa'],
    ['rgb(76 131 172 / 2)', 16, '#48a'],
    ['rgb(29.8%, 131, 172)', 16, 'rgb(29.8%, 131, 172)'],
    ['rgb(76, 131 172)', 16, 'rgb(76, 131 172)'],
    ['rgb(76 131)', 16, 'rgb(76 131)'],
    ['rgb(1. 2 3)', 16, 'rgb(1. 2 3)'],
    ['rgb(none 131 172)', 16, 'rgb(none 131 172)'],
    ['#4c83ac', 4, '#5aa'],
    ['#4c83ac', 8, '#4992b6'],
    ['#123456', 256, '#123456'],
    ['none', 16, 'none'],
    ['url(#a)', 16, 'url(#a)'],
    ['currentColor', 16, 'currentColor'],
    // 8- and 4-digit hex: rgb snapped, alpha kept as it is
    ['#4c83ac80', 16, '#4488aa80'],
    ['#4C83ACFF', 16, '#48af'],
    ['#4c8a', 16, '#4c8a'],
    ['#4c8a', 4, '#5aaa'],
    ['#12345678', 256, '#12345678'],
    ['hsl(10, 50%, 50%)', 16, 'hsl(10, 50%, 50%)'],
    ['transparent', 16, 'transparent']
  ])('%s at %i levels → %s', (input, levels, expected) => {
    expect(quantizeColor(input, levels)).toBe(expected)
  })
})
