import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

if (!process.env.PLAYWRIGHT_MODULE)
  throw new Error(
    'Set PLAYWRIGHT_MODULE to the installed playwright module path'
  )
const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE
)
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } })
  let release
  const held = new Promise((resolve) => {
    release = resolve
  })
  await page.route('**/_next/image?**', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' })
  const state = () =>
    page.evaluate(() => {
      const rect = (element) => {
        const r = element.getBoundingClientRect()
        return [r.x, r.y, r.width, r.height]
      }
      return {
        images: [...document.querySelectorAll('main img')].map((img) => ({
          rect: rect(img),
          background: getComputedStyle(img).backgroundImage,
          naturalWidth: img.naturalWidth
        })),
        neighbor: rect(document.querySelector('#neighbor'))
      }
    })
  const artifactDir = path.join(tmpdir(), 'sqip-next-browser')
  await mkdir(artifactDir, { recursive: true })
  const beforePath = path.join(artifactDir, `${process.argv[3]}-held.png`)
  const afterPath = path.join(artifactDir, `${process.argv[3]}-decoded.png`)
  const before = await state()
  await page.screenshot({ path: beforePath })
  assert.equal(before.images.length, 2)
  for (const img of before.images) {
    assert.deepEqual(img.rect.slice(2), [320, 200])
    assert.equal(img.naturalWidth, 0)
    assert.match(img.background, /data:image\/svg\+xml/)
  }
  const responses = []
  page.on('response', (response) => {
    if (response.url().includes('/_next/image?'))
      responses.push(response.status())
  })
  release()
  await page.waitForFunction(() =>
    [...document.querySelectorAll('main img')].every(
      (img) =>
        img.complete &&
        img.naturalWidth > 0 &&
        getComputedStyle(img).backgroundImage === 'none'
    )
  )
  await page
    .locator('main img')
    .evaluateAll((images) => Promise.all(images.map((image) => image.decode())))
  const after = await state()
  await page.screenshot({ path: afterPath })
  assert.equal(responses.length, 2)
  assert.ok(responses.every((status) => status === 200))
  assert.deepEqual(
    after.images.map((img) => img.rect),
    before.images.map((img) => img.rect)
  )
  assert.deepEqual(after.neighbor, before.neighbor)
  console.log(
    `browser ${process.argv[3]}: SVG held, 200 responses decoded and bounds stable; screenshots ${beforePath} ${afterPath}`
  )
} finally {
  await browser.close()
}
