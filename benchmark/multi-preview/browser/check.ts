// Real-browser checks of the embedding candidates (not part of the unit tests).
// Usage: node benchmark/multi-preview/run.ts --browser   (PLAYWRIGHT_MODULE=/path/to/playwright if not resolvable)
// Writes pages/ (served test pages), out/<browser>/*.png and results.json next to this file.
import { readFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createRequire } from 'node:module'
import path from 'node:path'

import svgToMiniDataURI from 'mini-svg-data-uri'
import sharp from 'sharp'

import { inlineSvgMarkup } from '../strategies/baselines.ts'
import { DECODER_JS, jsDecoder } from '../strategies/decoder.ts'
import {
  externalSprite,
  hoistedInline,
  SPRITE_PATH
} from '../strategies/hoisted.ts'
import { addXmlns } from '../svg-tools.ts'
import type { Preview } from '../types.ts'

const HERE = import.meta.dirname
const read = (f: string) => readFileSync(path.resolve(HERE, f), 'utf8')
const shape = read('../fixtures/shapes/osi-5-beach.jpg.svg') // <path id="s">
const legacy = read('../../../__tests__/fixtures/beach-sqip.svg') // <filter id="a">
const primitive = read('../__tests__/fixtures/primitive-beach.svg') // filter="blur(12px)"
// a second preview with a DIFFERENT shape under the same fixed id "s"
const shapeB = shape
  .replace(/<path id="s" d="[^"]+"/, '<path id="s" d="M0 0H1V1H0Z"')
  .replace(/#738e98/g, '#2a4d5c')
const shapeBWithA = shapeB.replace(
  'd="M0 0H1V1H0Z"',
  /<path id="s" (d="[^"]+")/.exec(shape)?.[1] as string
)

const pv = (svg: string): Preview => {
  const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(svg) as RegExpExecArray
  return { sourceId: 'x', svg, width: +w, height: +h }
}
const ctx = { layout: 'adjacent' as const, n: 1 }
const b64 = (svg: string) =>
  `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

type Expect = 'match' | 'blank' | 'differs'
interface Case {
  name: string
  ref: string
  expect: Expect
  html: string
  note: string
}

const box = (c: Case) =>
  `<div class="case" data-case="${c.name}"><b>${c.name}</b><div class="v">${c.html}</div></div>`
function page(
  title: string,
  cases: Case[],
  extra: { head?: string; bodyEnd?: string } = {}
) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<link rel="stylesheet" href="/check.css">${extra.head ?? ''}</head><body><h1>${title}</h1>
${cases.map(box).join('\n')}
${extra.bodyEnd ?? ''}</body></html>`
}
const CSS = `body{font:12px sans-serif;margin:8px}.case{display:inline-block;margin:4px;vertical-align:top}
.v{width:300px;height:188px;position:relative;background:#fff;outline:1px solid #ccc}
.v>*{position:absolute;inset:0;width:100%;height:100%;display:block}.sq-bg{background-size:100% 100%}`

// --- pages ---------------------------------------------------------------
const hoistedShape = hoistedInline.render([pv(shape)], ctx)
const externalShape = externalSprite.render([pv(shape)], ctx)
const hoistedLegacy = hoistedInline.render([pv(legacy)], ctx)
const hoistedPrimitive = hoistedInline.render([pv(primitive)], ctx)
const decoder = jsDecoder.render([pv(shape), pv(primitive)], {
  layout: 'adjacent',
  n: 2
})

// primitiveNoBlur tells whether a browser applies filter="blur(12px)" at all
const primitiveNoBlur = primitive.replace(' filter="blur(12px)"', '')
const REFS: Record<string, string> = {
  shape,
  legacy,
  primitive,
  primitiveNoBlur,
  shapeB,
  shapeBWithA
}

const files: Record<string, { body: string; type: string; csp?: string }> = {
  '/check.css': { body: CSS, type: 'text/css' },
  [SPRITE_PATH]: {
    body: externalShape.assets?.[0].content as string,
    type: 'image/svg+xml'
  },
  '/p-external.svg': {
    body: addXmlns(externalShape.perPreview[0]),
    type: 'image/svg+xml'
  },
  '/p-hoisted.svg': {
    body: addXmlns(hoistedShape.perPreview[0]),
    type: 'image/svg+xml'
  },
  '/decoder.js': { body: DECODER_JS, type: 'text/javascript' }
}
for (const [k, svg] of Object.entries(REFS))
  files[`/ref/${k}.svg`] = { body: svg, type: 'image/svg+xml' }

const refImg = (k: string) => `<img src="/ref/${k}.svg" alt="">`
const reference = page(
  'reference',
  Object.keys(REFS).map((k) => ({
    name: k,
    ref: k,
    expect: 'match' as Expect,
    html: refImg(k),
    note: 'same-origin file <img>'
  }))
)

const pages: Record<
  string,
  { cases: Case[]; html: string; csp?: string; js?: boolean }
> = {}
function addPage(
  name: string,
  cases: Case[],
  extra: { head?: string; bodyEnd?: string } = {},
  csp?: string,
  js = true
) {
  pages[name] = { cases, html: page(name, cases, extra), csp, js }
}

addPage(
  'sprite',
  (
    [
      {
        name: 'inline-use-page-sprite',
        ref: 'shape',
        expect: 'match',
        html: hoistedShape.perPreview[0],
        note: '(b) inline <svg>, <use href="#sq0"> to hidden page sprite'
      },
      {
        name: 'inline-use-external-file',
        ref: 'shape',
        expect: 'match',
        html: externalShape.perPreview[0],
        note: '(c) inline <svg>, <use href="/shapes.svg#sq0">'
      },
      {
        name: 'img-datauri-page-sprite',
        ref: 'shape',
        expect: 'differs',
        html: `<img src="${svgToMiniDataURI(addXmlns(hoistedShape.perPreview[0]))}" alt="">`,
        note: 'data URI <img> cannot see page defs'
      },
      {
        name: 'img-datauri-external-file',
        ref: 'shape',
        expect: 'differs',
        html: `<img src="${b64(addXmlns(externalShape.perPreview[0]))}" alt="">`,
        note: 'data URI <img> cannot load /shapes.svg'
      },
      {
        name: 'img-file-page-sprite',
        ref: 'shape',
        expect: 'differs',
        html: '<img src="/p-hoisted.svg" alt="">',
        note: 'same-origin file <img> referencing page defs'
      },
      {
        name: 'img-file-external-file',
        ref: 'shape',
        expect: 'differs',
        html: '<img src="/p-external.svg" alt="">',
        note: 'SVG-as-image may not load external resources'
      },
      {
        name: 'css-bg-page-sprite',
        ref: 'shape',
        expect: 'differs',
        html: `<div class="sq-bg" style="background-image:url(${b64(addXmlns(hoistedShape.perPreview[0]))})"></div>`,
        note: 'CSS background data URI referencing page defs'
      },
      {
        name: 'css-bg-external-file',
        ref: 'shape',
        expect: 'differs',
        html: `<div class="sq-bg" style="background-image:url(/p-external.svg)"></div>`,
        note: 'CSS background file referencing /shapes.svg'
      }
    ] satisfies Case[]
  ).map((c): Case =>
    c.expect === 'differs'
      ? {
          ...c,
          note: `${c.note} → only the background rect paints, shapes missing`
        }
      : c
  ),
  { bodyEnd: hoistedShape.bodyEnd }
)

addPage(
  'filter',
  [
    {
      name: 'inline-hoisted-filter',
      ref: 'legacy',
      expect: 'match',
      html: hoistedLegacy.perPreview[0],
      note: 'inline <svg>, filter="url(#sq0)" to page <filter>'
    },
    {
      name: 'img-datauri-hoisted-filter',
      ref: 'legacy',
      expect: 'differs',
      html: `<img src="${b64(addXmlns(hoistedLegacy.perPreview[0]))}" alt="">`,
      note: 'data URI cannot reference the page filter'
    },
    {
      name: 'inline-css-blur-class',
      ref: 'primitive',
      expect: 'match',
      html: hoistedPrimitive.perPreview[0],
      note: 'inline <svg>, class="sq-f0" with page CSS blur'
    },
    {
      name: 'img-datauri-css-blur-class',
      ref: 'primitive',
      expect: 'differs',
      html: `<img src="${b64(addXmlns(hoistedPrimitive.perPreview[0]))}" alt="">`,
      note: 'page CSS does not reach into an <img>'
    }
  ],
  { head: hoistedPrimitive.head, bodyEnd: hoistedLegacy.bodyEnd }
)

addPage('collision', [
  {
    name: 'fixed-id-first',
    ref: 'shape',
    expect: 'match',
    html: inlineAsIs(shape),
    note: 'inline as-is, <path id="s">'
  },
  {
    name: 'fixed-id-second',
    ref: 'shapeB',
    expect: 'differs',
    html: inlineAsIs(shapeB),
    note: 'second preview, different shape, same id="s": uses the FIRST shape'
  }
])
function inlineAsIs(svg: string) {
  return svg.replace(/ xmlns="[^"]+"/, '')
}

const decoderCases = (expect: Expect): Case[] => [
  {
    name: 'decoder-shape',
    ref: 'shape',
    expect,
    html: decoder.perPreview[0],
    note: 'data-q + decoder script'
  },
  {
    name: 'decoder-primitive',
    ref: 'primitive',
    expect,
    html: decoder.perPreview[1],
    note: 'data-q + decoder script'
  }
]
addPage('decoder', decoderCases('match'), { bodyEnd: decoder.bodyEnd })
addPage(
  'decoder-nojs',
  decoderCases('blank'),
  { bodyEnd: decoder.bodyEnd },
  undefined,
  false
)

const dataImg = {
  name: 'img-datauri',
  ref: 'shape',
  html: `<img src="${b64(shape)}" alt="">`,
  note: 'data URI <img>'
}
const fileImg = {
  name: 'img-file',
  ref: 'shape',
  expect: 'match' as Expect,
  html: refImg('shape'),
  note: 'same-origin file <img>'
}
const inlinePlain = {
  name: 'inline-svg',
  ref: 'shape',
  expect: 'match' as Expect,
  html: inlineSvgMarkup(shape, 0),
  note: 'inline <svg> markup is not an image fetch'
}
const cssClassStyle = `<style>.sq0{background-image:url("${svgToMiniDataURI(shape)}")}</style>`
const cssClass = {
  name: 'css-class-datauri',
  ref: 'shape',
  html: '<div class="sq-bg sq0"></div>',
  note: '<style> block in <head> with data URI class'
}
addPage(
  'csp-default-self',
  [
    { ...dataImg, expect: 'blank' },
    fileImg,
    inlinePlain,
    { ...cssClass, expect: 'blank' },
    {
      name: 'inline-css-blur-class',
      ref: 'primitive',
      expect: 'differs',
      html: hoistedPrimitive.perPreview[0],
      note: 'inline <style> blocked → no blur'
    },
    ...decoderCases('blank')
  ],
  {
    head: (hoistedPrimitive.head ?? '') + cssClassStyle,
    bodyEnd: decoder.bodyEnd
  },
  "default-src 'self'"
)
addPage(
  'csp-img-self',
  [
    { ...dataImg, expect: 'blank' },
    fileImg,
    inlinePlain,
    { ...cssClass, expect: 'blank' },
    {
      name: 'css-bg-datauri',
      ref: 'shape',
      expect: 'blank',
      html: `<div class="sq-bg" style="background-image:url(${b64(shape)})"></div>`,
      note: 'CSS images follow img-src'
    }
  ],
  { head: cssClassStyle },
  "img-src 'self'"
)
addPage(
  'csp-script-self-inline',
  decoderCases('blank'),
  { bodyEnd: decoder.bodyEnd },
  "script-src 'self'"
)
addPage(
  'csp-script-self-external',
  decoderCases('match'),
  { bodyEnd: '<script src="/decoder.js"></script>' },
  "script-src 'self'"
)
addPage(
  'csp-script-nonce',
  decoderCases('match'),
  { bodyEnd: `<script nonce="r4nd0m">${DECODER_JS}</script>` },
  "script-src 'nonce-r4nd0m'"
)

// --- run -------------------------------------------------------------------
const PAGES_DIR = path.join(HERE, 'pages')
const OUT = path.join(HERE, 'out')
await rm(PAGES_DIR, { recursive: true, force: true })
await rm(OUT, { recursive: true, force: true })
await mkdir(PAGES_DIR, { recursive: true })
await writeFile(path.join(PAGES_DIR, 'reference.html'), reference)
for (const [name, p] of Object.entries(pages))
  await writeFile(path.join(PAGES_DIR, `${name}.html`), p.html)
for (const [f, { body }] of Object.entries(files)) {
  await mkdir(path.dirname(path.join(PAGES_DIR, f)), { recursive: true })
  await writeFile(path.join(PAGES_DIR, f), body)
}

const server = createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0]
  const name = url.replace(/^\/|\.html$/g, '')
  if (name === 'reference')
    return res.writeHead(200, { 'content-type': 'text/html' }).end(reference)
  const p = pages[name]
  if (p)
    return res
      .writeHead(200, {
        'content-type': 'text/html',
        ...(p.csp ? { 'content-security-policy': p.csp } : {})
      })
      .end(p.html)
  const f = files[url]
  if (f) return res.writeHead(200, { 'content-type': f.type }).end(f.body)
  res.writeHead(404).end()
})
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

const require = createRequire(import.meta.url)
const pw = require(process.env.PLAYWRIGHT_MODULE ?? 'playwright')

async function stats(png: Buffer) {
  const { data } = await sharp(png)
    .resize(300, 188, { fit: 'fill' })
    .flatten({ background: '#fff' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let nonWhite = 0
  for (let i = 0; i < data.length; i += 3)
    if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) nonWhite++
  return {
    data,
    nonBlankPct: +((100 * nonWhite) / (data.length / 3)).toFixed(1)
  }
}
const meanAbs = (a: Buffer, b: Buffer) =>
  +(a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length).toFixed(2)

type Result = Record<string, unknown>
const results: Record<string, Result> = {}
for (const browserName of ['chromium', 'firefox', 'webkit']) {
  let browser
  try {
    browser = await pw[browserName].launch()
  } catch (e) {
    results[browserName] = {
      skipped: String((e as Error).message).split('\n')[0]
    }
    continue
  }
  const dir = path.join(OUT, browserName)
  await mkdir(dir, { recursive: true })
  const shoot = async (name: string, js: boolean) => {
    const context = await browser.newContext({
      javaScriptEnabled: js,
      viewport: { width: 1300, height: 200 }
    })
    const pg = await context.newPage()
    await pg.addInitScript(() => {
      // SAFETY: __violations is created right here before any page script runs
      const w = window as unknown as { __violations: string[] }
      w.__violations = []
      document.addEventListener('securitypolicyviolation', (e) =>
        w.__violations.push(`${e.violatedDirective} ${e.blockedURI}`)
      )
    })
    await pg.goto(`${origin}/${name}.html`, { waitUntil: 'load' })
    await pg.waitForTimeout(400)
    // palette PNG keeps the committed evidence small
    await writeFile(
      path.join(dir, `${name}.png`),
      await sharp(await pg.screenshot({ fullPage: true }))
        .png({ palette: true })
        .toBuffer()
    )
    const shots: Record<string, Buffer> = {}
    for (const el of await pg.$$('.case')) {
      shots[(await el.getAttribute('data-case')) as string] = await (
        await el.$('.v')
      ).screenshot()
    }
    // SAFETY: set by the init script above
    const violations = js
      ? await pg.evaluate(
          () => (window as unknown as { __violations: string[] }).__violations
        )
      : 'n/a (JS disabled)'
    const svgCount = await pg.$$eval('.v svg', (els: unknown[]) => els.length)
    await context.close()
    return { shots, violations, svgCount }
  }
  const ref = await shoot('reference', true)
  const refs: Record<string, Buffer> = {}
  for (const [k, png] of Object.entries(ref.shots))
    refs[k] = (await stats(png)).data
  const perPage: Result = {}
  for (const [name, p] of Object.entries(pages)) {
    const { shots, violations, svgCount } = await shoot(name, p.js !== false)
    const cases: Result = {}
    for (const c of p.cases) {
      const s = await stats(shots[c.name])
      const diff = meanAbs(s.data, refs[c.ref])
      // a blocked <img> paints a small broken-image icon (~2.5 %)
      const observed: Expect =
        s.nonBlankPct < 5 ? 'blank' : diff < 4 ? 'match' : 'differs'
      const extra =
        c.name === 'fixed-id-second'
          ? {
              diffVsSecondRenderedWithFirstShape: meanAbs(
                s.data,
                refs.shapeBWithA
              )
            }
          : {}
      cases[c.name] = {
        note: c.note,
        expected: c.expect,
        observed,
        pass: observed === c.expect,
        nonBlankPct: s.nonBlankPct,
        diffVsRef: diff,
        ...extra
      }
    }
    perPage[name] = {
      csp: p.csp ?? null,
      javaScript: p.js !== false,
      svgElements: svgCount,
      violations,
      cases
    }
  }
  // reference sanity: does the browser blur sqip's default filter="blur(12px)" when shown as <img>?
  const referenceChecks = {
    primitiveBlurDiffVsNoBlur: meanAbs(refs.primitive, refs.primitiveNoBlur)
  }
  results[browserName] = {
    version: browser.version(),
    referenceChecks,
    pages: perPage
  }
  await browser.close()
}
server.close()

const summary = Object.fromEntries(
  Object.entries(results).map(([b, r]) => {
    const pagesR = (r.pages ?? {}) as Record<
      string,
      { cases: Record<string, { pass: boolean }> }
    >
    const failed = Object.entries(pagesR).flatMap(([pn, p]) =>
      Object.entries(p.cases)
        .filter(([, c]) => !c.pass)
        .map(([cn]) => `${pn}/${cn}`)
    )
    const checks = r.referenceChecks as
      { primitiveBlurDiffVsNoBlur: number } | undefined
    const notes =
      checks && checks.primitiveBlurDiffVsNoBlur < 2
        ? [
            'filter="blur(12px)" (sqip default chain) is not applied by this browser at all; blur cases cannot differ'
          ]
        : []
    return [
      b,
      r.skipped ? { skipped: r.skipped } : { failedExpectations: failed, notes }
    ]
  })
)
await writeFile(
  path.join(HERE, 'results.json'),
  JSON.stringify({ summary, results }, null, 2) + '\n'
)
process.stdout.write(JSON.stringify(summary, null, 2) + '\n')
