import type { Layout, Preview, RenderResult } from './types.ts'

/** Spread layout: filler characters between two previews (≥ 9 gaps × 3600 > 32 KiB gzip window at N = 10). */
export const SPREAD_FILLER_MIN = 3600
export const SPREAD_FILLER_MAX = 4400
/** Far layout: more than gzip's 32 KiB window between any two consecutive previews. */
export const FAR_FILLER_MIN = 33500
export const FAR_FILLER_MAX = 35000

// Varied vocabulary so seeded picks give realistic, not trivially repetitive text.
const WORDS = (
  'the of and a to in is was that for on with as by at from it an be this are or ' +
  'which have has not but were their more all its also new one two first after when ' +
  'harbour morning coastline weather village journey market bridge mountain river ' +
  'photograph light shadow evening season autumn winter summer spring festival street ' +
  'gallery collection museum architecture window garden station traveller island ' +
  'fisherman lighthouse cathedral meadow orchard valley glacier canyon desert forest ' +
  'neighbourhood restaurant kitchen recipe bakery coffee breakfast lantern ceramic ' +
  'texture colour palette contrast exposure aperture shutter lens tripod horizon ' +
  'quietly slowly suddenly carefully nearly almost perhaps although because while ' +
  'remembered described followed crossed painted gathered whispered noticed returned ' +
  'golden crimson pale distant narrow ancient wooden copper silver weathered hidden ' +
  'eleven twelve hundred thousand several various certain particular ordinary ' +
  'Lisbon Kyoto Valparaíso Reykjavík Marrakesh Tromsø Oaxaca Hội An Zanzibar Tbilisi ' +
  'tide current wind cloud rain fog frost dust ember smoke stone sand salt clay ' +
  'conversation memory story chapter letter postcard notebook sketch portrait map'
).split(/\s+/)

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function sentence(rand: () => number): string {
  const len = 6 + Math.floor(rand() * 14)
  const words: string[] = []
  for (let i = 0; i < len; i++) {
    words.push(WORDS[Math.floor(rand() * WORDS.length)])
  }
  const s = words.join(' ')
  const end = rand() < 0.15 ? '?' : '.'
  return (
    s[0].toUpperCase() +
    s.slice(1) +
    (rand() < 0.2 ? ',' + ' ' + WORDS[Math.floor(rand() * WORDS.length)] : '') +
    end
  )
}

/** Seeded prose of at least `minChars` characters, as `<p>` paragraphs. */
export function filler(seed: number, minChars: number): string {
  const rand = rng(seed)
  const paras: string[] = []
  let total = 0
  while (total < minChars) {
    const sentences: string[] = []
    const count = 2 + Math.floor(rand() * 4)
    for (let i = 0; i < count; i++) sentences.push(sentence(rand))
    const p = `<p>${sentences.join(' ')}</p>`
    paras.push(p)
    total += p.length + 1
  }
  return paras.join('\n')
}

function fillerTarget(
  index: number,
  min = SPREAD_FILLER_MIN,
  max = SPREAD_FILLER_MAX
): number {
  const r = rng(0x5eed + index)()
  return Math.round(min + r * (max - min))
}

const CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#222;background:#fafafa}
header,footer{padding:1rem 2rem;background:#fff;border-bottom:1px solid #eee}
main{max-width:72rem;margin:0 auto;padding:2rem}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(18rem,1fr));gap:1.5rem}
.card{background:#fff;border-radius:.5rem;overflow:hidden;box-shadow:0 1px 3px #0002}
.media{position:relative;aspect-ratio:var(--ar,16/10)}
.media>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.card h2{font-size:1.1rem;margin:.75rem 1rem 0}.card p{margin:.5rem 1rem 1rem}`

export interface PageOptions {
  previews: Preview[]
  layout: Layout
  /** Strategy output; `null` builds the zero-preview reference page. */
  rendered: RenderResult | null
}

/** Marker wrapped around each preview's markup so tests can locate it. */
export const MEDIA_OPEN = '<div class="media"'

export function buildPage({ previews, layout, rendered }: PageOptions): string {
  if (rendered && rendered.perPreview.length !== previews.length) {
    throw new Error('Strategy returned a different number of previews')
  }
  const cards = previews.map((p, i) => {
    const title = sentence(rng(1000 + i)).replace(/[.?]$/, '')
    const intro = sentence(rng(2000 + i))
    const markup = rendered ? rendered.perPreview[i] : ''
    const card = `<article class="card">
${MEDIA_OPEN} style="--ar:${p.width}/${p.height}">${markup}<img loading="lazy" src="img/${p.sourceId}.jpg" width="${p.width}" height="${p.height}" alt="${title}"></div>
<h2>${title}</h2>
<p>${intro}</p>
</article>`
    if (layout === 'adjacent') return card
    const target =
      layout === 'far'
        ? fillerTarget(i, FAR_FILLER_MIN, FAR_FILLER_MAX)
        : fillerTarget(i)
    return `${card}\n<section class="story">\n${filler(3000 + i, target)}\n</section>`
  })
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Photo journal</title>
<style>${CSS}</style>
${rendered?.head ?? ''}</head>
<body>
<header><h1>Photo journal</h1><nav><a href="/">Home</a> <a href="/archive">Archive</a> <a href="/about">About</a></nav></header>
<main>
<div class="grid">
${cards.join('\n')}
</div>
</main>
<footer><p>© Photo journal. All images used with permission.</p></footer>
${rendered?.bodyEnd ?? ''}</body>
</html>
`
}
