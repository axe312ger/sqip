// Runs the groupPreviews example from packages/sqip/README.md with a stubbed
// sqip() that returns a single result (one matching file) or an array.
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { groupPreviews } from '../../src/sqip.js'

const readme = readFileSync(
  path.resolve(import.meta.dirname, '../../README.md'),
  'utf8'
)
const section = readme.slice(readme.indexOf('## Many previews on one page'))
const [code, perCard] = [...section.matchAll(/```js\n([\s\S]*?)```/g)].map(
  (m) => m[1]
)

const result = (name: string, fill: string) => ({
  content: Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="${fill}"/></svg>`
  ),
  metadata: {
    filename: name,
    width: 300,
    height: 200,
    mimeType: 'image/svg+xml'
  }
})

// SAFETY: the README snippet is trusted repository content; the import line is replaced by parameters
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
  ...args: string[]
) => (...a: unknown[]) => Promise<string>
const run = (sqip: () => Promise<unknown>) =>
  new AsyncFunction(
    'sqip',
    'groupPreviews',
    code.replace(/^import .*$/m, '') + '\nreturn html'
  )(sqip, groupPreviews)

describe('README groupPreviews example', () => {
  test('works when the glob matches one image (single result)', async () => {
    const html = await run(async () => result('beach', '#48a'))
    expect(html).toContain('<style>.sqip{')
    expect(html).toContain(
      '<div class="sqip sqip-0" style="aspect-ratio:300/200">'
    )
    expect(html).toContain('src="images/beach.jpg"')
  })

  test('works when the glob matches several images (array)', async () => {
    const html = await run(async () => [
      result('a', '#48a'),
      result('b', '#fb4')
    ])
    expect(html).toContain('class="sqip sqip-0"')
    expect(html).toContain('class="sqip sqip-1"')
    expect(html.match(/<img /g)).toHaveLength(2)
  })

  test('per-card example: distinct indices prevent rule overrides', () => {
    const card = (r: ReturnType<typeof result>, cardIndex: number) =>
      new Function(
        'result',
        'cardIndex',
        'groupPreviews',
        perCard + '\nreturn renderCard(result, cardIndex)'
      )(r, cardIndex, groupPreviews) as string
    const a = card(result('a', '#48a'), 0)
    const b = card(result('b', '#fb4'), 1)
    const selectors = (html: string) =>
      [...html.matchAll(/\.(card-[\d-]+)\{background-image:/g)].map((m) => m[1])
    expect(a).toMatch(/^<style>\.card-0\{/)
    expect(b).toMatch(/^<style>\.card-1\{/)
    expect(a).toContain('<div class="card-0 card-0-0"')
    expect(b).toContain('<div class="card-1 card-1-0"')
    expect(selectors(a)).toEqual(['card-0-0'])
    expect(selectors(b)).toEqual(['card-1-0'])
    expect(selectors(a + b)).toEqual(['card-0-0', 'card-1-0'])
    expect(card(result('a2', '#48a'), 0)).toBe(a)
  })
})
