import { load as cheerioLoad } from 'cheerio'

import SvgoPlugin from '../../src/sqip-plugin-svgo'

// Runs the real svgo with the configuration of the plugin, to ensure our
// config is valid for the installed version of svgo.

const mockedConfig = {
  input: 'mocked',
  output: 'mocked',
  plugins: ['svgo']
}

const UNOPTIMIZED_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generator: some editor -->
<svg xmlns="http://www.w3.org/2000/svg" width="300" height="188" viewBox="0 0 300 188">
  <title>A title</title>
  <desc>A description</desc>
  <defs>
    <linearGradient id="unused-gradient"></linearGradient>
  </defs>
  <script>alert('nope')</script>
  <rect   width="100%"   height="100%"   fill="#ff0000" />
  <g>
    <g transform="translate(10.123456789, 20.987654321)">
      <path fill="rgb(0, 128, 255)" d="M 10.123456 20.654321 L 30.111111 40.222222 L 50.333333 60.444444 Z" />
    </g>
  </g>
  <g></g>
</svg>`

const run = (pluginOptions = {}, svg = UNOPTIMIZED_SVG) => {
  const plugin = new SvgoPlugin({
    pluginOptions,
    options: {},
    sqipConfig: mockedConfig
  })
  return plugin.apply(Buffer.from(svg)).toString()
}

describe('sqip-plugin-svgo with real svgo', () => {
  test('returns a smaller and still valid svg', () => {
    const result = run()
    const $ = cheerioLoad(result, { xml: true })

    expect(result.length).toBeLessThan(UNOPTIMIZED_SVG.length / 2)
    expect($('svg')).toHaveLength(1)
    expect($('svg rect')).toHaveLength(1)
    expect($('svg path')).toHaveLength(1)
  })

  const shapeSvg = (d: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="188"><defs><symbol id="s" viewBox="600 600 100 90"><path d="${d}"/></symbol></defs><use href="#s" width="50" height="50"/><use href="#s" x="60" width="50" height="50"/></svg>`

  test('keeps reused shapes with coordinates outside of the canvas', () => {
    const $ = cheerioLoad(run({}, shapeSvg('M600 600L700 600L650 690z')), {
      xml: true
    })
    expect($('symbol path')).toHaveLength(1)
    expect($('use')).toHaveLength(2)
    expect($('use').attr('href')).toBe(`#${$('symbol').attr('id')}`)
  })

  test('ids of different svgs do not clash', () => {
    const [a, b] = ['M600 600L700 600L650 690z', 'M600 600L700 690L650 600z']
      .map((d) => cheerioLoad(run({}, shapeSvg(d)), { xml: true }))
      .map(($) => $('symbol').attr('id'))
    expect(a).toBeTruthy()
    expect(a).not.toBe(b)
  })

  test('keeps dimensions and viewBox', () => {
    const $ = cheerioLoad(run(), { xml: true })

    expect($('svg').attr('width')).toBe('300')
    expect($('svg').attr('height')).toBe('188')
    expect($('svg').attr('viewBox')).toBe('0 0 300 188')
  })

  test('removes everything that is not needed to render the image', () => {
    const result = run()

    expect(result.startsWith('<svg')).toBe(true)
    expect(result).not.toContain('<?xml')
    expect(result).not.toContain('<!--')
    expect(result).not.toContain('<title')
    expect(result).not.toContain('<desc')
    expect(result).not.toContain('<defs')
    expect(result).not.toContain('<script')
    expect(result).not.toContain('\n')
  })

  test('shortens colors and numbers', () => {
    const result = run()

    expect(result).toContain('fill="red"')
    expect(result).toContain('#0080ff')
    expect(result).not.toMatch(/\d\.\d{2,}/)
  })

  test('is stable when applied twice', () => {
    const once = run()
    expect(run({}, once)).toBe(once)
  })

  test('plugin options replace the default config', () => {
    const result = run({ multipass: false, plugins: ['removeComments'] })

    expect(result).not.toContain('<!--')
    // Everything else is left alone
    expect(result).toContain('<title>A title</title>')
    expect(result).toContain('20.654321')
  })
})
