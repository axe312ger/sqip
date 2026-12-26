import sharp from 'sharp'
import { loadShape } from 'sqip'

import {
  type Level,
  type PlacedShape,
  Spans,
  paint,
  rasterize
} from '../../src/raster.js'
import { toSvg } from '../../src/svg.js'

const cases = [
  ['triangle', [8, 7, 45, 16, 21, 43]],
  ['polygon', [8, 7, 46, 13, 35, 29, 47, 42, 13, 38]],
  ['rect', [30, 25, 16, 9, 0]],
  ['rect', [30, 25, 16, 9, 27]],
  ['ellipse', [30, 25, 16, 9, 0]],
  ['rotatedellipse', [30, 25, 16, 9, 27]],
  ['custom', [30, 25, 16, 9, 27]]
] satisfies [PlacedShape['kind'], number[]][]

it.each(cases)('matches the SVG render for %s %j', async (kind, p) => {
  const width = 60
  const height = 50
  const pixels = width * height
  const level: Level = {
    width,
    height,
    size: width,
    target: new Float32Array(pixels * 3),
    canvas: new Float32Array(pixels * 3)
  }
  const shape: PlacedShape = { kind, p, color: [255, 255, 255], alpha: 1 }
  const custom =
    kind === 'custom' ? await loadShape('M0 0L6 0 6 1 2 1 2 3 0 3Z') : null
  const spans = new Spans()
  rasterize(level, shape, custom?.elements ?? null, spans)
  paint(level, spans, shape.color, shape.alpha)

  // Sample the centre subpixel to approximate the optimiser's point sampling.
  const scale = 9
  const svg = toSvg({
    width: width * scale,
    height: height * scale,
    viewWidth: width,
    viewHeight: height,
    background: [0, 0, 0],
    shapes: [shape],
    custom
  })
  const { data, info } = await sharp(Buffer.from(svg))
    .raw()
    .toBuffer({ resolveWithObject: true })

  let filled = 0
  let mismatches = 0
  const centre = Math.floor(scale / 2)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = level.canvas[3 * (y * width + x)] > 127
      const sample = (y * scale + centre) * info.width + x * scale + centre
      if (inside) filled++
      if (inside !== data[sample * info.channels] > 127) mismatches++
    }
  }
  expect(filled).toBeGreaterThan(0)
  // Allow 1% of the shape area for edge ties and SVG antialiasing.
  expect(mismatches / filled).toBeLessThan(0.01)
})
