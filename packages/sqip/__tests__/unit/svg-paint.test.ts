import { mapSvgPaint } from '../../src/svg-paint.js'

test('mapSvgPaint writes valid hex for fractional channels', () => {
  expect(mapSvgPaint('rgb(50% 50% 50%)', (r, g, b) => [r, g, b])).toBe(
    '#808080'
  )
})
