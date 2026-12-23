import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const readPage = (route) => readFile(new URL(`../dist/${route}index.html`, import.meta.url), 'utf8')

test('benchmark is linked and renders both tables before JavaScript', async () => {
  const html = await readPage('benchmark/')
  assert.match(await readPage(''), /href="\/benchmark"/)
  assert.match(html, /<h1[^>]*>[^<]*Benchmark/)
  assert.match(html, /Full-chain/)
  assert.match(html, /Derived-only/)
  assert.equal((html.match(/<tr[^>]*data-variant=/g) ?? []).length, 30)
  assert.match(html, /hashbite-consent-manager-logo/)
})
