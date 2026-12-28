import sharp from 'sharp'

import { groupPreviews, svgToCssDataURI } from '../../src/sqip.js'

const A =
  '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"><path fill="#48a" d="M0 0h3v2z"/></svg>'
const B =
  '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="2"><path fill="#fb4" d="M0 0h3v2z"/></svg>'
// an apostrophe in an attribute value and a quote in text: a blind quote swap breaks both
const TRICKY = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20">
  <defs><linearGradient id="g"><stop offset="0" stop-color="#c33"/><stop offset="1" stop-color="#33c"/></linearGradient></defs>
  <rect id="don't" width="40" height="20" fill="url(#g)"/>
  <desc>a "quoted" note &amp; more</desc>
</svg>`
// markup-like text inside CDATA and quotes inside a comment: a quote-swapping heuristic changes both
const CDATA = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20">
  <!-- a "comment" with 'quotes' and <b x="y"> -->
  <style><![CDATA[ rect { fill: #3a7 } /* <a x="hi"> 'q' */ ]]></style>
  <title><![CDATA[<a x="hi">]]></title>
  <rect width="40" height="20"/>
</svg>
`
// no apostrophe anywhere: the old heuristic swapped the CDATA text's quotes here
const CDATA_ONLY = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><title><![CDATA[<a x="hi">]]></title><rect width="40" height="20" fill="#36c"/></svg>`
// whitespace URL parsing would drop: leading/trailing spaces, tabs, newlines; plus % ? and non-ASCII
const WHITESPACE = `   <svg xmlns="http://www.w3.org/2000/svg"\twidth="40" height="20">\r\n\t<desc>50% ?q=1 \u00fc\u2713</desc>\n<rect width="40" height="20" fill="#c63"/></svg>  `
const CASES = { A, TRICKY, CDATA, CDATA_ONLY, WHITESPACE }

/** What a browser gets when it loads the URL (WHATWG URL parsing + data: URL processing). */
const load = async (uri: string) =>
  Buffer.from(await (await fetch(uri)).arrayBuffer())

/** The URL inside the CSS string `url("…")` of the k-th distinct preview (no CSS escapes are generated). */
const cssUrl = (css: string, k: number) => {
  const url = '\\{background-image:url\\("([^"\\\\]*)"\\)\\}$'
  const m =
    new RegExp(`^\\.sqip-${k}${url}`, 'm').exec(css) ??
    new RegExp(`^\\.sqip-[0-9a-f]{8,}${url}`, 'm').exec(css)
  if (!m) throw new Error(`no rule for preview ${k}`)
  return m[1]
}
/** Payload of the `url("…")` of the k-th distinct preview, decoded back to markup. */
const payload = (css: string, k: number) =>
  decodeURIComponent(cssUrl(css, k).replace(/^data:image\/svg\+xml,/, ''))
/** The hashed class of a preview: what classFor() gives for it. */
const hashed = (p: Parameters<typeof groupPreviews>[0][number]) =>
  groupPreviews([p], { hashClassNames: true }).classFor(0).split(' ')[1]
const raster = (svg: string | Buffer) =>
  sharp(Buffer.from(svg)).resize(40, 20).raw().toBuffer()

describe('svgToCssDataURI', () => {
  test.each(Object.entries(CASES))(
    '%s: loading the URL gives the input byte for byte',
    async (_, svg) => {
      const uri = svgToCssDataURI(svg)
      expect(uri.startsWith('data:image/svg+xml,')).toBe(true)
      // nothing that ends the CSS string, the URL or the <style> element, no raw controls or edge spaces
      expect(uri).not.toMatch(/["<>#\\\u0000-\u001f\u007f]|^ | $/)
      const loaded = await load(uri)
      expect(loaded).toEqual(Buffer.from(svg))
      expect(await raster(loaded.toString())).toEqual(await raster(svg))
    }
  )

  test.each(Object.entries(CASES))(
    '%s: loading the url() from the generated CSS gives the input byte for byte',
    async (_, svg) => {
      const g = groupPreviews([svg])
      expect(await load(cssUrl(g.css, 0))).toEqual(Buffer.from(svg))
    }
  )

  test('a plain URL-decode is not enough: without encoding, URL parsing drops whitespace', async () => {
    const naive = `data:image/svg+xml,${WHITESPACE.replace(/[%#<>"]/g, encodeURIComponent)}`
    expect(await load(naive)).not.toEqual(Buffer.from(WHITESPACE))
  })

  test('keeps apostrophes, encodes every double quote', () => {
    const uri = svgToCssDataURI(TRICKY)
    expect(uri).toContain("don't")
    expect(uri).not.toContain('"')
    expect(uri.split('%22').length - 1).toBe(TRICKY.split('"').length - 1)
  })

  test('CDATA and comments are not touched', () => {
    const decoded = decodeURIComponent(svgToCssDataURI(CDATA).slice(19))
    expect(decoded).toContain('<![CDATA[<a x="hi">]]>')
    expect(decoded).toContain(
      '<!-- a "comment" with \'quotes\' and <b x="y"> -->'
    )
  })
})

describe('groupPreviews with SVG bytes', () => {
  // valid ISO-8859-1, invalid UTF-8: 0xE9 (é) in a text node and in an id
  const LATIN1 = Buffer.from(
    `<?xml version="1.0" encoding="ISO-8859-1"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><title>caf\xe9</title><rect id="r\xe9" width="40" height="20" fill="#c63"/></svg>`,
    'latin1'
  )
  const BOM = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><title>caf\u00e9 \u2713</title><rect width="40" height="20" fill="#36c"/></svg>'
    )
  ])

  test.each([
    ['ISO-8859-1 buffer', LATIN1],
    ['UTF-8 buffer with BOM', BOM]
  ])(
    '%s: loading the url() from the CSS gives the bytes and the rendering',
    async (_, bytes) => {
      for (const input of [
        bytes,
        { content: bytes, metadata: { mimeType: 'image/svg+xml' } }
      ]) {
        const g = groupPreviews([input])
        const loaded = await load(cssUrl(g.css, 0))
        expect(loaded).toEqual(bytes)
        expect(await raster(loaded)).toEqual(await raster(bytes))
      }
    }
  )

  test('non-UTF-8 bytes go base64, valid UTF-8 stays URL-encoded text', () => {
    expect(cssUrl(groupPreviews([LATIN1]).css, 0)).toMatch(
      /^data:image\/svg\+xml;base64,/
    )
    expect(cssUrl(groupPreviews([BOM]).css, 0)).toMatch(
      /^data:image\/svg\+xml,%EF%BB%BF%3Csvg|^data:image\/svg\+xml,\uFEFF%3Csvg/
    )
  })

  test('a malformed mime type is rejected', () => {
    expect(() =>
      groupPreviews([
        { content: Buffer.from('x'), metadata: { mimeType: 'image/png;x,y' } }
      ])
    ).toThrow(TypeError)
  })

  test('raster content given as a string is rejected', () => {
    expect(() =>
      groupPreviews([{ content: 'abc', metadata: { mimeType: 'image/jpeg' } }])
    ).toThrow(TypeError)
  })
})

describe('groupPreviews', () => {
  test('one stylesheet, one class per distinct preview, deduplicated', () => {
    const g = groupPreviews([A, Buffer.from(B), A])
    expect(g.classNames).toEqual(['sqip sqip-0', 'sqip sqip-1', 'sqip sqip-0'])
    expect(g.classFor(1)).toBe('sqip sqip-1')
    const rules = g.css.split('\n')
    expect(rules).toHaveLength(3) // shared rule + 2 distinct previews
    expect(rules[0]).toMatch(/^\.sqip\{background-size:cover;/)
    expect(rules[1]).toBe(
      `.sqip-0{background-image:url("${svgToCssDataURI(A)}")}`
    )
    expect(g.css).not.toContain('</')
  })

  test('hashClassNames: content-hashed names, deduplicated', () => {
    const g = groupPreviews([A, Buffer.from(B), A], { hashClassNames: true })
    const [a, b] = [hashed(A), hashed(B)]
    expect(a).toMatch(/^sqip-[0-9a-f]{8}$/)
    expect(a).not.toBe(b)
    expect(g.classNames).toEqual([`sqip ${a}`, `sqip ${b}`, `sqip ${a}`])
    expect(g.css.split('\n')[1]).toBe(
      `.${a}{background-image:url("${svgToCssDataURI(A)}")}`
    )
  })

  describe('several calls on one page (one <style> per card)', () => {
    const red =
      '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>'
    const blue = red.replace('red', 'blue')
    /** The rules for `cls` in the concatenated stylesheets: the last one wins in CSS. */
    const rulesFor = (sheets: string[], c: string) =>
      sheets
        .join('\n')
        .split('\n')
        .filter((l) => l.startsWith(`.${c.split(' ')[1]}{`))

    test('default index names collide: the later rule overrides the earlier card (documented)', () => {
      const r = groupPreviews([red])
      const b = groupPreviews([blue])
      expect(r.classFor(0)).toBe('sqip sqip-0')
      expect(b.classFor(0)).toBe('sqip sqip-0')
      const rules = rulesFor([r.css, b.css], r.classFor(0))
      expect(rules).toHaveLength(2)
      expect(rules[1]).toContain('blue') // the red card would show blue
    })

    test('hashClassNames: red and blue fixtures use different rules; repeated red reuses its class', () => {
      const opts = { hashClassNames: true }
      const r1 = groupPreviews([red], opts)
      const b1 = groupPreviews([blue], opts)
      const r2 = groupPreviews([Buffer.from(red)], opts)
      expect(r1.classFor(0)).not.toBe(b1.classFor(0))
      expect(r2.classFor(0)).toBe(r1.classFor(0))
      expect(r2.css).toBe(r1.css)
      const sheets = [r1.css, b1.css, r2.css]
      expect(new Set(rulesFor(sheets, r1.classFor(0)))).toEqual(
        new Set([r1.css.split('\n')[1]])
      )
      expect(rulesFor(sheets, b1.classFor(0))).toEqual([b1.css.split('\n')[1]])
      // another prefix gives another namespace for the same hash
      expect(groupPreviews([red], { ...opts, prefix: 'ph' }).classFor(0)).toBe(
        `ph ph-${r1.classFor(0).split('-')[1]}`
      )
    })

    test('unique prefixes keep default index names separate across calls', () => {
      const r = groupPreviews([red], { prefix: 'card1' })
      const b = groupPreviews([blue], { prefix: 'card2' })
      expect(r.classFor(0)).toBe('card1 card1-0')
      expect(b.classFor(0)).toBe('card2 card2-0')
      expect(rulesFor([r.css, b.css], r.classFor(0))).toEqual([
        r.css.split('\n')[1]
      ])
    })
  })

  test('regression: the decoded CSS payload is valid SVG that renders like the input', async () => {
    const g = groupPreviews([TRICKY, A, CDATA])
    expect(payload(g.css, 2)).toBe(CDATA)
    expect(await raster(payload(g.css, 2))).toEqual(await raster(CDATA))
    const decoded = payload(g.css, 0)
    expect(decoded).toBe(TRICKY)
    expect(await raster(decoded)).toEqual(await raster(TRICKY))
    // the gradient is applied: left and right ends differ in colour
    const px = await raster(decoded)
    expect(px[0]).toBeGreaterThan(px[px.length - 4])
    expect(await raster(payload(g.css, 1))).toEqual(await raster(A))
  })

  test('accepts sqip results: SVG content is encoded, raster becomes base64', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff])
    const g = groupPreviews([
      { content: Buffer.from(A), metadata: {} },
      { content: Buffer.from(B), metadata: { mimeType: 'image/svg+xml' } },
      { content: jpeg, metadata: { mimeType: 'image/jpeg' } }
    ])
    expect(g.css).toContain(
      `.sqip-0{background-image:url("${svgToCssDataURI(A)}")}`
    )
    expect(g.css).toContain(
      `.sqip-1{background-image:url("${svgToCssDataURI(B)}")}`
    )
    expect(cssUrl(g.css, 2)).toBe('data:image/jpeg;base64,/9j/')
    expect(g.classFor(2)).toBe('sqip sqip-2')
  })

  test('results with a data uri: compact, but always from the content', () => {
    const uri = (content: string | Buffer) =>
      cssUrl(groupPreviews([{ content, metadata: { dataURI: 'old' } }]).css, 0)
    const svg = '<svg><path id="s1a2b3c__a"/><use href="#s1a2b3c__a"/></svg>'
    const compact = svgToCssDataURI("<svg><path id='a'/><use href='#a'/></svg>")
    expect(uri(svg)).toBe(compact)
    expect(uri(Buffer.from(svg))).toBe(compact)
    // quotes that are not only attribute delimiters stay
    for (const same of [
      `<svg><text font-family="'Courier New'"/></svg>`,
      '<svg><text>a "b"</text></svg>',
      '<svg><!-- a "b" --></svg>',
      '<svg><a title="x>y"/></svg>'
    ]) {
      expect(uri(same)).toBe(svgToCssDataURI(same))
    }
  })

  test('similar previews are neighbours in the css, the classes keep their order', () => {
    const { css, classNames } = groupPreviews([B, A, `${B} `])
    expect(classNames).toEqual(['sqip sqip-0', 'sqip sqip-1', 'sqip sqip-2'])
    expect([...css.matchAll(/^\.(sqip-\d)/gm)].map(([, name]) => name)).toEqual(
      ['sqip-1', 'sqip-0', 'sqip-2']
    )
  })

  test('long runs of inner spaces stay fast', () => {
    const svg = `<svg>${' '.repeat(200_000)}<rect/></svg>`
    const start = performance.now()
    groupPreviews([svg])
    expect(performance.now() - start).toBeLessThan(1000)
  })

  test('custom prefix, validated', () => {
    expect(groupPreviews([A], { prefix: 'ph' }).classFor(0)).toBe('ph ph-0')
    expect(() => groupPreviews([A], { prefix: '1bad' })).toThrow(/prefix/)
    expect(() => groupPreviews([A], { prefix: 'a}b' })).toThrow(/prefix/)
  })

  test('classFor rejects unknown indexes; empty input gives only the shared rule', () => {
    const g = groupPreviews([])
    expect(g.classNames).toEqual([])
    expect(g.css.split('\n')).toHaveLength(1)
    expect(() => g.classFor(0)).toThrow(RangeError)
  })
})
