// Data for the demo-app comparison pages (/placeholders/): for each curated method the exact
// gallery HTML the page renders, and its preview bytes measured on that same HTML.
import { readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import { measure } from '../multi-preview/sizing.ts'
import { miniUriImg, nativeImg } from '../multi-preview/strategies/baselines.ts'
import { groupPreviewsStrategy } from '../multi-preview/strategies/built.ts'
import type { Strategy } from '../multi-preview/types.ts'
import type { Method } from './corpus.ts'
import { PHOTOS, photoPath, photoUrl, ROOT } from './photos.ts'
import { blurhashCanvas, hoistedScaled, inlineSvgScaled, SOFT_FILTER } from './strategies.ts'

export const DEMO_DATA = path.join(ROOT, 'demo-app/src/data/placeholder-compare.json')

interface Curated {
  slug: string
  title: string
  method?: string
  strategy?: Strategy
  /** One blur filter for the whole page on the placeholders. */
  soft?: boolean
  summary: string
  snippet: string
}

export const CURATED: Curated[] = [
  { slug: 'none', title: 'No placeholder', summary: 'Only the photos. The reference page: every other page adds its placeholders to this one.', snippet: '<img src="photo.webp" width="1200" height="800" loading="lazy" alt="…">' },
  { slug: 'lqip-8-webp', title: 'LQIP 8 px WebP', method: 'lqip-8-webp', strategy: nativeImg, summary: 'An 8 px wide WebP as a base64 data URI: the smallest LQIP in the benchmark.', snippet: "await sharp('photo.jpg').resize(8).webp({ quality: 50 }).toBuffer()" },
  { slug: 'lqip-16-webp', title: 'LQIP 16 px WebP', method: 'lqip-16-webp', strategy: nativeImg, summary: 'A 16 px wide WebP as a base64 data URI, scaled up by the browser. The benchmark\'s recommended default.', snippet: "await sharp('photo.jpg').resize(16).webp({ quality: 50 }).toBuffer()\n// <img src=\"data:image/webp;base64,…\" alt=\"\"> behind the photo" },
  { slug: 'lqip-32-webp', title: 'LQIP 32 px WebP', method: 'lqip-32-webp', strategy: nativeImg, summary: 'A 32 px wide WebP data URI: closer to the photo, about twice the bytes of 16 px.', snippet: "await sharp('photo.jpg').resize(32).webp({ quality: 50 }).toBuffer()" },
  { slug: 'blurhash', title: 'blurhash', method: 'blurhash', strategy: blurhashCanvas, summary: 'A 28 character blurhash per photo, decoded into a 32 px canvas by one inline script. Needs JavaScript.', snippet: "import { encode } from 'blurhash'\n// page: <canvas data-bh=\"…\" width=\"32\" height=\"24\"> + decode() from 'blurhash'" },
  { slug: 'sqip-default', title: 'SQIP default', method: 'shapes8-blur-q16', strategy: miniUriImg, summary: 'What sqip() gives you without any options since beta.7: 8 fitted shapes in 16 colour levels, blurred, as an SVG data URI.', snippet: "const result = await sqip({ input: 'photo.jpg' })\nresult.metadata.dataURI" },
  { slug: 'sqip-grouped', title: 'SQIP default + groupPreviews', method: 'shapes8-blur-q16', strategy: groupPreviewsStrategy, summary: 'The default previews, all in one shared stylesheet.', snippet: "const { css, classFor } = groupPreviews(results)" },
  { slug: 'sqip-primitive', title: 'SQIP primitive (default until beta.6)', method: 'sqip-default', strategy: miniUriImg, summary: 'The default before beta.7: 8 primitives, blurred, in full colour.', snippet: "plugins: [{ name: 'primitive', options: { numberOfPrimitives: 8, mode: 0 } }, 'blur', 'svgo', 'data-uri']" },
  { slug: 'triangle', title: 'SQIP triangle (no blur)', method: 'triangle', strategy: miniUriImg, summary: 'Unblurred triangles as an SVG data URI. Variant B, an abstract style.', snippet: "plugins: ['triangle', 'svgo', 'data-uri']" },
  { slug: 'logo-grid', title: 'SQIP logo grid (shared symbol)', method: 'logo-grid', strategy: hoistedScaled, summary: 'A pixels grid where every cell is the same logo shape, inline SVG with the shape sent once per page as a shared symbol. Variant B, a brand style.', snippet: "plugins: [{ name: 'pixels', options: { pixels: 8 } }, { name: 'shape-transform', options: { shape: './osi-solid.svg' } }, 'svgo']" },
  { slug: 'shapes-2', title: 'SQIP 2 shapes + blur', method: 'shapes2-q16', strategy: inlineSvgScaled, soft: true, summary: 'Two shapes plus the background, 16 colour levels, inline SVG. One SVG filter blurs all placeholders of the page, so the blur costs almost nothing per photo.', snippet: "plugins: [{ name: 'shapes', options: { numberOfShapes: 2 } }, { name: 'svgo', options: { colorLevels: 16 } }]\n\n<!-- once per page -->\n<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\">\n  <filter id=\"soft\" primitiveUnits=\"objectBoundingBox\" color-interpolation-filters=\"sRGB\">\n    <feGaussianBlur stdDeviation=\".04\"/>\n    <feComponentTransfer><feFuncA type=\"linear\" slope=\"99\"/></feComponentTransfer>\n  </filter>\n</svg>\n<style>.placeholder { filter: url(#soft); }</style>" },
  { slug: 'shapes-4', title: 'SQIP 4 shapes + blur', method: 'shapes4-q16', strategy: inlineSvgScaled, soft: true, summary: 'Four shapes, 16 colour levels, inline SVG, softened by one SVG filter for the whole page.', snippet: "plugins: [{ name: 'shapes', options: { numberOfShapes: 4 } }, { name: 'svgo', options: { colorLevels: 16 } }]\n\n<!-- once per page -->\n<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\">\n  <filter id=\"soft\" primitiveUnits=\"objectBoundingBox\" color-interpolation-filters=\"sRGB\">\n    <feGaussianBlur stdDeviation=\".04\"/>\n    <feComponentTransfer><feFuncA type=\"linear\" slope=\"99\"/></feComponentTransfer>\n  </filter>\n</svg>\n<style>.placeholder { filter: url(#soft); }</style>" },
  { slug: 'shapes-6', title: 'SQIP 6 shapes + blur', method: 'shapes6-q16', strategy: inlineSvgScaled, soft: true, summary: 'Six shapes, 16 colour levels, inline SVG, softened by one SVG filter for the whole page.', snippet: "plugins: [{ name: 'shapes', options: { numberOfShapes: 6 } }, { name: 'svgo', options: { colorLevels: 16 } }]\n\n<!-- once per page -->\n<svg width=\"0\" height=\"0\" style=\"position:absolute\" aria-hidden=\"true\">\n  <filter id=\"soft\" primitiveUnits=\"objectBoundingBox\" color-interpolation-filters=\"sRGB\">\n    <feGaussianBlur stdDeviation=\".04\"/>\n    <feComponentTransfer><feFuncA type=\"linear\" slope=\"99\"/></feComponentTransfer>\n  </filter>\n</svg>\n<style>.placeholder { filter: url(#soft); }</style>" },
  { slug: 'primitive-3-blur', title: 'SQIP 3 primitives + blur, colorLevels 16', method: 'primitive3-blur-q16', strategy: inlineSvgScaled, summary: 'The default blurred look with 3 instead of 8 primitives, inline SVG: less than half the bytes of the default. Variant A, reduced.', snippet: "plugins: [{ name: 'primitive', options: { numberOfPrimitives: 3 } }, 'blur', { name: 'svgo', options: { colorLevels: 16 } }]" }
]

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export const GALLERY_CSS = `.pc-grid{columns:16rem;column-gap:1rem}
.pc-card{break-inside:avoid;margin:0 0 1rem;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:var(--bg-card)}
.pc-frame{position:relative;overflow:hidden}
.pc-frame>*{position:absolute;inset:0;width:100%;height:100%;display:block}
.pc-photo{object-fit:cover}
.pc-card figcaption{padding:.35rem .65rem;font-size:.85rem}`

const SOFT_CSS = '<style>.pc-soft{filter:url(#soft)}</style>'

interface SoftResults {
  methods: { method: string; plain: { ssim: number; look: number }; soft: { ssim: number; look: number } }[]
}
const scores = JSON.parse(readFileSync(path.join(import.meta.dirname, 'results/soft.json'), 'utf8')) as SoftResults

/** The JSON the demo pages import. */
export async function demoData(methods: Method[]): Promise<string> {
  const dims = await Promise.all(PHOTOS.map((p) => sharp(photoPath(p.id)).metadata()))
  const card = (i: number, placeholder: string) => {
    const p = PHOTOS[i]
    const { width, height } = dims[i]
    const who = p.photographer
      ? p.photographerUrl ? `<a href="${esc(p.photographerUrl)}">${esc(p.photographer)}</a>` : esc(p.photographer)
      : 'Unknown photographer'
    const credit = p.origin === 'unsplash'
      ? `Photo: ${who} on <a href="${esc(p.page as string)}">Unsplash</a>`
      : p.id === 'mona-lisa' ? `${who}, public domain` : `Photo: ${who}${p.photographer ? ' (Unsplash, legacy download)' : ', source unknown'}`
    return `<figure class="pc-card"><div class="pc-frame" style="aspect-ratio:${width}/${height}">${placeholder}<img class="pc-photo" src="${photoUrl(p.id)}" width="${width}" height="${height}" loading="lazy" decoding="async" alt="${esc(p.subject)}"></div><figcaption>${credit}</figcaption></figure>`
  }
  const gallery = (head: string, placeholders: string[], bodyEnd: string) =>
    `${head}<div class="pc-grid">${PHOTOS.map((_, i) => card(i, placeholders[i] ?? '')).join('')}</div>${bodyEnd}`
  const without = measure(gallery('', [], ''))
  const pages = CURATED.map((c) => {
    if (!c.method || !c.strategy) return { ...c, strategy: undefined, html: gallery('', [], ''), bytesPerImage: null, ssim: null, look: null }
    const m = methods.find((x) => x.name === c.method) as Method
    const r = c.strategy.render(m.previews, { layout: 'spread', n: m.previews.length })
    const placeholders = r.perPreview.map((html) => {
      const cls = `class="pc-ph${c.soft ? ' pc-soft' : ''}" aria-hidden="true"`
      if (html.startsWith('<img')) return html.replace('<img ', `<img ${cls} `)
      if (html.startsWith('<canvas')) return html.replace('<canvas ', `<canvas ${cls} `)
      if (html.startsWith('<div class="')) return html.replace('<div class="', '<div aria-hidden="true" class="pc-ph ')
      return html.replace('<svg', `<svg ${cls}`)
    })
    const html = gallery((c.soft ? SOFT_CSS : '') + (r.head ?? ''), placeholders, (c.soft ? SOFT_FILTER : '') + (r.bodyEnd ?? ''))
    const sizes = measure(html)
    const per = (k: 'br11' | 'gzip9' | 'raw') => Math.round(((sizes[k] - without[k]) / PHOTOS.length) * 10) / 10
    return {
      ...c,
      strategy: c.strategy.name,
      html,
      bytesPerImage: { br11: per('br11'), gzip9: per('gzip9'), raw: per('raw') },
      ...scores.methods.find((x) => x.method === c.method)![c.soft ? 'soft' : 'plain']
    }
  })
  return JSON.stringify({ css: GALLERY_CSS, photos: PHOTOS.length, pages }, null, 1) + '\n'
}

export const writeDemoData = async (methods: Method[]) =>
  writeFile(DEMO_DATA, await demoData(methods))
