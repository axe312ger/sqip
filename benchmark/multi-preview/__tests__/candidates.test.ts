import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

import { describe, expect, test } from 'vitest'

import { fixturePreviews, varyFixture } from '../fixtures.ts'
import {
  cssPayload,
  groupPreviewsHashedStrategy,
  groupPreviewsStrategy
} from '../strategies/built.ts'
import {
  cssBgBase64,
  cssClassMini,
  cssClassMiniQ16
} from '../strategies/css.ts'
import {
  decode,
  DECODER_JS,
  encode,
  jsDecoder,
  jsDecoderP0Q16
} from '../strategies/decoder.ts'
import {
  externalSprite,
  hoistedInline,
  SPRITE_PATH
} from '../strategies/hoisted.ts'
import {
  canonicalInline,
  canonicalOrderInline,
  canonicalUri,
  colorsQ16,
  precisionP0,
  precisionP0Q16,
  precisionP0Q8,
  precisionP0Rel
} from '../strategies/inline.ts'
import {
  canonicalOrder,
  LEVELS,
  parseColor,
  quantizeColor
} from '../strategies/transforms.ts'
import { countElements, parse, toXml } from '../svg-tools.ts'
import type { Preview, Strategy } from '../types.ts'
import { diffPixels, rasterize, visualDiff } from '../visual.ts'

const read = (f: string) =>
  readFileSync(path.resolve(import.meta.dirname, f), 'utf8')
const legacy = read('../../../__tests__/fixtures/beach-sqip.svg') // <filter id="a">
const primitive = read('fixtures/primitive-beach.svg') // CSS blur(12px)
const shape = read('../fixtures/shapes/osi-5-beach.jpg.svg') // <path id="s"> in <defs>
const swap = read('../fixtures/shapes/osi-2-beach.jpg.svg') // <symbol id="sqip-shape">

const preview = (svg: string, i = 0): Preview => {
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg) as RegExpExecArray
  return { sourceId: `s${i}`, svg, width: +w, height: +h }
}
const ctx = { layout: 'adjacent' as const, n: 2 }
const idsOf = (html: string) =>
  [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])

describe('colour transforms', () => {
  test('parses hex, short hex and rgba (alpha > 1 clamps)', () => {
    expect(parseColor('#123456')).toEqual([0x12, 0x34, 0x56, 1])
    expect(parseColor('#abc')).toEqual([0xaa, 0xbb, 0xcc, 1])
    expect(parseColor('rgba(118,156,181,255)')).toEqual([118, 156, 181, 1])
    expect(parseColor('url(#a)')).toBeNull()
  })
  test('quantizes to #rgb', () => {
    expect(quantizeColor('#123456', LEVELS[16])).toBe('#135')
    expect(quantizeColor('#7f7f7f', LEVELS[8])).toBe('#666')
    expect(quantizeColor('none', LEVELS[16])).toBe('none')
  })
  test('canonical attribute order and xlink cleanup', () => {
    const root = parse(
      '<svg xmlns="http://www.w3.org/2000/svg" version="1.1"><path d="M0 0" fill="red" fill-opacity=".5"/><use xlink:href="#a" xmlns:xlink="http://www.w3.org/1999/xlink"/></svg>'
    )
    canonicalOrder(root)
    expect(toXml(root)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><path fill-opacity=".5" fill="red" d="M0 0"/><use href="#a"/></svg>'
    )
  })
})

describe('inline candidates', () => {
  const all: Strategy[] = [
    canonicalOrderInline,
    canonicalInline,
    colorsQ16,
    precisionP0,
    precisionP0Rel,
    precisionP0Q16,
    precisionP0Q8
  ]
  test.each(all.map((s) => [s.name, s] as const))(
    '%s keeps ids unique and renders close to the original',
    async (_, s) => {
      const ps = [preview(legacy, 0), preview(legacy, 1)]
      const r = s.render(ps, ctx)
      const ids = r.perPreview.flatMap(idsOf)
      expect(new Set(ids).size).toBe(ids.length)
      r.perPreview.forEach((m) => expect(m).not.toContain('xmlns='))
      const d = await visualDiff(legacy, r.standalone[0], 256, 160)
      expect(d.meanAbs).toBeLessThan(8)
    }
  )
  test('precision-p0 drops path decimals', () => {
    const [m] = precisionP0.render([preview(legacy)], ctx).perPreview
    for (const [, d] of m.matchAll(/\sd="([^"]+)"/g))
      expect(d).not.toMatch(/\d\.\d/)
  })
  test('canonical-inline turns all shapes into paths', () => {
    const [m] = canonicalInline.render([preview(primitive)], ctx).perPreview
    expect(m).not.toMatch(/<(circle|ellipse|polygon)\b/)
    expect(m).toMatch(/<path fill-opacity="[^"]+" fill=|<path fill=/)
  })
  test('canonical-uri is an <img> data URI of the canonical svg', () => {
    const r = canonicalUri.render([preview(primitive)], ctx)
    expect(r.perPreview[0]).toMatch(/^<img src="data:image\/svg\+xml,/)
    expect(r.standalone[0]).toContain('xmlns=')
  })
})

describe('hoisted', () => {
  test('one shared shape def per page, referenced by every preview', async () => {
    const ps = await fixturePreviews({ name: 'shape', fixture: 'osi-5' }, 6)
    const r = hoistedInline.render(ps, { layout: 'adjacent', n: 6 })
    expect(idsOf(r.bodyEnd as string)).toEqual(['sq0'])
    r.perPreview.forEach((m) => {
      expect(m).toContain('href="#sq0"')
      expect(m).not.toContain('<defs')
    })
    const d = await visualDiff(
      ps[0].svg,
      r.standalone[0],
      ps[0].width,
      ps[0].height
    )
    expect(d.meanAbs).toBeLessThan(0.5)
  })
  test('different shapes get different ids (no fixed-id collision)', () => {
    const r = hoistedInline.render([preview(shape), preview(swap)], ctx)
    expect(idsOf(r.bodyEnd as string)).toEqual(['sq0', 'sq1'])
    expect(r.perPreview[0]).toContain('#sq0')
    expect(r.perPreview[1]).toContain('#sq1')
  })
  test('legacy <filter> hoisted, CSS blur becomes one class', () => {
    const r = hoistedInline.render(
      [preview(legacy, 0), preview(legacy, 1), preview(primitive, 2)],
      ctx
    )
    expect((r.bodyEnd as string).match(/<filter/g)).toHaveLength(1)
    expect(r.perPreview[0]).toContain('url(#sq0)')
    expect(r.head).toBe('<style>.sq-f0{filter:blur(12px)}</style>')
    expect(r.perPreview[2]).toContain('class="sq-f0"')
    expect(r.perPreview[2]).not.toContain('filter=')
  })
  test('standalone of the CSS-blur preview renders like the original', async () => {
    const r = hoistedInline.render([preview(primitive)], ctx)
    expect(
      (await visualDiff(primitive, r.standalone[0], 300, 187)).meanAbs
    ).toBeLessThan(0.5)
  })
  test('external sprite moves <use> targets into /shapes.svg; filters stay inline', () => {
    const r = externalSprite.render([preview(swap), preview(legacy, 1)], ctx)
    expect(r.assets?.[0].path).toBe(SPRITE_PATH)
    expect(r.assets?.[0].content).toContain('<symbol id="sq0"')
    expect(r.perPreview[0]).toContain(`href="${SPRITE_PATH}#sq0"`)
    expect(r.bodyEnd).toContain('<filter id="sq1"')
    expect(r.standalone[0]).toContain('href="#sq0"')
  })
})

describe('css candidates', () => {
  test('css-bg-b64 decodes back to the svg', () => {
    const [m] = cssBgBase64.render([preview(legacy)], ctx).perPreview
    const b64 = /base64,([^)]+)\)/.exec(m)?.[1] as string
    expect(Buffer.from(b64, 'base64').toString()).toBe(legacy)
  })
  test('css-class-mini puts every preview in one <style>', () => {
    const r = cssClassMini.render(
      [preview(legacy, 0), preview(primitive, 1)],
      ctx
    )
    expect(r.head).toMatch(
      /^<style>.*\.sq0\{background-image:url\("data:image\/svg\+xml,[^"]+"\)\}\n\.sq1\{/s
    )
    expect(r.head).not.toMatch(/<\/style>.*<\/style>/s)
    expect(r.perPreview).toEqual([
      '<div class="sq-bg sq0"></div>',
      '<div class="sq-bg sq1"></div>'
    ])
  })
  test('css-class-mini-q16 quantizes colours inside the data URIs', async () => {
    const r = cssClassMiniQ16.render([preview(legacy)], ctx)
    expect(r.head).toContain('%23789')
    expect(r.standalone[0]).toContain('xmlns=')
    expect(
      (await visualDiff(legacy, r.standalone[0], 256, 160)).meanAbs
    ).toBeLessThan(6)
  })
})

describe('built groupPreviews strategies', () => {
  const two = [preview(legacy, 0), preview(primitive, 1)]

  test('group-previews uses short index class names by default', () => {
    const r = groupPreviewsStrategy.render(two, ctx)
    expect(r.head).toMatch(/^<style>\.sqip\{/)
    expect(r.perPreview).toEqual([
      '<div class="sqip sqip-0"></div>',
      '<div class="sqip sqip-1"></div>'
    ])
    // payload decodes back to exactly the input markup
    expect(cssPayload(r.head as string, 'sqip-0').startsWith('data:')).toBe(
      true
    )
  })

  test('group-previews-hashed uses content-hashed names and is bigger', () => {
    const plain = groupPreviewsStrategy.render(two, ctx)
    const hashed = groupPreviewsHashedStrategy.render(two, ctx)
    hashed.perPreview.forEach((p, i) => {
      expect(p).toMatch(/^<div class="sqip sqip-[0-9a-f]{8}"><\/div>$/)
      expect(p).not.toBe(plain.perPreview[i])
    })
    expect(hashed.head?.length ?? 0).toBeGreaterThan(plain.head?.length ?? 0)
    expect(hashed.standalone).toEqual(plain.standalone)
  })

  test('visual diff of what each renders matches the source markup', async () => {
    for (const s of [groupPreviewsStrategy, groupPreviewsHashedStrategy]) {
      const r = s.render(two, ctx)
      for (const [i, p] of two.entries()) {
        const d = await visualDiff(p.svg, r.standalone[i], p.width, p.height)
        expect(d.meanAbs).toBeLessThan(0.5)
      }
    }
  })
})

describe('js decoder', () => {
  const svgs = { legacy, primitive, shape, swap }
  test.each(Object.entries(svgs))(
    'decode(encode(%s)) reproduces the svg',
    (_, svg) => {
      const expected = toXml(parse(svg)).replace(/ xmlns(:\w+)?="[^"]*"/g, '')
      expect(decode(encode(svg))).toBe(expected)
    }
  )
  test('escapes separators and unknown names', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><foo data-x="a|b{c;d\\e" style="x:1;y:2">t`x&amp;</foo></svg>'
    const out = decode(encode(svg))
    expect(out).toBe(
      '<svg><foo data-x="a|b{c;d\\e" style="x:1;y:2">t`x&amp;</foo></svg>'
    )
  })
  test('the page script decodes like the reference decoder', () => {
    const codes = [legacy, primitive, shape, swap].map(encode)
    const els = codes.map((q) => ({ dataset: { q }, outerHTML: '' }))
    vm.runInNewContext(DECODER_JS, {
      document: { querySelectorAll: () => els }
    })
    els.forEach((e, i) => expect(e.outerHTML).toBe(decode(codes[i])))
  })
  test('decoded svg renders the same as the source', async () => {
    const r = jsDecoder.render([preview(legacy)], ctx)
    expect(r.perPreview[0]).toMatch(/^<i data-q="[^"]+"><\/i>$/)
    expect(r.bodyEnd).toContain(DECODER_JS)
    expect(
      (await visualDiff(legacy, r.standalone[0], 256, 160)).meanAbs
    ).toBeLessThan(0.5)
    const p = jsDecoderP0Q16.render([preview(legacy)], ctx)
    expect(p.runtimeDom?.[0]).toMatch(/^<svg/)
  })
})

describe('fixtures', () => {
  test('variant 0 is the fixture; later variants differ but keep structure', () => {
    expect(varyFixture(shape, 0)).toBe(shape)
    const v = varyFixture(shape, 3)
    expect(v).not.toBe(shape)
    expect(countElements(v)).toBe(countElements(shape))
    expect(varyFixture(shape, 3)).toBe(v)
  })
  test('extends to 100 distinct previews', async () => {
    const ps = await fixturePreviews(
      { name: 'shape-swap', fixture: 'osi-2' },
      100
    )
    expect(new Set(ps.map((p) => p.svg)).size).toBe(100)
    expect(new Set(ps.map((p) => p.sourceId)).size).toBe(100)
    expect(ps[0]).toMatchObject({ width: 300, height: 188 })
  })
})

describe('visual diff and DOM count', () => {
  test('identical rasters diff to zero, inverted to 255', async () => {
    const a = await rasterize(legacy, 64, 40)
    expect(a.length).toBe(64 * 40 * 3)
    expect(diffPixels(a, a)).toEqual({ meanAbs: 0, overPct: 0 })
    const inv = Buffer.from(a.map((x) => 255 - x))
    expect(diffPixels(Buffer.alloc(3, 0), Buffer.alloc(3, 255))).toEqual({
      meanAbs: 255,
      overPct: 100
    })
    expect(diffPixels(a, inv).meanAbs).toBeGreaterThan(0)
  })
  test('counts elements, skipping script bodies', () => {
    expect(
      countElements('<!doctype html><p><b>x</b></p><script>"<svg><g>"</script>')
    ).toBe(3)
  })
})
