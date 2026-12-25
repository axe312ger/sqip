import { mergeRects, Rect } from '../../src/sqip.js'

// Builds unit cells from rows of fill letters; '.' is an empty cell
const cells = (grid: string[], size = 10): Rect[] =>
  grid.flatMap((line, y) =>
    [...line].flatMap((fill, x) =>
      fill === '.'
        ? []
        : [{ x: x * size, y: y * size, width: size, height: size, fill }]
    )
  )

// Paints rects back into rows of fill letters for comparison
const paint = (rects: Rect[], columns: number, rows: number, size = 10) => {
  const grid = Array.from({ length: rows }, () => Array(columns).fill('.'))
  for (const { x, y, width, height, fill } of rects) {
    for (let r = y / size; r < (y + height) / size; r++) {
      for (let c = x / size; c < (x + width) / size; c++) {
        expect(grid[r][c]).toBe('.')
        grid[r][c] = fill
      }
    }
  }
  return grid.map((line) => line.join(''))
}

describe('mergeRects', () => {
  it('merges a uniform grid into one rect', () => {
    expect(mergeRects(cells(['aaa', 'aaa']))).toEqual([
      { x: 0, y: 0, width: 30, height: 20, fill: 'a' }
    ])
  })

  it('merges greedily into maximal rects without changing the picture', () => {
    const grid = ['aab', 'aab', 'ccb']
    const merged = mergeRects(cells(grid))
    expect(merged).toEqual([
      { x: 0, y: 0, width: 20, height: 20, fill: 'a' },
      { x: 20, y: 0, width: 10, height: 30, fill: 'b' },
      { x: 0, y: 20, width: 20, height: 10, fill: 'c' }
    ])
    expect(paint(merged, 3, 3)).toEqual(grid)
  })

  it('keeps gaps empty and never merges across them', () => {
    const grid = ['a.a', 'a.a']
    const merged = mergeRects(cells(grid))
    expect(merged).toHaveLength(2)
    expect(paint(merged, 3, 2)).toEqual(grid)
  })

  it('handles cells of uneven size, like overgrowing outer cells', () => {
    const rects: Rect[] = [
      { x: -10, y: -10, width: 20, height: 20, fill: 'a' },
      { x: 10, y: -10, width: 10, height: 20, fill: 'a' },
      { x: 20, y: -10, width: 20, height: 20, fill: 'b' },
      { x: -10, y: 10, width: 20, height: 20, fill: 'a' },
      { x: 10, y: 10, width: 10, height: 20, fill: 'a' },
      { x: 20, y: 10, width: 20, height: 20, fill: 'b' }
    ]
    expect(mergeRects(rects)).toEqual([
      { x: -10, y: -10, width: 30, height: 40, fill: 'a' },
      { x: 20, y: -10, width: 20, height: 40, fill: 'b' }
    ])
  })

  it('returns overlapping input unchanged', () => {
    const rects: Rect[] = [
      { x: 0, y: 0, width: 20, height: 20, fill: 'a' },
      { x: 10, y: 10, width: 20, height: 20, fill: 'a' }
    ]
    expect(mergeRects(rects)).toBe(rects)
  })

  it('returns input with empty rects unchanged', () => {
    const rects: Rect[] = [{ x: 0, y: 0, width: 0, height: 10, fill: 'a' }]
    expect(mergeRects(rects)).toBe(rects)
  })

  it('returns sparse input with a huge grid unchanged, and fast', () => {
    // 300 scattered cells span a 600 x 600 grid, above the 65536 bound
    const rects: Rect[] = Array.from({ length: 300 }, (_, i) => ({
      x: i * 7,
      y: ((i * 131) % 300) * 7,
      width: 1,
      height: 1,
      fill: 'a'
    }))
    const start = performance.now()
    expect(mergeRects(rects)).toBe(rects)
    expect(performance.now() - start).toBeLessThan(100)
    // 128 x 128 cells stay within the bound and merge
    expect(
      mergeRects(
        cells(
          Array.from({ length: 128 }, () => 'a'.repeat(128)),
          1
        )
      )
    ).toHaveLength(1)
  })

  it('leaves a grid without equal neighbours as it is', () => {
    const rects = cells(['ab', 'ba'])
    expect(mergeRects(rects)).toEqual(rects)
    expect(mergeRects([])).toEqual([])
  })
})
