import { resolve } from 'path'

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
    ['path written by SVGO', '<path fill="#111" d="M0 0h64v43H0z"/>']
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
