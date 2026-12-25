// Sparse input like scattered rects of an arbitrary SVG would build a huge grid
const MAX_GRID_CELLS = 65536

export interface Rect {
  x: number
  y: number
  width: number
  height: number
  fill: string
}

/**
 * Merges neighbouring rects with the same fill into maximal rectangles,
 * greedily row by row. The grid comes from the rect edges, so cells may differ
 * in size (like overgrowing outer cells). Uncovered cells stay empty. Rects
 * that overlap or have no area are returned unchanged, as merging could change
 * what is painted. Input whose edges span more than 65536 grid cells is
 * returned unchanged too.
 *
 * Rects rather than one multi-subpath path keep WebKit's crispEdges snapping
 * identical to the unmerged output.
 */
export function mergeRects(rects: Rect[]): Rect[] {
  if (rects.some(({ width, height }) => !(width > 0) || !(height > 0))) {
    return rects
  }
  const edges = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)
  const xs = edges(rects.flatMap(({ x, width }) => [x, x + width]))
  const ys = edges(rects.flatMap(({ y, height }) => [y, y + height]))
  const columns = xs.length - 1
  const rows = ys.length - 1
  if (columns * rows > MAX_GRID_CELLS) return rects
  const column = new Map(xs.map((x, i) => [x, i]))
  const row = new Map(ys.map((y, i) => [y, i]))

  const fills: (string | undefined)[] = new Array(columns * rows)
  for (const { x, y, width, height, fill } of rects) {
    const right = column.get(x + width)!
    const bottom = row.get(y + height)!
    for (let r = row.get(y)!; r < bottom; r++) {
      for (let c = column.get(x)!; c < right; c++) {
        if (fills[r * columns + c] !== undefined) return rects
        fills[r * columns + c] = fill
      }
    }
  }

  const merged: boolean[] = new Array(columns * rows).fill(false)
  const result: Rect[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const start = r * columns + c
      const fill = fills[start]
      if (merged[start] || fill === undefined) continue
      let width = 1
      while (
        c + width < columns &&
        fills[start + width] === fill &&
        !merged[start + width]
      ) {
        width++
      }
      let height = 1
      grow: while (r + height < rows) {
        for (let offset = 0; offset < width; offset++) {
          const next = (r + height) * columns + c + offset
          if (fills[next] !== fill || merged[next]) break grow
        }
        height++
      }
      for (let dy = 0; dy < height; dy++) {
        merged.fill(
          true,
          (r + dy) * columns + c,
          (r + dy) * columns + c + width
        )
      }
      result.push({
        x: xs[c],
        y: ys[r],
        width: xs[c + width] - xs[c],
        height: ys[r + height] - ys[r],
        fill
      })
    }
  }
  return result
}
