import { expect, test } from 'vitest'
import sharp from 'sharp'
import SvgoPlugin from '../../src/sqip-plugin-svgo.js'

// SVGs written by hand or exported by other tools must keep their look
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

test.each<[string, string, object?]>([
  [
    'gradients',
    '<linearGradient id="g"><stop stop-color="#f00"/><stop offset="1" stop-color="#00f"/></linearGradient><ellipse cx="33" cy="20" rx="19" ry="4" fill="url(#g)" transform="rotate(30 33 20)"/>'
  ],
  [
    'strokes',
    '<ellipse cx="33" cy="20" rx="19" ry="4" fill="none" stroke="#123" stroke-dasharray="3 4"/><g stroke="#123"><path fill="none" stroke-dasharray="3 4" d="M9 9 40 9 40 30z"/></g>'
  ],
  [
    'curves and several shapes in one path',
    '<path fill="#123" d="M1 2q9 9 30 0z"/><path fill="#456" d="M9 9 40 9 40 30zM1 30 9 40 1 40z"/>'
  ],
  [
    'ellipses in a scaled group',
    '<g transform="scale(8)"><ellipse cx="4" cy="3" rx="3" ry="1" fill="#123"/><ellipse cx="5" cy="4" rx="1" ry="1" fill="#456"/></g>'
  ],
  [
    'ellipses in a nested svg',
    '<svg viewBox="0 0 10 10"><ellipse cx="4" cy="3" rx="3" ry="1" fill="#123"/></svg>'
  ],
  [
    'lines with round caps',
    '<g stroke-linecap="round" fill="#123" stroke="#123" stroke-width="3"><path d="M9 9h40"/><path d="M9 19h40"/><path d="M9 29h30"/></g>'
  ],
  [
    'open corners with round caps',
    '<g stroke-linecap="round" fill="#123" stroke="#123"><path d="M9 9 40 9 40 30"/><path d="M9 19 20 40 1 40"/></g>'
  ],
  [
    'a stroke that comes from the use',
    '<defs><g id="a"><path d="M9 9 40 9 40 30z"/><ellipse cx="15" cy="30" rx="9" ry="4"/></g></defs><use href="#a" fill="none" stroke="#123"/>'
  ],
  [
    'an id outside of defs',
    '<path id="a" fill="#fed" d="M9 9 40 9 40 30z"/><use href="#a" x="5" stroke="#123"/>',
    { plugins: [] }
  ],
  [
    'opacity of a group and its children',
    '<g fill="#f00" fill-opacity=".5333"><path d="M1 2h20v9z"/><path fill="#00f" d="M9 9h20v9z"/><path fill-opacity="1" d="M30 9h20v9z"/></g>',
    { colorLevels: 16 }
  ],
  [
    'symbols that clip, or are not in defs',
    '<symbol id="s" viewBox="0 0 10 10" preserveAspectRatio="none"><circle cx="9" cy="5" r="5"/></symbol><defs><symbol id="t" viewBox="0 0 10 10" preserveAspectRatio="none"><circle cx="9" cy="5" r="5"/></symbol></defs><use href="#s" width="30" height="20" fill="#123"/><use href="#t" x="30" width="30" height="20" fill="#456"/>'
  ],
  [
    'custom shapes with a stroke from the group',
    '<defs><symbol id="s" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"><path d="M0 0L100 0L50 100z" vector-effect="non-scaling-stroke"/></symbol></defs><g stroke="#123" stroke-width="2"><use href="#s" width="30" height="20" fill="#456"/><use href="#s" x="30" width="30" height="20" fill="#456"/></g>'
  ],
  [
    'a filter on a rotated ellipse',
    '<filter id="f"><feOffset dx="9"/></filter><ellipse cx="33" cy="20" rx="19" ry="4" fill="#123" transform="rotate(60 33 20)" filter="url(#f)"/>'
  ],
  [
    'transform-origin',
    '<ellipse cx="33" cy="20" rx="19" ry="4" fill="#123" transform="rotate(60)" transform-origin="33 20"/>'
  ],
  [
    'a closed line in a group with round caps',
    '<g stroke-linecap="round" fill="#123" stroke="#123" stroke-width="3"><path d="M9 9 30 20 9 31z"/><path d="M42 9v24z"/></g>'
  ],
  [
    'triangles with another line join',
    '<g stroke-linecap="round" stroke-linejoin="bevel" fill="#123" stroke="#123" stroke-width="6"><path d="M9 9 30 20 9 31z"/><path d="M35 9 60 20 35 31z"/></g>'
  ],
  [
    'a line that goes back between triangles',
    '<g stroke-linecap="round" stroke-linejoin="round" fill="#123" stroke="#123" stroke-width="3"><path d="M9 9 30 20 9 31 9 9"/><path d="M42 9v24V9"/></g>'
  ],
  [
    'percentages in a symbol',
    '<defs><symbol id="s" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"><rect width="100%" height="50%"/></symbol></defs><use href="#s" width="30" height="20" fill="#456"/>'
  ],
  [
    'inherited paints that only have the same name',
    '<g stroke-linecap="round" fill="#f00" stroke="#00f" stroke-width="4"><path fill="inherit" stroke="inherit" d="M9 9 30 20 9 31 9 9"/><path fill="inherit" stroke="inherit" d="M35 9 60 20 35 31 35 9"/></g>',
    { plugins: [] }
  ],
  [
    'css',
    '<ellipse cx="33" cy="20" rx="19" ry="4" style="fill:none;stroke:#123"/>',
    { plugins: [] }
  ]
])('%s', async (_, body, options = {}) => {
  const [a, b] = await Promise.all([
    pixels(wrap(body)),
    pixels(run(wrap(body), options))
  ])
  const strong = a.filter((value, i) => Math.abs(value - b[i]) > 40).length
  // Antialiased edges may shift a little, that is svgo rounding
  expect(strong / a.length).toBeLessThan(0.002)
})

test('an ellipse on a flat canvas that gets stretched stays exact', () => {
  expect(
    run(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="430" viewBox="0 0 64 4" preserveAspectRatio="none"><ellipse cx="33" cy="2" rx="19" ry="1"/></svg>'
    )
  ).toContain('<ellipse')
})

test('a shape on a tiny canvas keeps its size', () => {
  expect(
    run(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 .01 .01"><defs><symbol id="s" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible"><path d="M0 0L100 0L50 100z"/></symbol></defs><use href="#s" width=".005" height=".005"/></svg>',
      { floatPrecision: 3 }
    )
  ).toContain('width=".005"')
})

test('an outline with thousands of corners is fast', () => {
  const points = Array.from({ length: 3000 }, (_, i) => {
    const angle = (i / 3000) * 2 * Math.PI
    const radius = 15 + (i % 7)
    const x = 32 + radius * Math.cos(angle)
    const y = 21 + radius * Math.sin(angle)
    return `${x.toFixed(3)} ${y.toFixed(3)}`
  })
  const start = performance.now()
  run(wrap(`<path fill="#123" d="M${points.join('L')}z"/>`))
  expect(performance.now() - start).toBeLessThan(5000)
})

test('output options of svgo still work', () => {
  const svg = wrap('<path fill="#123" d="M9 9 40 9 40 30z"/>')
  expect(run(svg, { datauri: 'base64' })).toMatch(
    /^data:image\/svg\+xml;base64,/
  )
  expect(run(svg, { js2svg: { pretty: true } })).toContain('\n')
})
