import { load as cheerioLoad } from 'cheerio'
import { mockedMetadata, type SqipImageMetadata } from 'sqip'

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

test('rejects raster input with a clear SVG-only error', async () => {
  await expect(
    apply('raster bytes', palette, { ...mockedMetadata, type: 'pixel' })
  ).rejects.toThrow(/SVG.*(?:input|generator)/i)
})
