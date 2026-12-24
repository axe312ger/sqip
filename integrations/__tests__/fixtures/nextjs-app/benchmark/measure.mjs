import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import nextPackage from 'next/package.json' with { type: 'json' }

const origin = process.argv[2] ?? 'http://127.0.0.1:3100'
const preview = JSON.parse(
  await readFile(
    new URL('../.cache/next-preview/preview.json', import.meta.url),
    'utf8'
  )
)
const svg = Buffer.from(preview.blurDataURL.split(',')[1], 'base64')
const svgURI = /data:image\/svg\+xml/gi
const occurrences = (source, token) => source.split(token).length - 1

async function get(path, type, headers) {
  const response = await fetch(new URL(path, origin), {
    headers: { 'accept-encoding': 'identity', ...headers }
  })
  assert.equal(response.status, 200, path)
  assert.ok(
    response.headers.get('content-type')?.startsWith(type),
    `${path}: expected ${type}`
  )
  assert.equal(
    response.headers.get('content-encoding'),
    null,
    `${path}: expected identity`
  )
  return response.text()
}

// Size each response independently, as HTTP compression has no cross-resource dictionary.
function sizes(content) {
  return [
    Buffer.byteLength(content),
    gzipSync(content, { level: 6 }).length,
    brotliCompressSync(content, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 5 }
    }).length
  ]
}

console.log(
  `Next ${nextPackage.version}; Node ${process.version}; SVG ${svg.length} B sha256 ${createHash('sha256').update(svg).digest('hex')}`
)
assert.equal(nextPackage.version, '16.5.3')
console.log(
  'arm/count | HTML | inline Flight scripts (subset) | standalone RSC | linked CSS | cold HTML + CSS'
)
console.log(
  'Each cell: raw / gzip-6 / brotli-5 bytes; each stylesheet compressed separately'
)
for (const arm of ['inline', 'blur', 'linked']) {
  for (const count of [1, 10]) {
    const path = `/benchmark/${arm}/${count}`
    const html = await get(path, 'text/html')
    const rsc = await get(`${path}?_rsc=benchmark`, 'text/x-component', {
      rsc: '1'
    })
    const scripts =
      html.match(
        /<script>(?:\(self\.__next_f=|self\.__next_f\.push\()[\s\S]*?<\/script>/g
      ) ?? []
    const flight = scripts.join('')
    const imageTags = html.match(/<img\b[^>]*>/g) ?? []
    assert.equal(imageTags.length, count, path)
    assert.ok(
      imageTags.every((tag) => tag.includes('/_next/image?url=%2Ftest.jpg')),
      path
    )
    assert.ok(
      flight.includes('Fixture image') && rsc.includes('Fixture image'),
      path
    )

    const links = [
      ...new Set(
        [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(
          ([, href]) => href
        )
      )
    ]
    const sheets = await Promise.all(links.map((href) => get(href, 'text/css')))
    assert.equal(sheets.length, arm === 'linked' ? 1 : 0, path)
    if (arm === 'linked') {
      assert.ok(rsc.includes(links[0]), path)
      for (const payload of [html, flight, rsc]) {
        assert.doesNotMatch(payload, svgURI, path)
      }
      assert.ok(
        imageTags.every((tag) =>
          tag.includes(`class="${preview.classNames[0]}"`)
        ),
        path
      )
      assert.equal(occurrences(sheets[0], 'background-image:'), 1, path)
      const uris = [
        ...sheets[0].matchAll(
          /background-image:url\("?(data:image\/svg\+xml,[^"\n]*?)"?\)\s*}/g
        )
      ]
      assert.equal(uris.length, 1, path)
      assert.equal(
        decodeURIComponent(uris[0][1].split(',').slice(1).join(',')),
        svg.toString(),
        path
      )
    } else {
      const expected = arm === 'inline' ? preview.dataURI : preview.blurDataURL
      for (const payload of [flight, rsc]) {
        // React Flight can encode repeated prop objects as references.
        assert.ok(payload.includes(expected), path)
      }
      assert.ok(
        imageTags.every((tag) =>
          arm === 'inline'
            ? tag.match(svgURI)?.length === 1
            : tag.match(svgURI)?.length === 2 && tag.includes(expected)
        ),
        path
      )
    }

    const css = sheets
      .map(sizes)
      .reduce((sum, size) => sum.map((n, i) => n + size[i]), [0, 0, 0])
    const document = sizes(html)
    const cold = document.map((n, i) => n + css[i])
    console.log(
      [
        `${arm}/${count}`,
        ...[document, sizes(flight), sizes(rsc), css, cold].map((row) =>
          row.join(' / ')
        )
      ].join(' | ')
    )
  }
}
console.log(
  'Passed: optimized image counts, inline SVG placement, linked CSS SVG identity/deduplication, and no SVG in linked HTML/Flight/RSC.'
)
