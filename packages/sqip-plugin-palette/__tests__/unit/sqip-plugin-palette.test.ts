import { load as cheerioLoad } from 'cheerio'
import sharp from 'sharp'
import {
  mockedMetadata,
  sqip,
  type SqipImageMetadata,
  type SqipResult
} from 'sqip'

import PalettePlugin from '../../src/sqip-plugin-palette.js'

const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const palette = ['#123', '#456', '#789', '#abc']
const apply = async (
  svg: string,
  option: unknown = palette,
  metadata: SqipImageMetadata = { ...mockedMetadata, type: 'svg' }
) => {
  const plugin = new PalettePlugin({
    pluginOptions: { palette: option },
    options: {},
    sqipConfig: { input: 'mocked', plugins: ['palette'] }
  })
  return (await plugin.apply(Buffer.from(svg), metadata)).toString()
}

const load = (svg: string) => cheerioLoad(svg, { xml: true })

test('maps absolute weighted brightness in caller order, including band edges', async () => {
  const inputs = [
    '#000',
    '#3f3f3f',
    '#404040',
    '#7f7f7f',
    '#808080',
    '#bfbfbf',
    '#c0c0c0',
    '#fff',
    'red',
    'lime',
    'blue'
  ]
  const $ = load(
    await apply(wrap(inputs.map((color) => `<rect fill="${color}"/>`).join('')))
  )
  expect(
    $('rect')
      .toArray()
      .map((node) => $(node).attr('fill'))
  ).toEqual([
    '#123',
    '#123',
    '#456',
    '#456',
    '#789',
    '#789',
    '#abc',
    '#abc',
    '#123',
    '#789',
    '#123'
  ])
})

test('recolours paints throughout SVG while keeping alpha and other paint values', async () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" fill="#000">
    <defs><symbol id="a" stroke="rgba(255,255,255,.25)"/>
    <linearGradient id="g"><stop stop-color="#0007"/></linearGradient>
    <filter id="f"><feFlood flood-color="#ffffff80"/></filter></defs>
    <use href="#a" fill="currentColor" stroke="none" opacity=".8"/>
    <rect fill="url(#g) #fff" fill-opacity=".2" style="stroke:rgba(255 255 255 / 50%) !important;FILL:#fff;stop-color:black;flood-color:#000;opacity:.5"/>
  </svg>`
  const $ = load(await apply(svg))
  expect($('svg').attr('fill')).toBe('#123')
  expect($('symbol').attr('stroke')).toBe('rgba(170,187,204,0.25)')
  expect($('stop').attr('stop-color')).toBe('#1237')
  expect($('feFlood').attr('flood-color')).toBe('#aabbcc80')
  expect($('use').attr()).toMatchObject({
    href: '#a',
    fill: 'currentColor',
    stroke: 'none',
    opacity: '.8'
  })
  expect($('rect').attr()).toMatchObject({
    fill: 'url(#g) #fff',
    'fill-opacity': '.2',
    style:
      'stroke:rgba(170,187,204,0.5) !important;FILL:#abc;stop-color:#123;flood-color:#123;opacity:.5'
  })
})

test('keeps complex value boundaries without skipping neighbouring paints', async () => {
  const $ = load(
    await apply(
      wrap(
        `<rect style="fill:url('paint.svg?x=1;stroke:red#id') #fff;--note:';fill:red;';stroke:/* note */#fff !important;flood-color:none"/>`
      )
    )
  )
  expect($('rect').attr('style')).toBe(
    "fill:url('paint.svg?x=1;stroke:red#id') #fff;--note:';fill:red;';stroke:/* note */#abc !important;flood-color:none"
  )
})

test('accepts a CLI palette and available image swatches in order', async () => {
  const metadata: SqipImageMetadata = {
    ...mockedMetadata,
    type: 'svg',
    palette: {
      ...mockedMetadata.palette,
      Muted: { hex: '#123456' } as NonNullable<
        SqipImageMetadata['palette']['Muted']
      >
    }
  }
  const $ = load(
    await apply(
      wrap('<rect fill="#000"/><rect fill="#fff"/>'),
      'Muted, #ff0',
      metadata
    )
  )
  expect(
    $('rect')
      .toArray()
      .map((node) => $(node).attr('fill'))
  ).toEqual(['#123456', '#ff0'])
})

test.each([
  null,
  ' ',
  [],
  [''],
  [7],
  ['red'],
  ['#1234'],
  ['Missing'],
  ['#000', '']
])('rejects invalid palette %j', async (option) => {
  await expect(apply(wrap(''), option)).rejects.toThrow(/palette/i)
})

test('merges distinct cells only after their paints match, preserving coverage and alpha', async () => {
  const $ = load(
    await apply(
      wrap(`<g transform="translate(1 0)">
    <rect x="0" y="1" width="2" height="1" fill="rgba(10,20,30,.5)"/>
    <rect fill="rgb(40 50 60 / 50%)" height="1" y="1" width="3" x="2"/>
    <rect x="5" y="1" width="1" height="1" fill="rgba(10,20,30,.2)"/>
    <rect x="7" y="1" width="1" height="1" fill="rgba(10,20,30,.5)"/>
  </g>`)
    )
  )
  expect($('g').attr('transform')).toBe('translate(1 0)')
  expect(
    $('rect')
      .toArray()
      .map((node) => $(node).attr())
  ).toEqual([
    { x: '0', y: '1', width: '5', height: '1', fill: 'rgba(17,34,51,0.5)' },
    { x: '5', y: '1', width: '1', height: '1', fill: 'rgba(17,34,51,0.2)' },
    { x: '7', y: '1', width: '1', height: '1', fill: 'rgba(17,34,51,0.5)' }
  ])
})

test('merges real pixels without changing the rendered viewport or transparency', async () => {
  const width = 4
  const data = Buffer.from(
    Array.from({ length: 12 }, (_, i) => [
      i * 4,
      i * 4,
      i * 4,
      [0, 128][i - 5] ?? 255
    ]).flat()
  )
  const input = await sharp(data, { raw: { width, height: 3, channels: 4 } })
    .png()
    .toBuffer()
  const generated = (await sqip({
    input,
    outputFileName: 'grid',
    width,
    plugins: [
      { name: 'pixels', options: { pixels: 4, backgroundColor: '#ff00ff' } }
    ]
  })) as SqipResult
  const source = generated.content.toString()
  const baseline = await apply(
    source.replace('<g', '<g style="stroke:none"'),
    palette,
    generated.metadata
  )
  const merged = await apply(source, palette, generated.metadata)
  expect(
    load(baseline)('rect')
      .toArray()
      .some((node) => Number(node.attribs.x) < 0)
  ).toBe(true)
  expect(load(merged)('rect').length).toBeLessThan(
    load(baseline)('rect').length / 2
  )
  const rgba = (svg: string) =>
    sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  const before = await rgba(baseline)
  expect(before[(width + 1) * 4 + 3]).toBe(0)
  expect(before[(width + 2) * 4 + 3]).toBe(128)
  expect(await rgba(merged)).toEqual(before)
})

const left = '<rect width="1" height="1" fill="#000"/>'
const right = '<rect x="1" width="1" height="1" fill="#222"/>'

test.each([
  `<g>${left}<path d="M0 0h2v1z" fill="#fff"/>${right}</g>`,
  `<g>${left}</g><g>${right}</g>`,
  `<g stroke="#fff">${left}${right}</g>`,
  `<style>rect + rect { stroke: red }</style><g>${left}${right}</g>`,
  `<g>${left}${left}</g>`,
  ...[
    'transform="translate(0 1)"',
    'opacity=".5"',
    'stroke="none"',
    'rx=".5"',
    'id="cell"'
  ].map((attr) => `<g>${left}${right.replace('<rect ', `<rect ${attr} `)}</g>`)
])('preserves noneligible rectangles: %s', async (body) => {
  const $ = load(await apply(wrap(body)))
  expect($('rect')).toHaveLength(2)
  const before = load(wrap(body))
  expect(
    $('rect')
      .toArray()
      .map((node) => ({ ...$(node).attr(), fill: undefined }))
  ).toEqual(
    before('rect')
      .toArray()
      .map((node) => ({ ...before(node).attr(), fill: undefined }))
  )
})

test('a swatch missing from a flat image falls back to the background', async () => {
  const metadata: SqipImageMetadata = {
    ...mockedMetadata,
    type: 'svg',
    backgroundColor: '#FFFFFF00',
    palette: { ...mockedMetadata.palette, DarkMuted: undefined }
  }
  const $ = load(
    await apply(wrap('<rect fill="#000"/>'), ['DarkMuted'], metadata)
  )
  expect($('rect').attr('fill')).toBe('#fff')
})

test.each([['#12'], ['#12345678'], [''], 'a,,b'])(
  'rejects a malformed palette %j in the constructor',
  (option) => {
    expect(
      () =>
        new PalettePlugin({
          pluginOptions: { palette: option },
          options: {},
          sqipConfig: { input: 'mocked', plugins: ['palette'] }
        })
    ).toThrow(/palette/i)
  }
)

test('rejects raster input with a clear SVG-only error', async () => {
  await expect(
    apply('raster bytes', palette, { ...mockedMetadata, type: 'pixel' })
  ).rejects.toThrow(/SVG.*(?:input|generator)/i)
})
