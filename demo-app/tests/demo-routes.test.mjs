import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import sharp from 'sharp'

const readPage = (route) => readFile(new URL(`../dist/${route}index.html`, import.meta.url), 'utf8')

test('benchmark is linked and renders both tables before JavaScript', async () => {
  const html = await readPage('benchmark/')
  assert.match(await readPage(''), /href="\/benchmark"/)
  assert.match(html, /<h1[^>]*>[^<]*Benchmark/)
  assert.match(html, /Complete previews/)
  assert.match(html, /Blur step only/)
  assert.equal((html.match(/<tr[^>]*data-variant=/g) ?? []).length, 33)
  assert.match(html, /hashbite-consent-manager-logo/)
})

const original = new URL('../../demo/public/original/', import.meta.url)
const readAsset = (path) => readFile(new URL(`../dist${path}`, import.meta.url))
const previewTag = /<img class="loading-preview"[^>]*>/g
const attrEscape = (value) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

function checkGallery(html, entries, variant) {
  const fragment = html.match(/<style data-loading-preview-style>[\s\S]*?<\/style><div class="loading-grid" data-loading-fragment>[\s\S]*?<\/figure><\/div>/)?.[0]
  assert.ok(fragment, 'the measured HTML fragment must be present in built output')
  const withoutPreviews = fragment.replace(/^<style[\s\S]*?<\/style>/, '').replace(previewTag, '')
  const gzip = (value) => gzipSync(value, { level: 9 }).length
  const brotli = (value) => brotliCompressSync(value, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length
  for (const [encoding, compress] of [['gzip', gzip], ['brotli', brotli]]) {
    const delta = compress(fragment) - compress(withoutPreviews)
    assert.ok(delta > 0)
    assert.match(html, new RegExp(`data-${encoding}="${delta}">${delta.toLocaleString('en-US')} B`))
  }
  const cards = [...fragment.matchAll(/<figure[^>]*data-item="([^"]+)"[\s\S]*?<\/figure>/g)]
  assert.deepEqual(cards.map(([, name]) => name), entries.map(({ name }) => name))
  return cards.map(([card], index) => {
    const { width, height, previews } = entries[index]
    const [, url] = card.match(/data-src="([^"]+)"/) ?? []
    assert.ok(url?.startsWith('/'))
    assert.ok(card.includes(`style="aspect-ratio:${width}/${height}"`))
    assert.ok(card.includes(`src="${attrEscape(previews[variant])}">`))
    assert.match(card, /src="data:image\/svg\+xml,/)
    assert.ok(card.includes(`<noscript><img class="loading-photo" width="${width}" height="${height}"`))
    assert.ok(card.includes(`src="${url}" loading="lazy"></noscript>`))
    if (variant === 1) assert.ok(card.includes(index % 2 ? '<small>Shapes + horse transform</small>' : '<small>Shapes</small>'))
    return url
  })
}

test('loading routes render original and crop galleries with matching previews and actual compressed deltas', async () => {
  const defaultHtml = await readPage('loading/')
  const { photos, crops } = JSON.parse(await readFile(new URL('../generated/loading.json', import.meta.url), 'utf8'))
  assert.match(await readPage(''), /href="\/loading"/)
  assert.match(defaultHtml, /href="\/loading\/shapes\/"/)
  assert.match(defaultHtml, /href="\/loading\/crops\/"/)
  assert.match(defaultHtml, /await sqip\(\{ input: &#39;photo.jpg&#39; \}\)/)
  assert.match(await readPage('loading/shapes/'), /shape: &#39;.\/osi-solid.svg&#39;/)
  const names = (await readdir(original)).filter((name) => name.endsWith('.jpg')).sort()
  assert.equal(photos.length, 11)
  assert.deepEqual(photos.map(({ name }) => name), names)
  const fullUrls = checkGallery(defaultHtml, photos, 0)
  assert.deepEqual(checkGallery(await readPage('loading/shapes/'), photos, 1), fullUrls)
  for (const [index, url] of fullUrls.entries()) {
    assert.deepEqual(await readAsset(url), await readFile(new URL(names[index], original)))
  }
  assert.equal(crops.length, 100)
  const cropUrls = checkGallery(await readPage('loading/crops/'), crops, 0)
  assert.deepEqual(checkGallery(await readPage('loading/shapes/crops/'), crops, 1), cropUrls)
  const hashes = new Set()
  for (const [index, url] of cropUrls.entries()) {
    const bytes = await readAsset(url)
    const hash = createHash('sha256').update(bytes).digest('hex')
    assert.equal(hash, crops[index].sha256)
    assert.ok(names.includes(crops[index].original))
    const { width, height } = await sharp(bytes).metadata()
    assert.deepEqual([width, height], [480, 320])
    hashes.add(hash)
  }
  assert.equal(new Set(cropUrls).size, 100)
  assert.equal(hashes.size, 100)
})

test('optimized gallery shows the default previews in fewer bytes', async () => {
  const generated = (name) => readFile(new URL(`../generated/${name}`, import.meta.url), 'utf8')
  const { sourceSha256 } = JSON.parse(await generated('loading-optimized.json'))
  assert.equal(sourceSha256, createHash('sha256').update(await generated('loading.json')).digest('hex'), 'run generate-loading-optimized.mjs')
  const bytes = (html) => ['gzip', 'brotli'].map((name) => Number(html.match(new RegExp(`data-${name}="(\\d+)"`))[1]))
  for (const [size, count] of [['', 11], ['crops/', 100]]) {
    const html = await readPage(`loading/optimized/${size}`)
    assert.equal((html.match(/<div class="loading-preview sqip sqip-\d+" aria-hidden="true">/g) ?? []).length, count)
    assert.equal((html.match(/\.sqip-\d+\{background-image:url\("data:image\/svg/g) ?? []).length, count)
    const defaults = bytes(await readPage(`loading/${size}`))
    bytes(html).forEach((value, index) => assert.ok(value < defaults[index], `${value} < ${defaults[index]}`))
    for (const value of defaults) assert.ok(html.includes(value.toLocaleString('en-US')))
  }
})

test('placeholder comparison pages: index, nav link and 25 photos with one placeholder each', async () => {
  const index = await readPage('placeholders/')
  assert.match(await readPage(''), /href="\/placeholders"/)
  assert.match(index, /pagespeed\.web\.dev/)
  const slugs = [...index.matchAll(/<tr data-page="([a-z0-9-]+)"/g)].map((m) => m[1])
  assert.deepEqual(slugs, ['none', 'lqip-8-webp', 'lqip-16-webp', 'lqip-32-webp', 'blurhash', 'sqip-default', 'sqip-grouped', 'triangle', 'logo-grid', 'shapes-2', 'shapes-4', 'shapes-6', 'primitive-3-blur'])
  const photos = await readdir(new URL('../dist/compare-photos/', import.meta.url))
  for (const slug of slugs) {
    const html = await readPage(`placeholders/${slug}/`)
    const srcs = [...html.matchAll(/<img class="pc-photo" src="\/compare-photos\/([^"]+)"/g)].map((m) => m[1])
    assert.equal(srcs.length, 25, slug)
    for (const src of srcs) assert.ok(photos.includes(src), `${slug}: ${src} is built`)
    assert.equal((html.match(/class="pc-ph[ "]/g) ?? []).length, slug === 'none' ? 0 : 25, slug)
    assert.match(html, /on <a href="https:\/\/unsplash\.com\/photos\//)
  }
  const blurhash = await readPage('placeholders/blurhash/')
  assert.equal((blurhash.match(/<canvas [^>]*data-bh="/g) ?? []).length, 25)
  assert.match(blurhash, /<script>\(\(\)=>/)
  assert.equal((await readPage('placeholders/logo-grid/')).match(/<symbol/g)?.length, 1)
  // reduced variants are inline SVG that scales to the card: every one has a viewBox
  for (const slug of ['shapes-2', 'shapes-4', 'shapes-6', 'primitive-3-blur'])
    assert.equal((await readPage(`placeholders/${slug}/`)).match(/<svg class="pc-ph[^>]*viewBox=/g)?.length, 25, slug)
})

test('placeholder table shows examples and the gallery shows every method without photos', async () => {
  const index = await readPage('placeholders/')
  const rows = index.split('<tr data-page="').slice(1)
  assert.equal(rows.length, 13)
  for (const row of rows) assert.equal((row.match(/class="pc-frame"/g) ?? []).length, 3)
  const gallery = await readPage('placeholders/gallery/')
  assert.equal((gallery.match(/<img class="pc-photo"/g) ?? []).length, 25, 'only the originals')
  assert.equal((gallery.match(/class="pc-ph[ "]/g) ?? []).length, 25 * 12)
  assert.match(await readPage('placeholders/shapes-4/'), /role="switch" checked[^>]*> Show original photos/)
})
