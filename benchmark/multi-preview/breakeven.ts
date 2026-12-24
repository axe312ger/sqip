/**
 * Break-even N: the smallest preview count at which a candidate costs fewer
 * bytes than the best baseline.
 *
 * Chosen method: piecewise-linear interpolation over the measured N values
 * (default 1, 10, 50, 100). Measuring every N up to 100 would cost ~25× more
 * brotli-11 runs on pages up to ~1 MB; preview cost grows close to linearly
 * between the measured points, so interpolation is accurate enough to rank
 * candidates. Within a segment where `candidate - best` changes from ≥ 0 to
 * < 0, the zero crossing is interpolated and rounded up.
 *
 * Returns the measured N when the candidate already wins there, `null` when
 * it never wins within the measured range.
 */
export interface Point {
  n: number
  bytes: number
}

export function breakEven(candidate: Point[], best: Point[]): number | null {
  const bestAt = new Map(best.map((p) => [p.n, p.bytes]))
  const diffs = candidate
    .filter((p) => bestAt.has(p.n))
    .sort((a, b) => a.n - b.n)
    .map((p) => ({ n: p.n, d: p.bytes - (bestAt.get(p.n) as number) }))
  if (diffs.length === 0) return null
  if (diffs[0].d < 0) return diffs[0].n
  for (let i = 1; i < diffs.length; i++) {
    const a = diffs[i - 1]
    const b = diffs[i]
    if (b.d < 0) {
      // a.d >= 0 > b.d: zero crossing between a.n and b.n
      const x = a.n + (a.d / (a.d - b.d)) * (b.n - a.n)
      const n = Math.floor(x) + 1 // smallest integer strictly past the crossing
      return Math.min(Math.max(n, a.n + 1), b.n)
    }
  }
  return null
}

/** Pointwise minimum over several baselines. */
export function bestOf(series: Point[][]): Point[] {
  const best = new Map<number, number>()
  for (const s of series) {
    for (const p of s) {
      const cur = best.get(p.n)
      if (cur === undefined || p.bytes < cur) best.set(p.n, p.bytes)
    }
  }
  return [...best]
    .sort((a, b) => a[0] - b[0])
    .map(([n, bytes]) => ({ n, bytes }))
}

/** Smallest measured N where the candidate is strictly below the best baseline (no interpolation). */
export function firstWin(candidate: Point[], best: Point[]): number | null {
  const bestAt = new Map(best.map((p) => [p.n, p.bytes]))
  const win = candidate
    .filter((p) => bestAt.has(p.n) && p.bytes < (bestAt.get(p.n) as number))
    .sort((a, b) => a.n - b.n)[0]
  return win ? win.n : null
}
