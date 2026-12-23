import { mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

import { loadShape } from '../../src/shape-source.js'

const createShapeSymbol = async (shape: string) =>
  (await loadShape(shape)).symbol.replace(/id="s[0-9a-f]{6}"/, 'id="ID"')

describe('loadShape', () => {
  test('raw path data', async () => {
    expect(await createShapeSymbol('M0 0L10 0L5 8z')).toBe(
      '<symbol id="ID" viewBox="0 0 10 8" preserveAspectRatio="none"><path d="M0 0L10 0L5 8z" vector-effect="non-scaling-stroke"/></symbol>'
    )
  })

  test('inline svg: keeps geometry only, folds group transforms, drops paint', async () => {
    const symbol = await createShapeSymbol(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <style>path { fill: red }</style>
        <title>shape</title>
        <g transform="translate(10 0)" class="x">
          <ellipse cx="0" cy="0" rx="2" ry="5" fill="red" stroke="blue" style="opacity:.5" id="e"/>
        </g>
        <text>ignored</text>
      </svg>`
    )
    expect(symbol).toBe(
      '<symbol id="ID" viewBox="8 -5 4 10" preserveAspectRatio="none"><ellipse cx="0" cy="0" rx="2" ry="5" transform="translate(10 0)" vector-effect="non-scaling-stroke"/></symbol>'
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
    writeFileSync(file, '<svg><polygon points="0,0 4,0 2,3"/></svg>')
    expect(await createShapeSymbol(file)).toContain(
      '<polygon points="0,0 4,0 2,3" vector-effect="non-scaling-stroke"/>'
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
      '<symbol id="ID" viewBox="2 2 20 19" preserveAspectRatio="none"><path d="M12 2L22 21H2z" vector-effect="non-scaling-stroke"/></symbol>'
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
})
