import { resolve } from 'path'

import sharp from 'sharp'
import { load as cheerioLoad, type CheerioAPI } from 'cheerio'
import { sqip, mockedMetadata, SqipResult, PluginResolver } from 'sqip'

import ShapePlugin from '../../src/sqip-plugin-shape-transform.js'

const FILE_DEMO_BEACH = resolve(
  __dirname,
  '../../../..',
  '__tests__',
  'fixtures',
  'beach.jpg'
)

// Run a real generator through the sqip core
async function generate(plugin: PluginResolver): Promise<SqipResult> {
  return (await sqip({
    input: FILE_DEMO_BEACH,
    plugins: [plugin],
    silent: true
  })) as SqipResult
}

async function applyShape(
  generated: SqipResult,
  options: Record<string, unknown> = {}
): Promise<CheerioAPI> {
  const plugin = new ShapePlugin({
    pluginOptions: options,
    options: {},
    sqipConfig: { input: 'mocked', plugins: ['shape-transform'] }
  })
  const result = await plugin.apply(generated.content, {
    ...generated.metadata
  })
  return cheerioLoad(result.toString(), { xml: true })
}

const load = (r: SqipResult) => cheerioLoad(r.content.toString(), { xml: true })

const nums = (s: string) => (s.match(/-?[\d.]+/g) || []).map(Number)
const fmt = (n: number) => String(Number(n.toFixed(3)))

function pointsBox(points: number[]) {
  const xs = points.filter((_, i) => i % 2 === 0)
  const ys = points.filter((_, i) => i % 2 === 1)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return {
    x: fmt(x),
    y: fmt(y),
    width: fmt(Math.max(...xs) - x),
    height: fmt(Math.max(...ys) - y)
  }
}

function expectedBox(el: { name: string; attribs: Record<string, string> }) {
  const a = el.attribs
  if (el.name === 'rect') {
    return { x: a.x, y: a.y, width: a.width, height: a.height }
  }
  if (el.name === 'ellipse') {
    const [cx, cy, rx, ry] = [a.cx, a.cy, a.rx, a.ry].map(Number)
    return {
      x: fmt(cx - rx),
      y: fmt(cy - ry),
      width: fmt(2 * rx),
      height: fmt(2 * ry)
    }
  }
  return pointsBox(nums(a.points || a.d))
}

function expectSingleSymbol($: CheerioAPI) {
  expect($('defs')).toHaveLength(1)
  expect($('symbol')).toHaveLength(1)
  const id = $('symbol').attr('id')
  expect(id).toMatch(/^s[0-9a-f]{6}$/)
  $('use').each((_, el) => {
    expect(el.attribs.href).toBe(`#${id}`)
  })
}

// primitive is random and rounding differs in the last digit now and then
function expectBox(
  actual: Record<string, string>,
  expected: Record<string, string>
) {
  for (const key of ['x', 'y', 'width', 'height']) {
    expect(Math.abs(Number(actual[key]) - Number(expected[key]))).toBeLessThan(
      0.0021
    )
  }
}

function useBox($: CheerioAPI, index: number) {
  const { x, y, width, height } = $('use').get(index)!.attribs
  return { x, y, width, height }
}

describe('sqip-plugin-shape-transform', () => {
  test('cliOptions', () => {
    expect(
      ShapePlugin.cliOptions.map((option: { name: string }) => option.name)
    ).toEqual(['shape', 'rotate', 'scale'])
  })

  test('throws on non svg input', async () => {
    const plugin = new ShapePlugin({
      pluginOptions: {},
      options: {},
      sqipConfig: { input: 'mocked', plugins: ['shape-transform'] }
    })
    await expect(
      plugin.apply(Buffer.from(''), { ...mockedMetadata, type: 'pixel' })
    ).rejects.toThrow(/needs a svg/)
  })

  describe('pixels', () => {
    let generated: SqipResult
    beforeAll(async () => {
      generated = await generate({ name: 'pixels', options: { pixels: 4 } })
    })

    test('replaces every pixel rect', async () => {
      const $in = load(generated)
      const rects = $in('rect').toArray()
      expect(rects.length).toBeGreaterThan(0)

      const $ = await applyShape(generated, { shape: 'heart' })
      expectSingleSymbol($)
      expect($('rect')).toHaveLength(0)
      expect($('use')).toHaveLength(rects.length)
      // Stays in the translated group of the generator
      expect($('svg > g > use')).toHaveLength(rects.length)

      rects.forEach((rect, i) => {
        const { x, y, width, height, fill } = rect.attribs
        expectBox(useBox($, i), { x, y, width, height })
        expect($('use').get(i)!.attribs.fill).toBe(fill)
      })
      expect($('use').attr('transform')).toBeUndefined()
    })

    test('rotate and scale', async () => {
      const first = load(generated)('rect').get(0)!.attribs
      const [x, y, w, h] = [first.x, first.y, first.width, first.height].map(
        Number
      )
      const cx = x + w / 2
      const cy = y + h / 2

      const $ = await applyShape(generated, { rotate: 45, scale: 0.5 })
      expectBox(useBox($, 0), {
        x: fmt(cx - w / 4),
        y: fmt(cy - h / 4),
        width: fmt(w / 2),
        height: fmt(h / 2)
      })
      expect($('use').attr('transform')).toBe(
        `rotate(45 ${fmt(cx)} ${fmt(cy)})`
      )
    })
  })

  describe('primitive', { timeout: 30_000 }, () => {
    const primitive = (mode: number) =>
      generate({
        name: 'primitive',
        options: { mode, numberOfPrimitives: 6 }
      })

    function expectBackgroundUntouched($in: CheerioAPI, $: CheerioAPI) {
      const background = $in('svg > rect').get(0)!.attribs
      expect(background.width).toBe('100%')
      expect($('svg > rect')).toHaveLength(1)
      expect($('svg > rect').get(0)!.attribs).toEqual(background)
    }

    test('mode 0: keeps rotated groups', async () => {
      const generated = await primitive(0)
      const $in = load(generated)
      const shapes = $in('svg > g').find('rect, ellipse, polygon').toArray()

      const $ = await applyShape(generated, { rotate: 30, scale: 2 })
      expectSingleSymbol($)
      expectBackgroundUntouched($in, $)
      expect($('use')).toHaveLength(shapes.length)
      expect($('svg > g').find('rect, ellipse, polygon')).toHaveLength(0)

      shapes.forEach((shape, i) => {
        const use = $('use').get(i)!
        expect(use.attribs.fill).toBe(shape.attribs.fill)
        expect(use.attribs['fill-opacity']).toBe(shape.attribs['fill-opacity'])
        // Same parent, so the generator's translate/rotate/scale group stays
        expect(use.parent && 'attribs' in use.parent).toBe(true)
        expect((use.parent as typeof use).attribs.transform).toBe(
          (shape.parent as typeof shape).attribs.transform
        )
      })

      // Every shape: own bbox scaled by 2 around its center, rotated around it
      shapes.forEach((shape, i) => {
        const box = expectedBox(shape)
        const [x, y, w, h] = [box.x, box.y, box.width, box.height].map(Number)
        const cx = x + w / 2
        const cy = y + h / 2
        expectBox(useBox($, i), {
          x: fmt(cx - w),
          y: fmt(cy - h),
          width: fmt(2 * w),
          height: fmt(2 * h)
        })
        const [angle, rx, ry] = nums($('use').get(i)!.attribs.transform)
        expect(angle).toBe(30)
        expect(Math.abs(rx - cx)).toBeLessThan(0.0021)
        expect(Math.abs(ry - cy)).toBeLessThan(0.0021)
      })
    })

    test.each([1, 8])('mode %i: polygons', async (mode) => {
      const generated = await primitive(mode)
      const $in = load(generated)
      const polygons = $in('polygon').toArray()
      expect(polygons.length).toBeGreaterThan(0)

      const $ = await applyShape(generated, { shape: 'star' })
      expectSingleSymbol($)
      expectBackgroundUntouched($in, $)
      expect($('polygon')).toHaveLength(0)
      expect($('use')).toHaveLength(polygons.length)
      polygons.forEach((polygon, i) => {
        expectBox(useBox($, i), pointsBox(nums(polygon.attribs.points)))
        expect($('use').get(i)!.attribs.fill).toBe(polygon.attribs.fill)
      })
    })

    test('mode 3: ellipses', async () => {
      const generated = await primitive(3)
      const $in = load(generated)
      const ellipses = $in('ellipse').toArray()
      expect(ellipses.length).toBeGreaterThan(0)

      const $ = await applyShape(generated, { shape: 'square' })
      expectSingleSymbol($)
      expectBackgroundUntouched($in, $)
      expect($('use')).toHaveLength(ellipses.length)
      ellipses.forEach((ellipse, i) => {
        const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((a) =>
          Number(ellipse.attribs[a])
        )
        expectBox(useBox($, i), {
          x: fmt(cx - rx),
          y: fmt(cy - ry),
          width: fmt(2 * rx),
          height: fmt(2 * ry)
        })
        expect($('use').get(i)!.attribs.fill).toBe(ellipse.attribs.fill)
      })
    })

    test('mode 6: stroke-only bezier paths stay untouched', async () => {
      const generated = await primitive(6)
      const $in = load(generated)
      const paths = $in('path').toArray()
      expect(paths.length).toBeGreaterThan(0)

      const $ = await applyShape(generated)
      expectSingleSymbol($)
      expectBackgroundUntouched($in, $)
      expect($('use')).toHaveLength(0)
      expect(
        $('svg > g > path')
          .toArray()
          .map((p) => p.attribs)
      ).toEqual(paths.map((p) => p.attribs))
    })
  })

  describe('triangle', () => {
    test('replaces every filled triangle path', async () => {
      const generated = await generate({ name: 'triangle' })
      const $in = load(generated)
      const paths = $in('path').toArray()
      expect(paths.length).toBeGreaterThan(0)

      const $ = await applyShape(generated, { shape: 'circle' })
      expectSingleSymbol($)
      expect($('path')).toHaveLength(1) // the symbol geometry
      expect($('use')).toHaveLength(paths.length)
      // Inherited stroke-width/linecap of the group are kept by not overriding them
      expect($('g[stroke-width="1"] > use')).toHaveLength(paths.length)
      expect($('symbol path').attr('vector-effect')).toBe('non-scaling-stroke')

      paths.forEach((path, i) => {
        const use = $('use').get(i)!.attribs
        expect(use.fill).toBe(path.attribs.fill)
        expect(use.stroke).toBe(path.attribs.stroke)
        expect(use['stroke-width']).toBeUndefined()
        expectBox(useBox($, i), pointsBox(nums(path.attribs.d)))
      })
    })
  })

  test('resolves through the sqip core by name', async () => {
    const result = (await sqip({
      input: FILE_DEMO_BEACH,
      plugins: [
        { name: 'pixels', options: { pixels: 2 } },
        { name: 'shape-transform', options: { shape: 'heart' } }
      ],
      silent: true
    })) as SqipResult
    const $ = cheerioLoad(result.content.toString(), { xml: true })
    expectSingleSymbol($)
    expect($('use').length).toBeGreaterThan(0)
    expect($('rect')).toHaveLength(0)
  })

  test.each([
    [{ scale: NaN }, 'scale must be'],
    [{ scale: 0 }, 'scale must be'],
    [{ scale: -1 }, 'scale must be'],
    [{ rotate: NaN }, 'rotate must be']
  ])('rejects %j', (pluginOptions, message) => {
    expect(
      () =>
        new ShapePlugin({
          pluginOptions,
          options: {},
          sqipConfig: { input: 'mocked', plugins: ['shape-transform'] }
        })
    ).toThrow(message)
  })

  test.each([
    ['rect in viewBox units', '<rect width="64" height="43" fill="#111"/>'],
    ['path written by SVGO', '<path fill="#111" d="M0 0h64v43H0z"/>'],
    ['path with absolute edges', '<path fill="#111" d="M0 0H64V43H0z"/>'],
    [
      'offset path with mixed edges',
      '<path fill="#111" d="M-1 -1H65v45h-66z"/>'
    ]
  ])('keeps a full-size background %s', async (_, background) => {
    const $ = await applyShape({
      content: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200" viewBox="0 0 64 43">${background}<rect x="1" y="1" width="9" height="9"/></svg>`
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect($('use')).toHaveLength(1)
  })

  test('drops the crisp edges of pixels, which would make shapes jagged', async () => {
    const generated = await generate({ name: 'pixels', options: {} })
    expect(generated.content.toString()).toContain('crispEdges')
    const $ = await applyShape(generated, { shape: 'circle' })
    expect($('use').length).toBeGreaterThan(0)
    expect($('[shape-rendering]')).toHaveLength(0)
  })

  test.each(['M.1 .1h.2v.2h-.2z', 'M.1 .1H.3V.3H.1z', 'M.1 .1H.3v.2H.1z'])(
    'keeps a full-size background path %s at a fractional viewBox origin',
    async (d) => {
      const $ = await applyShape({
        content: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox=".1 .1 .2 .2"><path fill="#111" d="${d}"/><rect x=".12" y=".12" width=".02" height=".02"/></svg>`
        ),
        metadata: { ...mockedMetadata, type: 'svg' }
      } as SqipResult)
      expect($('svg > [fill="#111"]').not('use')).toHaveLength(1)
      expect($('use')).toHaveLength(1)
    }
  )

  test('preserves unfilled and definition geometry and copies rendering attributes', async () => {
    const $ = await applyShape({
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43">
          <g fill="none"><g>
            <path id="inherited" d="M1 1h8v8z" stroke="black"/>
            <rect id="inherited-rect" x="1" y="1" width="8" height="8"/>
            <circle cx="5" cy="5" r="3" fill="blue"/>
          </g></g>
          <g style="fill:none"><ellipse id="inherited-style" cx="5" cy="5" rx="3" ry="2"/></g>
          <path id="inline" d="M1 1h8v8z" fill="red" style="stroke:black; fill: none !important"/>
          <defs><rect id="definition" width="4" height="4"/></defs>
          <clipPath id="clip"><g><rect width="4" height="4"/></g></clipPath>
          <mask id="mask"><rect width="4" height="4"/></mask>
          <pattern id="pattern"><rect width="4" height="4"/></pattern>
          <filter id="filter"><feGaussianBlur stdDeviation="1"/></filter>
          <rect x="1" y="1" width="8" height="8" clip-path="url(#clip)"
            mask="url(#mask)" filter="url(#filter)" fill="none" style="fill:red;opacity:.5"/>
        </svg>`),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect
      .soft($('#inherited, #inherited-rect, #inherited-style, #inline'))
      .toHaveLength(4)
    expect
      .soft($('#definition, clipPath rect, mask rect, pattern rect'))
      .toHaveLength(4)
    expect.soft($('g > use[fill="blue"]')).toHaveLength(1)
    expect
      .soft($('svg > g:has(> use[x]):not([fill="none"] > *)').last().attr())
      .toMatchObject({
        'clip-path': 'url(#clip)',
        mask: 'url(#mask)',
        filter: 'url(#filter)',
        style: 'fill:red;opacity:.5'
      })
  })

  test('keeps offset viewBox backgrounds and rejects inherited preset names', async () => {
    const input = {
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 5 64 43">
          <rect id="background-rect" x="-10" y="5" width="64" height="43"/>
          <path id="background-path" d="M-10 5h64v43H-10z"/>
          <rect x="-9" y="6" width="64" height="43"/>
        </svg>`),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult
    const $ = await applyShape(input)
    expect.soft($('#background-rect, #background-path')).toHaveLength(2)
    expect.soft($('svg > use')).toHaveLength(1)
    expect.soft($('svg > use').attr('x')).toBe('-9')
    await expect
      .soft(applyShape(input, { shape: 'toString' }))
      .rejects.toThrow('shape "toString" is neither SVG markup')
  })

  test('uses metadata size for the background when the svg has no viewBox or size', async () => {
    const input = {
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg">
          <rect id="background-rect" x="0" y="0" width="64" height="43"/>
          <rect x="4" y="4" width="8" height="8"/>
        </svg>`),
      metadata: { ...mockedMetadata, width: 64, height: 43, type: 'svg' }
    } as SqipResult
    const $ = await applyShape(input)
    expect.soft($('#background-rect')).toHaveLength(1)
    expect.soft($('svg > use')).toHaveLength(1)
    expect.soft($('svg > use').attr('x')).toBe('4')
  })

  test('uses metadata size for the background when the viewBox is empty', async () => {
    const $ = await applyShape({
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="">
          <rect id="background" width="64" height="43"/>
          <rect x="4" y="4" width="8" height="8"/>
        </svg>`),
      metadata: { ...mockedMetadata, width: 64, height: 43, type: 'svg' }
    } as SqipResult)
    expect.soft($('#background')).toHaveLength(1)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test.each(['0 0 0 10', '0 0 10 10 20', '0 0 10px 10'])(
    'prefers root dimensions over metadata when viewBox "%s" is invalid',
    async (viewBox) => {
      const $ = await applyShape({
        content: Buffer.from(`
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="64" height="43">
            <rect id="background" width="64" height="43"/>
            <rect x="0" y="0" width="10" height="10"/>
          </svg>`),
        metadata: { ...mockedMetadata, width: 128, height: 86, type: 'svg' }
      } as SqipResult)
      expect($('#background')).toHaveLength(1)
      expect($('svg > use').attr('width')).toBe('10')
    }
  )

  test('treats an origin rect as a shape when metadata dimensions are zero', async () => {
    const $ = await applyShape({
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg">
          <rect id="shape" width="8" height="8"/>
        </svg>`),
      metadata: { ...mockedMetadata, width: 0, height: 0, type: 'svg' }
    } as SqipResult)
    expect.soft($('#shape')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('keeps a 100% background without any numeric size and still transforms shapes', async () => {
    const $ = await applyShape({
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg">
          <rect id="bg" width="100%" height="100%" fill="#111"/>
          <rect id="shape" width="8" height="8"/>
        </svg>`),
      metadata: { ...mockedMetadata, width: 0, height: 0, type: 'svg' }
    } as SqipResult)
    expect.soft($('#bg')).toHaveLength(1)
    expect.soft($('#shape')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('keeps the compact offset background path SVGO writes', async () => {
    // optimize(<rect x="-10" y="-20" width="100" height="100"/>, convertShapeToPath) output
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -20 100 100"><path fill="#111" d="M-10-20H90V80H-10z"/><rect x="1" y="1" width="9" height="9"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test.each([
    [
      '10 20 100 100',
      'M10 20v100h100V20Z',
      '<rect x="11" y="21" width="9" height="9"/>'
    ],
    [
      '10 20 100 100',
      'M10 20V120H110V20H10z',
      '<rect x="11" y="21" width="9" height="9"/>'
    ],
    [
      '1000000000 0 1 1',
      'M1000000000 0h1v1h-1z',
      '<rect x="1000000000.1" y=".1" width=".2" height=".2"/>'
    ]
  ])(
    'keeps background path %s %s and transforms the foreground',
    async (viewBox, d, foreground) => {
      const $ = await applyShape({
        content: Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"><path fill="#111" d="${d}"/>${foreground}</svg>`
        ),
        metadata: { ...mockedMetadata, type: 'svg' }
      } as SqipResult)
      expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
      expect.soft($('svg > use')).toHaveLength(1)
    }
  )

  test('uses metadata only for the missing root dimension', async () => {
    const $ = await applyShape({
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg" width="64">
          <rect id="bg" width="64" height="43" fill="#111"/>
          <rect id="shape" x="1" y="1" width="8" height="8"/>
        </svg>`),
      metadata: { ...mockedMetadata, width: 128, height: 43, type: 'svg' }
    } as SqipResult)
    expect.soft($('#bg')).toHaveLength(1)
    expect.soft($('#shape')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test.each([
    'fill: none; fill: /* unset */',
    'fill: none !important; fill: red',
    'fill: red; fill: /* x */ none'
  ])('inline style %j leaves the outline unfilled', async (style) => {
    const $ = await applyShape({
      content: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43"><path id="outline" d="M1 1h8v8z" stroke="black" style="${style}"/><rect id="shape" x="20" y="20" width="8" height="8"/></svg>`
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#outline')).toHaveLength(1)
    expect.soft($('#shape')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('a near-rect trapezoid at a large viewBox origin is a shape, not the background', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1000000000 0 1 1"><path fill="#111" d="M1000000000 0h1v1h-1z"/><path id="trapezoid" fill="#222" d="M1000000000 0h1v1h-.5z"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('#trapezoid')).toHaveLength(0)
    expect.soft($('svg > use[fill="#222222"]')).toHaveLength(1)
  })

  test('half-unit y mismatches at a huge x origin are shapes, not the background', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1000000000000000 0 1 1"><path fill="#111" d="M1000000000000000 0h1v1h-1z"/><rect id="half" fill="#222" x="1000000000000000" y="0" width="1" height=".5"/><path id="trapezoid" fill="#333" d="M1000000000000000 0v1h1v-.5z"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('#half, #trapezoid')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(2)
  })

  test('quarter-unit partial covers at a huge origin are shapes, not the background', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1000000000000000 0 1 1"><path fill="#111" d="M1000000000000000 0h1v1h-1z"/><rect id="narrow" fill="#222" x="1000000000000000" y="0" width=".75" height="1"/><path id="trapezoid" fill="#333" d="M1e15 0h1v1h-.75z"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('#narrow, #trapezoid')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(2)
  })

  test('a partial cover with a huge off-screen span is a shape, not the background', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="2000000000000000 0 1 1"><rect fill="#111" x="2000000000000000" y="0" width="1" height="1"/><rect id="partial" fill="#222" x="1000000000000000" y="0" width="1000000000000000.75" height="1"/><rect id="wide" fill="#333" x="1000000000000000" y="0" width="1000000000000001" height="1"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('#partial')).toHaveLength(0)
    // a cover that reaches the right edge exactly is still a background
    expect.soft($('#wide')).toHaveLength(1)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('a rect ending exactly at the viewport start is a shape, not the background', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect fill="#111" width="1" height="1"/><rect id="before" fill="#222" x="-1e16" y="0" width="1e16" height="1"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('svg > [fill="#111"]').not('use')).toHaveLength(1)
    expect.soft($('#before')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('a fractional background path at a large viewBox origin stays', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1e9 0 .3 1"><path id="bg" fill="#111" d="M1e9 0h.3v1h-.3z"/><path id="fg" fill="#222" d="M1e9 0h.2v1h-.2z"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#bg')).toHaveLength(1)
    expect.soft($('#fg')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test.each([
    'fill: rgb(10 20 30 / .5)',
    'fill: lab(50 20 30)',
    'fill: oklch(70% 0.1 120deg / .5)',
    'fill: hwb(120 10% 20%)',
    'fill: rgba(1, 2, 3, 0.5)',
    'fill: rgb(10% 20% none)',
    'fill: hsl(120deg 50% 40% / 50%)',
    'fill: hsla(120, 50%, 40%, .3)',
    'fill: url(#p) red'
  ])('valid functional fill %j overrides fill="none"', async (style) => {
    const $ = await applyShape({
      content: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43"><path id="filled" d="M1 1h8v8z" fill="none" style="${style}"/></svg>`
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#filled')).toHaveLength(0)
    expect.soft($('use')).toHaveLength(1)
  })

  test('valid named inline fill overrides fill="none"', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43"><path id="filled" d="M1 1h8v8z" fill="none" style="fill: rebeccapurple"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#filled')).toHaveLength(0)
    expect.soft($('use')).toHaveLength(1)
  })

  test('clips stay in place and styles cannot override the new size', async () => {
    const plugin = new ShapePlugin({
      pluginOptions: { shape: 'circle', scale: 2 },
      options: {},
      sqipConfig: { input: 'mocked', plugins: ['shape-transform'] }
    })
    const result = await plugin.apply(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60"><clipPath id="c"><rect x="20" y="20" width="10" height="10"/></clipPath><rect x="20" y="20" width="10" height="10" fill="#f00" clip-path="url(#c)" style="width:10px;height:10px"/></svg>'
      ),
      { ...mockedMetadata, type: 'svg' }
    )
    const { data, info } = await sharp(result)
      .flatten({ background: '#fff' })
      .raw()
      .toBuffer({ resolveWithObject: true })
    const green = (x: number, y: number) =>
      data[(y * info.width + x) * info.channels + 1]
    // Clip is still at 20–30, and the doubled circle fills its corners
    expect(green(25, 25)).toBeLessThan(30)
    expect(green(21, 21)).toBeLessThan(30)
    expect(green(45, 45)).toBe(255)
    expect(green(17, 25)).toBe(255)
  })

  test('a huge malformed fill is handled quickly', async () => {
    const start = performance.now()
    await applyShape({
      content: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="2" height="2" style="fill:rgb(${'1'.repeat(30_000)}x"/></svg>`
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test('a comment-only inline fill keeps the fill="none" attribute', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43"><path id="outline" d="M1 1h8v8z" stroke="black" fill="none" style="fill: /* unset */"/><rect id="shape" x="20" y="20" width="8" height="8"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#outline')).toHaveLength(1)
    expect.soft($('#shape')).toHaveLength(0)
    expect.soft($('svg > use')).toHaveLength(1)
  })

  test('treats fill: none with a CSS comment as unfilled', async () => {
    const $ = await applyShape({
      content: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 43"><path id="outline" d="M1 1h8v8z" stroke="black" style="fill:none /* comment */"/></svg>'
      ),
      metadata: { ...mockedMetadata, type: 'svg' }
    } as SqipResult)
    expect.soft($('#outline')).toHaveLength(1)
    expect.soft($('svg > use')).toHaveLength(0)
  })

  test('treats no element as background when the svg and metadata have no size', async () => {
    const input = {
      content: Buffer.from(`
        <svg xmlns="http://www.w3.org/2000/svg">
          <rect id="background-rect" x="0" y="0" width="64" height="43"/>
        </svg>`),
      metadata: {
        ...mockedMetadata,
        width: undefined as unknown as number,
        height: undefined as unknown as number,
        type: 'svg'
      }
    } as SqipResult
    const $ = await applyShape(input)
    expect($('#background-rect')).toHaveLength(0)
    expect($('svg > use')).toHaveLength(1)
  })

  test('different shapes get different ids', async () => {
    const generated = await generate({ name: 'pixels', options: { pixels: 2 } })
    const ids = await Promise.all(
      ['heart', 'star', 'heart'].map(async (shape) =>
        (await applyShape(generated, { shape }))('symbol').attr('id')
      )
    )
    expect(ids[0]).toBe(ids[2])
    expect(ids[0]).not.toBe(ids[1])
  })

  test('keeps symbols that are still used elsewhere', async () => {
    const generated = await generate({ name: 'pixels', options: { pixels: 2 } })
    const content = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><defs><symbol id="a"><path d="M0 0h9v9z"/></symbol><pattern id="p"><use href="#a" width="1" height="1"/></pattern></defs><use href="#a" width="4" height="4"/></svg>'
    )
    const $ = await applyShape({ ...generated, content } as SqipResult, {
      shape: 'star'
    })
    expect($('symbol#a')).toHaveLength(1)
    expect($('pattern use').attr('href')).toBe('#a')
    expect($('svg > use').attr('href')).not.toBe('#a')
  })

  test.each(['star', 'heart'])('replaces hearts with a %s', async (shape) => {
    const generated = await generate({ name: 'pixels', options: { pixels: 2 } })
    const first = await applyShape(generated, { shape: 'heart' })
    const count = first('use').length
    const $ = await applyShape(
      { ...generated, content: Buffer.from(first.xml()) } as SqipResult,
      { shape }
    )
    expect($('symbol')).toHaveLength(1)
    expect($('use')).toHaveLength(count)
    expect($('use').attr('href')).toBe(`#${$('symbol').attr('id')}`)
    expect($('symbol').attr('id') === first('symbol').attr('id')).toBe(
      shape === 'heart'
    )
  })
})
