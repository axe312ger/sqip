// Which way of embedding the default preview is smallest on a real page?
//   npm run build && node benchmark/embedding/run.ts          # writes results.json and the tables in docs/embedding.md
//   node benchmark/embedding/run.ts --check                   # exits 1 when they are out of date
// 100 different crops (demo-app/public/loading-crops) on the pages of benchmark/multi-preview.
import { readdirSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { format, resolveConfig } from 'prettier'
import { groupPreviews, sqip, type SqipResult } from 'sqip'

import { buildPage } from '../multi-preview/page.ts'
import { measure } from '../multi-preview/sizing.ts'
import type { Layout, Preview, RenderResult } from '../multi-preview/types.ts'

const ROOT = path.resolve(import.meta.dirname, '../..')
const CROPS = path.join(ROOT, 'demo-app/public/loading-crops')
const RESULTS = path.join(import.meta.dirname, 'results.json')
const DOCS = path.join(ROOT, 'docs/embedding.md')

const attr = (text: string) => text.replace(/"/g, '&quot;')
const EMBEDDINGS: Record<
  string,
  (results: SqipResult[]) => Pick<RenderResult, 'perPreview' | 'head'>
> = {
  'data URI': (all) => ({
    perPreview: all.map(
      (r) => `<img alt="" src="${attr(String(r.metadata.dataURI))}">`
    )
  }),
  'data URI, base64': (all) => ({
    perPreview: all.map((r) => `<img alt="" src="${r.metadata.dataURIBase64}">`)
  }),
  'inline SVG': (all) => ({
    perPreview: all.map((r) =>
      r.content.toString().replace(' xmlns="http://www.w3.org/2000/svg"', '')
    )
  }),
  groupPreviews: (all) => {
    const { css, classNames } = groupPreviews(all)
    return {
      head: `<style>${css}</style>`,
      perPreview: classNames.map((name) => `<div class="${name}"></div>`)
    }
  }
}
const PAGES: { layout: Layout; n: number; label: string }[] = [
  { layout: 'adjacent', n: 10, label: 'grid, 10' },
  { layout: 'adjacent', n: 100, label: 'grid, 100' },
  { layout: 'spread', n: 10, label: 'text between, 10' },
  { layout: 'spread', n: 100, label: 'text between, 100' },
  { layout: 'far', n: 50, label: 'far apart, 50' }
]

interface Row {
  preview: string
  embedding: string
  page: string
  gzip: number
  brotli: number
}

const files = readdirSync(CROPS).sort()
const rows: Row[] = []
for (const preview of ['default', 'compact']) {
  const results: SqipResult[] = []
  for (const file of files) {
    results.push(
      (await sqip({
        input: path.join(CROPS, file),
        silent: true,
        plugins: [
          { name: 'shapes', options: { compact: preview === 'compact' } },
          'blur',
          { name: 'svgo', options: { colorLevels: 16 } },
          'data-uri'
        ]
      })) as SqipResult
    )
  }
  for (const { layout, n, label } of PAGES) {
    const used = results.slice(0, n)
    const previews: Preview[] = used.map((r, i) => ({
      sourceId: files[i],
      svg: '',
      width: 300,
      height: 200
    }))
    const without = measure(buildPage({ previews, layout, rendered: null }))
    for (const [embedding, render] of Object.entries(EMBEDDINGS)) {
      const size = measure(
        buildPage({
          previews,
          layout,
          rendered: { ...render(used), standalone: [] }
        })
      )
      const per = (key: 'gzip9' | 'br11') =>
        Math.round((size[key] - without[key]) / n)
      rows.push({
        preview,
        embedding,
        page: label,
        gzip: per('gzip9'),
        brotli: per('br11')
      })
    }
  }
}

const table = (key: 'gzip' | 'brotli') =>
  [
    `| Preview | Embedding | ${PAGES.map((p) => p.label).join(' | ')} |`,
    `| --- | --- | ${PAGES.map(() => '--:').join(' | ')} |`,
    ...['default', 'compact'].flatMap((preview) =>
      Object.keys(EMBEDDINGS).map((embedding) => {
        const cells = PAGES.map(({ label }) => {
          const all = rows.filter((r) => r.page === label)
          const value = (
            all.find(
              (r) => r.preview === preview && r.embedding === embedding
            ) as Row
          )[key]
          const best = Math.min(
            ...all.filter((r) => r.preview === preview).map((r) => r[key])
          )
          return value === best ? `**${value}**` : String(value)
        })
        return `| ${preview} | ${embedding} | ${cells.join(' | ')} |`
      })
    )
  ].join('\n')

const json = JSON.stringify(rows, null, 1) + '\n'
const docs = await readFile(DOCS, 'utf8')
const updated = await format(
  docs.replace(
    /(<!-- (gzip|brotli) -->\n)[\s\S]*?(\n<!-- \/\2 -->)/g,
    (_, open, key, close) => open + '\n' + table(key) + '\n' + close
  ),
  { ...(await resolveConfig(DOCS)), parser: 'markdown' }
)
if (process.argv.includes('--check')) {
  if (updated !== docs || (await readFile(RESULTS, 'utf8')) !== json) {
    console.error('Out of date: run node benchmark/embedding/run.ts')
    process.exit(1)
  }
} else {
  await writeFile(RESULTS, json)
  await writeFile(DOCS, updated)
}
