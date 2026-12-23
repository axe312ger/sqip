import { parsePath } from '../../src/path.js'

describe('parsePath', () => {
  it('parses absolute and relative commands into rings', () => {
    const [square] = parsePath('m0 0 h1 v1 H0 Z')
    expect(square).toEqual([0, 0, 1, 0, 1, 1, 0, 1])
    const rings = parsePath('M0 0 L1 0 1 1z m.2 .2 l.1 0 0 .1z')
    expect(rings).toHaveLength(2)
    expect(rings[1].slice(0, 2)).toEqual([0.2, 0.2])
  })

  it('flattens curves including smooth shorthands', () => {
    const [ring] = parsePath('M0 0Q.5 1 1 0T2 0S3 1 3 0C3 -1 0 -1 0 0z')
    expect(ring.length / 2).toBeGreaterThan(40)
    expect(ring.every(Number.isFinite)).toBe(true)
  })

  it('flattens arcs, also with glued flags', () => {
    for (const d of [
      'M-1 0A1 1 0 0 0 1 0A1 1 0 0 0-1 0z',
      'M-1 0a1 1 0 102 0a1 1 0 10-2 0z'
    ]) {
      const [ring] = parsePath(d)
      expect(ring.length / 2).toBeGreaterThan(40)
      for (let k = 0; k < ring.length; k += 2) {
        expect(Math.hypot(ring[k], ring[k + 1])).toBeCloseTo(1, 6)
      }
    }
    // Quarter arc: radius 1 around 0/1, sweep decides the side
    const [quarter] = parsePath('M0 0A1 1 0 0 1 1 1L0 1z')
    expect(Math.max(...quarter.filter((_, k) => !(k % 2)))).toBeCloseTo(1, 6)
    expect(quarter[24]).toBeCloseTo(Math.SQRT1_2, 6)
    expect(quarter[25]).toBeCloseTo(1 - Math.SQRT1_2, 6)
  })

  it('reads numbers with exponents', () => {
    expect(parsePath('M0 0L1e2 0 1E2 1e1z')).toEqual([[0, 0, 100, 0, 100, 10]])
  })
})
