import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { arch, cpus, loadavg, release, platform } from 'node:os'
import { basename, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { variants } from '../src/data/variants.js'
import dataset from '../generated/dataset.json' with { type: 'json' }
import { runBlurTestBase, runDerivedVariant, runVariant } from './run-variant.js'
import { preflightBenchmarkSources } from './variant-inputs.js'

const app = fileURLToPath(new URL('../', import.meta.url))
const root = resolve(app, '..')
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
const smoke = process.argv[2] === '--smoke'
assert(process.argv.length === (smoke ? 3 : 2), 'Usage: benchmark.ts [--smoke]')
const repetitions = smoke ? 1 : 3
const inputs = smoke ? dataset.filter(i => i.originalPath === 'beach.jpg') : dataset
assert.equal(inputs.length, smoke ? 1 : 8)
assert.equal(variants.length, 33)
const selected = smoke
  ? variants.filter(v => ['thumbnail', 'sqip-default', 'sqip-pixels', 'sqip-triangle', 'lqip-modern-webp'].includes(v.name) || v.deriveFrom)
  : variants

await preflightBenchmarkSources(inputs.map(image => image.originalPath), selected).catch((error: Error) => {
  console.error(error.message)
  process.exit(1)
})

const provenance = {
  revision: git('rev-parse', 'HEAD'),
  startedAt: new Date().toISOString(),
  node: process.version,
  platform: `${platform()} ${release()} ${arch()}`,
  cpu: cpus()[0].model,
  logicalCpus: cpus().length,
  sharp: sharp.versions.sharp,
  libvips: sharp.versions.vips,
  loadBefore: loadavg(),
  loadAfter: [] as number[],
  repetitions,
  compression: 'Node zlib gzip and Brotli defaults',
}

const median = (values: number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

// Read published bytes, not historical size metadata or non-deterministic new samples.
async function readAsset(file: string) {
  assert.equal(file, basename(file))
  return readFile(resolve(app, 'public/processed', file))
}

type Result = {
  variant: string
  file: string
  sizes: { raw: number; gzip: number; brotli: number }
  samplesMs: number[]
  medianMs: number
}
const images: { input: string; reference: string; results: Result[] }[] = []
let mismatches = 0
for (const image of inputs) {
  const input = resolve(root, 'demo/public/original', image.originalPath)
  await readAsset(image.referenceImage)
  const results: Result[] = []
  for (const variant of selected) {
    const asset = image.results.find(result => result.variantName === variant.name)
    assert(asset && asset.resultFileType === variant.resultFileType, `${image.originalPath}: ${variant.name}`)
    const bytes = await readAsset(asset.fileName)
    const expectedFormat = variant.resultFileType === 'jpg' ? 'jpeg' : variant.resultFileType
    assert.equal((await sharp(bytes).metadata()).format, expectedFormat, asset.fileName)
    const sizes = {
      raw: bytes.length,
      gzip: gzipSync(bytes).length,
      brotli: brotliCompressSync(bytes).length,
    }
    if (sizes.raw !== asset.sizes.originalBytes || sizes.gzip !== asset.sizes.gzipBytes || sizes.brotli !== asset.sizes.brotliBytes) mismatches++
    results.push({ variant: variant.name, file: asset.fileName, sizes, samplesMs: [], medianMs: 0 })
  }
  for (let rep = 0; rep < repetitions; rep++) {
    // Rotate order; build a shared base outside the derived-only timing window.
    console.log(`${image.originalPath}: repetition ${rep + 1}/${repetitions}`)
    const base = await runBlurTestBase(input)
    for (let offset = 0; offset < selected.length; offset++) {
      const index = (offset + Math.floor(rep * selected.length / repetitions)) % selected.length
      const variant = selected[index]
      assert(!variant.deriveFrom || variant.deriveFrom === 'blur-test-base')
      const start = performance.now()
      const output = variant.deriveFrom
        ? await runDerivedVariant(variant, base.svg, base.metadata)
        : await runVariant(variant, input)
      const elapsed = performance.now() - start
      assert(output.length > 0, `${image.originalPath}: ${variant.name} returned empty output`)
      results[index].samplesMs.push(elapsed)
      if (smoke) console.log(`  ${variant.name}: ${elapsed.toFixed(2)} ms`)
    }
  }
  for (const result of results) result.medianMs = median(result.samplesMs)
  images.push({ input: image.originalPath, reference: image.referenceImage, results })
  console.log(`${image.originalPath}: ${results.length} variants × ${repetitions}`)
}
provenance.loadAfter = loadavg()
const rows = selected.map((variant, index) => {
  const results = images.map(image => image.results[index])
  return {
    variant: variant.name,
    medianMs: median(results.map(result => result.medianMs)),
    raw: median(results.map(result => result.sizes.raw)),
    gzip: median(results.map(result => result.sizes.gzip)),
    brotli: median(results.map(result => result.sizes.brotli)),
  }
})
console.log(`Verified ${images.length * rows.length} served outputs; ${mismatches} differ from historical size metadata`)
if (!smoke) await writeFile(resolve(app, 'generated/benchmark.json'), JSON.stringify({ provenance, rows, images }, null, 2) + '\n')
