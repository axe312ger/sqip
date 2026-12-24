// Fixture-based generators: checked-in shape SVGs, varied deterministically to the corpus size.
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { rng } from './page.ts'
import type { Preview } from './types.ts'

const DIR = path.resolve(import.meta.dirname, 'fixtures/shapes')

const clamp = (c: number) => Math.max(0, Math.min(255, Math.round(c)))
const hex = (n: number) => n.toString(16).padStart(2, '0')

/**
 * Variant `v` of a fixture. v = 0 is the fixture as-is; v > 0 shifts every colour by seeded
 * per-channel offsets (±24) and moves every `<use>` by a seeded offset (±2 user units for
 * matrix transforms, ±1.5 for x/y), so variants are distinct but structurally identical.
 */
export function varyFixture(svg: string, v: number): string {
  if (v === 0) return svg
  const rand = rng(0xf1 + v)
  const [dr, dg, db] = [rand(), rand(), rand()].map((r) =>
    Math.round((r - 0.5) * 48)
  )
  const [dx, dy] = [rand(), rand()].map((r) => (r - 0.5) * 3)
  const shift = (n: string, d: number, digits: number) =>
    String(+(+n + d).toFixed(digits))
  return svg
    .replace(/#([0-9a-f]{6})\b/gi, (_, h: string) => {
      const n = parseInt(h, 16)
      return (
        '#' +
        hex(clamp((n >> 16) + dr)) +
        hex(clamp(((n >> 8) & 255) + dg)) +
        hex(clamp((n & 255) + db))
      )
    })
    .replace(
      /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/g,
      (_, r, g, b, a) =>
        `rgba(${clamp(+r + dr)},${clamp(+g + dg)},${clamp(+b + db)},${a})`
    )
    .replace(/<use\b[^>]*>/g, (tag) =>
      tag
        .replace(/matrix\(([^)]+)\)/, (_, args: string) => {
          const m = args.trim().split(/[\s,]+/)
          return `matrix(${[...m.slice(0, 4), shift(m[4], dx, 3), shift(m[5], dy, 3)].join(' ')})`
        })
        .replace(/ x="([-\d.]+)"/, (_, x) => ` x="${shift(x, dx, 2)}"`)
        .replace(/ y="([-\d.]+)"/, (_, y) => ` y="${shift(y, dy, 2)}"`)
    )
}

export async function fixturePreviews(
  gen: { name: string; fixture: string },
  count: number
): Promise<Preview[]> {
  const files = (await readdir(DIR))
    .filter((f) => f.startsWith(gen.fixture + '-') && f.endsWith('.svg'))
    .sort()
  if (files.length === 0) throw new Error(`No fixtures for ${gen.fixture}`)
  const svgs = await Promise.all(
    files.map((f) => readFile(path.join(DIR, f), 'utf8'))
  )
  return Array.from({ length: count }, (_, i) => {
    const k = i % files.length
    const v = Math.floor(i / files.length)
    const svg = varyFixture(svgs[k], v)
    const [, width, height] =
      /<svg[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/.exec(svg) ?? []
    return {
      sourceId: `${gen.fixture}-${files[k].replace(/\.jpg\.svg$|\.svg$/, '')}@v${v}`,
      svg,
      width: +width,
      height: +height
    }
  })
}
