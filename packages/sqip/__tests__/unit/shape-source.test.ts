import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import sharp from 'sharp'

import { loadShape } from '../../src/shape-source.js'

const createShapeSymbol = async (shape: string) =>
  (await loadShape(shape)).symbol.replace(/id="s[0-9a-f]{6}"/, 'id="ID"')

describe('loadShape', () => {
  test('raw path data', async () => {
    expect(await createShapeSymbol('M0 0L30 0L15 24z')).toBe(
      '<symbol id="ID" viewBox="0 0 30 24" preserveAspectRatio="none" overflow="visible"><path d="M0 0L30 0L15 24z" vector-effect="non-scaling-stroke"/></symbol>'
    )
  })

  test('inline svg: keeps geometry only, folds group transforms, drops paint', async () => {
    const symbol = await createShapeSymbol(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <style>path { fill: red }</style>
        <title>shape</title>
        <g transform="translate(10 0)" class="x">
          <ellipse cx="0" cy="0" rx="20" ry="50" fill="red" stroke="blue" style="opacity:.5" id="e"/>
        </g>
        <text>ignored</text>
      </svg>`
    )
    expect(symbol).toBe(
      '<symbol id="ID" viewBox="-10 -50 40 100" preserveAspectRatio="none" overflow="visible"><ellipse cx="0" cy="0" rx="20" ry="50" transform="translate(10 0)" vector-effect="non-scaling-stroke"/></symbol>'
    )
  })

  test('inline svg with multiple geometry elements', async () => {
    const symbol = await createShapeSymbol(
      '<svg><rect x="0" y="0" width="4" height="4"/><circle cx="10" cy="10" r="2"/><polygon points="0,20 5,15 3,12"/></svg>'
    )
    expect(symbol).toContain('viewBox="0 0 12 20"')
    expect(symbol.match(/vector-effect/g)).toHaveLength(3)
  })

  test('svg file', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'sqip-shape-')), 'shape.svg')
    writeFileSync(file, '<svg><polygon points="0,0 40,0 20,30"/></svg>')
    expect(await createShapeSymbol(file)).toContain(
      '<polygon points="0,0 40,0 20,30" vector-effect="non-scaling-stroke"/>'
    )
  })

  test('skips unpainted elements', async () => {
    const symbol = await createShapeSymbol(
      `<svg viewBox="0 0 24 24">
        <path d="M0 0h24v24H0z" fill="none"/>
        <path d="M0 0h24v24H0z" style="fill:none"/>
        <g fill="none"><path d="M0 0h24v24H0z"/><path fill="red" d="M12 2L22 21H2z"/></g>
        <defs><clipPath id="a"><rect width="24" height="24"/></clipPath></defs>
      </svg>`
    )
    expect(symbol).toBe(
      '<symbol id="ID" viewBox="2 2 20 19" preserveAspectRatio="none" overflow="visible"><path d="M12 2L22 21H2z" vector-effect="non-scaling-stroke"/></symbol>'
    )
  })

  test('explains shapes that only have outlines', async () => {
    await expect(
      loadShape('<svg fill="none" stroke="red"><path d="M2 2L22 21"/></svg>')
    ).rejects.toThrow('only contains outlines')
  })

  test.each([
    ['xml declaration', '<?xml version="1.0" encoding="UTF-8"?>\n<!-- c -->\n'],
    [
      'doctype',
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n'
    ],
    ['doctype with entities', '<!DOCTYPE svg [ <!ENTITY a "b"> ]>'],
    ['byte order mark', '\uFEFF']
  ])('accepts a leading %s', async (_, prolog) => {
    expect(
      await createShapeSymbol(`${prolog}<svg><path d="M12 2L22 21H2z"/></svg>`)
    ).toContain('d="M12 2L22 21H2z"')
  })

  test.each([
    ['script', '<svg><script>alert(1)</script><path d="M0 0L1 1"/></svg>'],
    ['onload', '<svg onload="alert(1)"><path d="M0 0L1 1"/></svg>'],
    [
      'event handler on geometry',
      '<svg><path onclick="x()" d="M0 0L1 1"/></svg>'
    ],
    [
      'foreignObject',
      '<svg><foreignObject><div/></foreignObject><path d="M0 0L1 1"/></svg>'
    ],
    [
      'external href',
      '<svg><image href="https://evil.example/x.png"/><path d="M0 0L1 1"/></svg>'
    ],
    [
      'external xlink:href',
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="https://evil.example/x.svg#a"/></svg>'
    ],
    ['empty', '   '],
    ['garbage markup', '<<<not svg'],
    ['garbage text', 'hello world'],
    ['path data not starting with M', 'L0 0 10 10'],
    ['no geometry', '<svg><text>hi</text></svg>'],
    ['unsafe transform', '<svg><path d="M0 0L1 1" transform="url(#x)"/></svg>'],
    ['missing svg file', '/does/not/exist.svg']
  ])('rejects %s', async (_, input) => {
    await expect(createShapeSymbol(input)).rejects.toThrow(/shape|transform/)
  })

  // Dark share of a shape, rendered over the same box as the original
  const ink = async (svg: string) => {
    const { data } = await sharp(Buffer.from(svg))
      .resize(100, 100, { fit: 'fill' })
      .flatten({ background: '#fff' })
      .greyscale()
      .raw()
      .toBuffer({ resolveWithObject: true })
    return data.reduce((sum, v) => sum + (v < 128 ? 1 : 0), 0) / data.length
  }
  const asImage = (symbol: string) =>
    symbol
      .replace(
        '<symbol',
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"'
      )
      .replace('</symbol>', '</svg>')

  test.each([
    [
      'glued arc flags',
      '<path d="M12 2a10 10 0 110 20 10 10 0 010-20z"/>',
      0.785
    ],
    [
      'evenodd holes',
      '<g fill-rule="evenodd"><path d="M0 0h24v24H0zM6 6h12v12H6z"/></g>',
      0.75
    ],
    ['rotated circles', '<circle r="10" transform="rotate(45)"/>', 0.785],
    ['tiny shapes', '<path d="M0 0h1v1H0zM.25 .25v.5h.5v-.5z"/>', 0.75],
    ['tiny circles', '<circle r=".04"/>', 0.785],
    ['tiny rounded rects', '<rect width="1" height="1" rx=".5"/>', 0.785],
    ['bow ties', '<path d="M0 0L30 30 0 30 30 0z"/>', 0.5]
  ])('draws %s', async (_, markup, expected) => {
    const symbol = await createShapeSymbol(`<svg>${markup}</svg>`)
    expect(await ink(asImage(symbol))).toBeCloseTo(expected, 1)
  })

  const HIDDEN = 'd="M0 0h99v99H0z"'
  test.each([
    `<style>.a{fill:none}</style><path class="a" ${HIDDEN}/>`,
    `<style><![CDATA[/* x */ .b,.a{fill:none}]]></style><path class="a" ${HIDDEN}/>`,
    `<g style="display:none"><path style="display:inline" ${HIDDEN}/></g>`,
    `<g visibility="hidden"><path ${HIDDEN}/></g>`,
    `<path fill="transparent" ${HIDDEN}/>`,
    `<path fill-opacity="0" ${HIDDEN}/>`,
    `<g opacity="0"><path ${HIDDEN}/></g>`
  ])('skips hidden geometry: %s', async (markup) => {
    expect(
      await createShapeSymbol(`<svg>${markup}<path d="M8 8h40v40H8z"/></svg>`)
    ).toContain('viewBox="8 8 40 40"')
  })

  test('resolves entities of Illustrator files', async () => {
    expect(
      await createShapeSymbol(
        '<!DOCTYPE svg PUBLIC "x" "y" [<!ENTITY ns_svg "http://www.w3.org/2000/svg">]><svg xmlns="&ns_svg;"><path d="M0 0h40v40H0z"/></svg>'
      )
    ).toContain('viewBox="0 0 40 40"')
  })

  test('markup from entities is still rejected', async () => {
    await expect(
      loadShape(
        `<!DOCTYPE svg [<!ENTITY a "javascript:x">]><svg><a href="&a;"><path d="M0 0h40v40H0z"/></a></svg>`
      )
    ).rejects.toThrow('external')
  })

  test('rejects shapes too thin to render', async () => {
    await expect(
      loadShape('<svg><rect width="40" height=".0001"/></svg>')
    ).rejects.toThrow('too thin')
  })

  test.each([
    ['transform', `transform="${'scale(1)  '.repeat(200)}x" width="9"`],
    ['width', `width="${'1'.repeat(1e5)}x"`]
  ])('rejects a malformed %s quickly', async (name, attributes) => {
    const start = performance.now()
    await expect(
      loadShape(`<svg><rect ${attributes} height="9"/></svg>`)
    ).rejects.toThrow(`invalid ${name}`)
    expect(performance.now() - start).toBeLessThan(2000)
  })
})
