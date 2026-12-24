import { describe, expect, test } from 'vitest'

import { expandSources } from '../sources.ts'

const shape = { name: 'shape', options: {} }

describe('expandSources: one entry per generator source', () => {
  test('a sqip chain expands into one family and one generator per stage', () => {
    const { families, generators } = expandSources([
      {
        name: 'tri',
        width: 300,
        plugins: [shape, { name: 'blur', options: {} }],
        svgo: {},
        stages: ['chain', 'raw', 'q16']
      }
    ])
    expect(families).toEqual([
      {
        name: 'tri',
        width: 300,
        plugins: [shape, { name: 'blur', options: {} }],
        svgo: {}
      }
    ])
    expect(generators).toEqual([
      {
        name: 'tri',
        label: 'shape + blur + svgo',
        source: { family: 'tri', stage: 'chain' },
        strategies: 'all'
      },
      {
        name: 'tri-raw',
        label: 'shape alone',
        source: { family: 'tri', stage: 'raw' },
        strategies: 'core'
      },
      {
        name: 'tri-q16',
        label: 'shape + blur + svgo{colorLevels:16}',
        source: { family: 'tri', stage: 'q16' },
        strategies: 'core',
        visualReference: 'tri'
      }
    ])
  })

  test('a fixture source expands into as-is, svgo and svgo+q16 generators', () => {
    const { families, generators } = expandSources([
      {
        name: 'fx',
        label: 'fixtures',
        fixture: 'osi-5',
        stages: ['chain', 'svgo', 'q16']
      }
    ])
    expect(families).toEqual([])
    expect(
      generators.map((g) => [g.name, g.source, g.strategies, g.visualReference])
    ).toEqual([
      ['fx', { fixture: 'osi-5' }, 'all', undefined],
      ['fx-svgo', { fixture: 'osi-5', svgo: {} }, 'core', 'fx'],
      [
        'fx-svgo-q16',
        { fixture: 'osi-5', svgo: { colorLevels: 16 } },
        'core',
        'fx'
      ]
    ])
  })

  test('custom chain label, no svgo, and validation', () => {
    const { generators } = expandSources([
      {
        name: 'bh',
        label: 'blurhash (JPEG)',
        width: 300,
        plugins: [shape],
        stages: ['chain']
      }
    ])
    expect(generators[0].label).toBe('blurhash (JPEG)')
    expect(() =>
      expandSources([
        { name: 'x', width: 300, plugins: [shape], stages: ['q16'] }
      ])
    ).toThrow(/q16 needs an svgo step/)
    expect(() =>
      expandSources([
        { name: 'a-raw', width: 300, plugins: [shape], stages: ['chain'] },
        { name: 'a', width: 300, plugins: [shape], stages: ['raw'] }
      ])
    ).toThrow(/Duplicate generator name: a-raw/)
  })
})
