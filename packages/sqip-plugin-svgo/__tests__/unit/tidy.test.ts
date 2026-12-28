import { describe, expect, test } from 'vitest'
import sharp from 'sharp'
import SvgoPlugin from '../../src/sqip-plugin-svgo.js'

const run = (svg: string, pluginOptions = {}) =>
  new SvgoPlugin({
    pluginOptions,
    options: {},
    sqipConfig: { input: '', plugins: [] }
  })
    .apply(Buffer.from(svg))
    .toString()
const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="430" viewBox="0 0 64 43">${body}</svg>`
const pixels = (svg: string) =>
  sharp(Buffer.from(svg)).flatten({ background: '#fff' }).raw().toBuffer()
/** Mean difference per channel, 0 to 255 */
async function difference(a: string, b: string) {
  const [x, y] = await Promise.all([pixels(a), pixels(b)])
  expect(x.length).toBe(y.length)
  return x.reduce((sum, v, i) => sum + Math.abs(v - y[i]), 0) / x.length
}

describe('ellipses', () => {
  test.each([0, 3, 45, 89, 90, 135, 163, 180, 270, -20])(
    'one arc that looks the same, rotated by %i',
    async (angle) => {
      const svg = wrap(
        `<ellipse cx="33" cy="20" rx="19" ry="4" fill="#123" transform="rotate(${angle} 33 20)"/>`
      )
      const result = run(svg)
      expect(result).toMatch(
        /<path fill="#123" d="m-?\d+[ -]\d+a\d+ \d+ \d+ 1 0 1 0"\/>/
      )
      // Half a unit in 64 is 5 of 640 pixels
      expect(await difference(svg, result)).toBeLessThan(5)
    }
  )

  test('keeps an ellipse exact where rounding would show', async () => {
    for (const svg of [
      wrap('<ellipse cx="3.5" cy="8" rx="19" ry="4" fill="#123"/>'),
      wrap(
        '<ellipse cx="38" cy="8" rx="1.5" ry="4" fill="#123" transform="rotate(100 38 8)"/>'
      ),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><ellipse cx="4" cy="4" rx="3" ry="2" fill="#123"/></svg>'
    ]) {
      const result = run(svg)
      expect(result).toContain('<ellipse')
      expect(await difference(svg, result)).toBeLessThan(0.2)
    }
  })
})

test('polygons look the same from every start and in both directions', () => {
  const paths = ['M9 9 40 9 40 30z', 'M40 30 9 9 40 9z', 'M40 9 9 9 40 30z']
  const results = paths.map((d) => run(wrap(`<path fill="#123" d="${d}"/>`)))
  expect(new Set(results).size).toBe(1)
  expect(results[0]).toContain('d="m9 9h31v21"')
})

test('16 colour levels also cover the opacity', () => {
  const shape = (attributes: string) =>
    wrap(`<path d="M1 2q9 9 30 0z" ${attributes}/>`)
  const svgo = { colorLevels: 16 }
  expect(run(shape('fill="#ff0000" fill-opacity=".5"'), svgo)).toContain(
    'fill="#f008"'
  )
  expect(run(shape('fill="rgba(204,170,153,0.99)"'), svgo)).toContain(
    'fill="#ca9"'
  )
  expect(run(shape('fill="#f00" fill-opacity=".5"'))).toContain('.5')
  // It would get the opacity of the group instead
  expect(
    run(
      wrap(
        `<g fill-opacity=".2"><path d="M1 2q9 9 30 0z" fill="#f00" fill-opacity=".5"/><path d="M1 9q9 9 30 0z" fill="#00f"/></g>`
      ),
      svgo
    )
  ).toContain('fill-opacity=".5"')
})

describe('triangles with a stroke that hides their gaps', () => {
  const mesh = (colors: string[]) =>
    wrap(
      `<g stroke-linecap="round">${[
        'M0 0L64 0L30 20L0 0',
        'M64 0L64 43L30 20L64 0',
        'M64 43L64 43L64 0L64 43'
      ]
        .map(
          (d, i) => `<path fill="${colors[i]}" stroke="${colors[i]}" d="${d}"/>`
        )
        .join('')}</g>`
    )

  test('names the color and the corners once', async () => {
    const svg = mesh(['#123', '#456', '#789'])
    const result = run(svg)
    expect(result).toContain('fill="currentColor"')
    expect(result.match(/<path color="#\d{3}" d="M[^"]+z"\/>/g)).toHaveLength(2)
    expect(await difference(svg, result)).toBeLessThan(1)
  })

  test('works with one color for all of them', async () => {
    const svg = mesh(['#123', '#123', '#123'])
    const result = run(svg)
    expect(result).not.toContain('currentColor')
    expect(await difference(svg, result)).toBeLessThan(1)
  })
})

describe('custom shapes', () => {
  const custom = (use: string, attributes = '') =>
    wrap(
      `<defs><symbol id="s" viewBox="100 50 400 200" preserveAspectRatio="none"${attributes}><path d="M100 50L500 50L300 250z" vector-effect="non-scaling-stroke"/></symbol></defs>${use}`
    )

  test('scales the shape once instead of naming a box per use', async () => {
    const svg = custom(
      '<use href="#s" x="4" y="5" width="30" height="15" fill="#123" transform="rotate(20 19 12.5)"/><use href="#s" x="30" y="9" width="20" height="30" fill="#456"/>'
    )
    const result = run(svg)
    expect(result).not.toMatch(/<symbol|vector-effect|<use [^>]*width/)
    expect(result).toMatch(
      /transform="translate\(19 12\.5\)rotate\(20\)scale\(1\.5\)"/
    )
    expect(await difference(svg, result)).toBeLessThan(1)
  })

  test.each([
    ['a stroke', '<use href="#s" width="9" height="9" stroke="#123"/>'],
    [
      'a turn around another point',
      '<use href="#s" width="9" height="9" transform="rotate(20 0 0)"/>'
    ],
    ['no size', '<use href="#s"/>']
  ])('keeps a use with %s', (_, use) => {
    expect(run(custom(use))).toContain('<symbol')
  })
})

test.each([
  [
    'gradients',
    '<linearGradient id="g"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient><ellipse cx="33" cy="20" rx="19" ry="4" fill="url(#g)" transform="rotate(30 33 20)"/>'
  ],
  [
    'strokes',
    '<ellipse cx="33" cy="20" rx="19" ry="4" fill="none" stroke="#123" stroke-dasharray="3 4"/><path fill="none" stroke="#123" stroke-dasharray="3 4" d="M9 9 40 9 40 30z"/>'
  ],
  [
    'open lines and curves',
    '<path fill="#123" d="M1 2q9 9 30 0z"/><path fill="#456" d="M9 9 40 9 40 30zM1 30 9 40 1 40z"/>'
  ]
])('%s look exactly the same', async (_, body) => {
  expect(await difference(wrap(body), run(wrap(body)))).toBeLessThan(0.1)
})

test('leaves an animated svg alone', () => {
  const ellipse = '<ellipse cx="33" cy="20" rx="19" ry="4"'
  expect(
    run(
      wrap(`${ellipse}><animate attributeName="cx" to="9" dur="1s"/></ellipse>`)
    )
  ).toContain('<ellipse')
})
