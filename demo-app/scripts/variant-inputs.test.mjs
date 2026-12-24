import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { variants } from '../src/data/variants.ts'
import { preflightBenchmarkSources, resolveVariantPlugins } from './variant-inputs.ts'

test('demo custom shape resolves to the same tracked fixture regardless of launch directory', async () => {
  const variant = variants.find(v => v.name === 'sqip-shapes-custom')
  assert(variant)
  const config = variant.sqipConfig
  const [plugin] = resolveVariantPlugins(config)
  assert.equal(plugin.options.path, fileURLToPath(new URL('../shapes/osi-solid.svg', import.meta.url)))
  assert.match(await readFile(plugin.options.path, 'utf8'), /<svg\b/)
  assert.equal(config.plugins[0].options.path, './shapes/osi-solid.svg')
})

test('benchmark preflight reports missing later originals, ignored logo and custom shape before sampling', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'sqip-benchmark-inputs-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const logo = 'hashbite-consent-manager-logo.png'
  const shape = join(dir, 'missing.svg')
  const originals = ['beach.jpg', 'later.jpg', logo]
  const selected = [{ sqipConfig: { plugins: [{ name: 'shapes', options: { shape: 'custom', path: shape } }] } }]
  await writeFile(join(dir, originals[0]), 'present')
  await assert.rejects(preflightBenchmarkSources(originals, selected, dir), error => {
    assert.match(error.message, /Benchmark preflight failed before sampling/)
    assert.match(error.message, /later\.jpg: missing/)
    assert.match(error.message, /hashbite-consent-manager-logo\.png: missing.*Place the original PNG here.*git-ignored/)
    assert.match(error.message, /missing\.svg: missing.*Restore the configured custom shape/)
    assert.doesNotMatch(error.message, /beach\.jpg/)
    return true
  })
  for (const file of [...originals.slice(1).map(name => join(dir, name)), shape]) {
    await writeFile(file, 'present')
  }
  await preflightBenchmarkSources(originals, selected, dir)
})
