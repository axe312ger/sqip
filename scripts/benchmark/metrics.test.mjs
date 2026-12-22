import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { rasterize, rmse, ssim, svgMetrics } from './metrics.mjs'

test('RMSE uses all RGB channels on the 0–255 scale', () => {
  const black = Buffer.from([0, 0, 0])
  assert.equal(rmse(black, black), 0)
  assert.equal(rmse(black, Buffer.from([3, 0, 0])), Math.sqrt(3))
  assert.throws(() => rmse(black, Buffer.alloc(6)), RangeError)
})

test('SSIM averages full and partial luminance windows', () => {
  const black = Buffer.alloc(9 * 8 * 3)
  const brighterEdge = Buffer.from(black)
  for (let y = 0; y < 8; y++)
    brighterEdge.fill(255, (y * 9 + 8) * 3, (y + 1) * 9 * 3)
  const c1 = (0.01 * 255) ** 2
  const edgeScore = c1 / (255 ** 2 + c1)
  assert.equal(ssim(black, black, 9, 8), 1)
  assert.ok(
    Math.abs(ssim(black, brighterEdge, 9, 8) - (1 + edgeScore) / 2) < 1e-12
  )
  assert.throws(() => ssim(black, black, 9, 9), RangeError)
})

test('SVG metrics count nested graphics, not wrappers, definitions, or comments', async () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><defs><rect id="unused"/></defs><!-- <path/> --><g><rect width="1" height="1" fill="blue"/><circle/><use href="#unused"/></g></svg>'
  )
  assert.deepEqual(svgMetrics(svg), {
    rawBytes: svg.length,
    gzipBytes: gzipSync(svg, { level: 9 }).length,
    elements: 3
  })
  assert.deepEqual(
    await rasterize(svg, 2, 1),
    Buffer.from([0, 0, 255, 255, 255, 255])
  )
})
