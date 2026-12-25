// Data for the demo-app comparison pages (/placeholders/): for each curated method the exact
// gallery HTML the page renders, and its preview bytes measured on that same HTML.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import { measure } from '../multi-preview/sizing.ts'
import { inlineSvg, miniUriImg, nativeImg } from '../multi-preview/strategies/baselines.ts'
import { groupPreviewsStrategy } from '../multi-preview/strategies/built.ts'
import { hoistedInline } from '../multi-preview/strategies/hoisted.ts'
import type { Strategy } from '../multi-preview/types.ts'
import type { Method } from './corpus.ts'
import { PHOTOS, photoPath, photoUrl, ROOT } from './photos.ts'
import type { BrowserResults } from './report.ts'
import { blurhashCanvas } from './strategies.ts'

export const DEMO_DATA = path.join(ROOT, 'demo-app/src/data/placeholder-compare.json')

interface Curated {
  slug: string
  title: string
  method?: string
  strategy?: Strategy
  /** Inline SVG has no viewBox: add one so it scales to the card. */
  viewBox?: boolean
  summary: string
  snippet: string
}

export const CURATED: Curated[] = [
  { slug: 'none', title: 'No placeholder', summary: 'Only the photos. The reference page: every other page adds its placeholders to this one.', snippet: '<img src="photo.webp" width="1200" height="800" loading="lazy" alt="…">' },
  { slug: 'lqip-8-webp', title: 'LQIP 8 px WebP', method: 'lqip-8-webp', strategy: nativeImg, summary: 'An 8 px wide WebP as a base64 data URI: the smallest LQIP in the benchmark.', snippet: "await sharp('photo.jpg').resize(8).webp({ quality: 50 }).toBuffer()" },
  { slug: 'lqip-16-webp', title: 'LQIP 16 px WebP', method: 'lqip-16-webp', strategy: nativeImg, summary: 'A 16 px wide WebP as a base64 data URI, scaled up by the browser. The benchmark\'s recommended default.', snippet: "await sharp('photo.jpg').resize(16).webp({ quality: 50 }).toBuffer()\n// <img src=\"data:image/webp;base64,…\" alt=\"\"> behind the photo" },
  { slug: 'lqip-32-webp', title: 'LQIP 32 px WebP', method: 'lqip-32-webp', strategy: nativeImg, summary: 'A 32 px wide WebP data URI: closer to the photo, about twice the bytes of 16 px.', snippet: "await sharp('photo.jpg').resize(32).webp({ quality: 50 }).toBuffer()" },
  { slug: 'blurhash', title: 'blurhash', method: 'blurhash', strategy: blurhashCanvas, summary: 'A 28 character blurhash per photo, decoded into a 32 px canvas by one inline script. Needs JavaScript.', snippet: "import { encode } from 'blurhash'\n// page: <canvas data-bh=\"…\" width=\"32\" height=\"24\"> + decode() from 'blurhash'" },
  { slug: 'sqip-default', title: 'SQIP default (blurred)', method: 'sqip-default', strategy: miniUriImg, summary: 'The sqip default chain (primitive, blur, svgo) as an SVG data URI. Variant A.', snippet: "const result = await sqip({ input: 'photo.jpg' })\nresult.metadata.dataURI" },
  { slug: 'sqip-grouped', title: 'SQIP default, colorLevels 16 + groupPreviews', method: 'sqip-default-q16', strategy: groupPreviewsStrategy, summary: 'The default chain with 16 colour levels, all previews in one shared stylesheet. The optimised variant A.', snippet: "plugins: ['primitive', 'blur', { name: 'svgo', options: { colorLevels: 16 } }]\nconst { css, classFor } = groupPreviews(results)" },
  { slug: 'triangle', title: 'SQIP triangle (no blur)', method: 'triangle', strategy: miniUriImg, summary: 'Unblurred triangles as an SVG data URI. Variant B, an abstract style.', snippet: "plugins: ['triangle', 'svgo', 'data-uri']" },
  { slug: 'logo-grid', title: 'SQIP logo grid (shared symbol)', method: 'logo-grid', strategy: hoistedInline, viewBox: true, summary: 'A pixels grid where every cell is the same logo shape, inline SVG with the shape sent once per page as a shared symbol. Variant B, a brand style.', snippet: "plugins: [{ name: 'pixels', options: { pixels: 8 } }, { name: 'shape-transform', options: { shape: './osi-solid.svg' } }, 'svgo']" },
  { slug: 'shapes-2', title: 'SQIP 2 shapes, colorLevels 16', method: 'shapes2-q16', strategy: inlineSvg, summary: 'Two fitted shapes plus the background, 16 colour levels, inline SVG. The smallest SQIP in the benchmark, about as many bytes as an 8 px LQIP on a 25-photo page. Variant B, a flat style.', snippet: "plugins: [{ name: 'shapes', options: { numberOfShapes: 2 } }, { name: 'svgo', options: { colorLevels: 16 } }]" },
  { slug: 'shapes-4', title: 'SQIP 4 shapes, colorLevels 16', method: 'shapes4-q16', strategy: inlineSvg, summary: 'Four fitted shapes, 16 colour levels, inline SVG: below the 16 px LQIP in bytes, less similar to the photo. Variant B.', snippet: "plugins: [{ name: 'shapes', options: { numberOfShapes: 4 } }, { name: 'svgo', options: { colorLevels: 16 } }]" },
  { slug: 'primitive-3-blur', title: 'SQIP 3 primitives + blur, colorLevels 16', method: 'primitive3-blur-q16', strategy: inlineSvg, viewBox: true, summary: 'The default blurred look with 3 instead of 8 primitives, inline SVG: less than half the bytes of the default. Variant A, reduced.', snippet: "plugins: [{ name: 'primitive', options: { numberOfPrimitives: 3 } }, 'blur', { name: 'svgo', options: { colorLevels: 16 } }]" }
]

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export const GALLERY_CSS = `.pc-grid{columns:16rem;column-gap:1rem}
.pc-card{break-inside:avoid;margin:0 0 1rem;border:1px solid var(--border);border-radius:var(--radius);overflow:hidden;background:var(--bg-card)}
.pc-frame{position:relative;overflow:hidden}
.pc-frame>*{position:absolute;inset:0;width:100%;height:100%;display:block}
.pc-photo{object-fit:cover}
.pc-card figcaption{padding:.35rem .65rem;font-size:.85rem}`

/** The JSON the demo pages import. */
export async function demoData(methods: Method[], browser?: BrowserResults): Promise<string> {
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
    if (!c.method || !c.strategy) return { ...c, strategy: undefined, html: gallery('', [], ''), bytesPerImage: null, ssim: null }
    const m = methods.find((x) => x.name === c.method) as Method
    const r = c.strategy.render(m.previews, { layout: 'spread', n: m.previews.length })
    const placeholders = r.perPreview.map((html, i) => {
      const cls = 'class="pc-ph" aria-hidden="true"'
      if (html.startsWith('<img')) return html.replace('<img ', `<img ${cls} `)
      if (html.startsWith('<canvas')) return html.replace('<canvas ', `<canvas ${cls} `)
      if (html.startsWith('<div class="')) return html.replace('<div class="', '<div aria-hidden="true" class="pc-ph ')
      const p = m.previews[i]
      return html.replace('<svg', `<svg ${cls}${c.viewBox ? ` viewBox="0 0 ${p.width} ${p.height}"` : ''}`)
    })
    const html = gallery(r.head ?? '', placeholders, r.bodyEnd ?? '')
    const sizes = measure(html)
    const per = (k: 'br11' | 'gzip9' | 'raw') => Math.round(((sizes[k] - without[k]) / PHOTOS.length) * 10) / 10
    return {
      ...c,
      strategy: c.strategy.name,
      html,
      bytesPerImage: { br11: per('br11'), gzip9: per('gzip9'), raw: per('raw') },
      ssim: browser?.methods.find((x) => x.method === c.method)?.ssim.mean ?? null
    }
  })
  return JSON.stringify({ css: GALLERY_CSS, photos: PHOTOS.length, pages }, null, 1) + '\n'
}

export const writeDemoData = async (methods: Method[], browser?: BrowserResults) =>
  writeFile(DEMO_DATA, await demoData(methods, browser))
