// --shapes N: primitive.numberOfPrimitives and shapes.numberOfShapes are N
// (backgrounds extra). Triangle caps vertices via pts ≈ (N - 2) / 2:
// with four canvas corners, an interior point adds two faces. Pixels picks
// the closest grid size for the input aspect ratio before transparent cells
// drop out. Potrace has no comparable shape budget, so uses its defaults.
import { existsSync } from 'node:fs'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, join, relative } from 'node:path'
import { performance } from 'node:perf_hooks'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { rasterize, rmse, ssim, svgMetrics } from './metrics.ts'

const root = join(import.meta.dirname, '..', '..')
const imageDirectories = ['demo/public/original', '__tests__/fixtures']
const smokeImages = [
  'demo/public/original/beach.jpg',
  '__tests__/fixtures/transparent-background.png'
]
const generatorNames = ['primitive', 'triangle', 'pixels', 'potrace', 'shapes']

function positiveInteger(value, flag) {
  const number = Number(value)
  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error(`${flag} must be a positive integer`)
  }
  return number
}

function pixelsForBudget(n, width, height) {
  const longerSide = Math.max(width, height)
  const cells = (pixels) => {
    const size = Math.ceil(longerSide / pixels)
    return Math.ceil(width / size) * Math.ceil(height / size)
  }
  for (let pixels = 2; pixels <= longerSide; pixels++) {
    const count = cells(pixels)
    if (count < n) continue
    if (n - cells(pixels - 1) <= count - n) return pixels - 1
    return pixels
  }
  return n === 1 ? 1 : longerSide
}

function dimensions(width, height, longerSide) {
  const scale = longerSide / Math.max(width, height)
  return [
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale))
  ]
}

const mean = (values) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

function summarize(samples) {
  const average = (key) => mean(samples.map((sample) => sample[key]))
  return {
    ssim: average('ssim'),
    rmse: average('rmse'),
    ms: median(samples.map((sample) => sample.ms)),
    rawBytes: average('rawBytes'),
    gzipBytes: average('gzipBytes'),
    elements: average('elements')
  }
}

function table(rows) {
  return [
    '| Generator | Mean SSIM | Mean RMSE | Median ms | Mean raw bytes | Mean gzip bytes | Mean elements |',
    '|---|---:|---:|---:|---:|---:|---:|',
    ...rows.map(
      ({ generator, ssim, rmse, ms, rawBytes, gzipBytes, elements }) =>
        `| ${generator} | ${ssim.toFixed(4)} | ${rmse.toFixed(2)} | ${ms.toFixed(2)} | ${rawBytes.toFixed(1)} | ${gzipBytes.toFixed(1)} | ${elements.toFixed(1)} |`
    )
  ].join('\n')
}

async function imagesForRun(smoke, filter) {
  const paths = []
  for (const dir of imageDirectories) {
    for (const entry of (await readdir(join(root, dir))).sort()) {
      if (/\.(jpe?g|png|webp|gif|tiff?|avif)$/i.test(entry))
        paths.push(`${dir}/${entry}`)
    }
  }
  const tokens = filter?.split(',').map((token) => token.trim())
  const matched = tokens
    ? paths.filter((path) =>
        tokens.some((token) =>
          [path, basename(path), basename(path, extname(path))].includes(token)
        )
      )
    : smoke
      ? smokeImages
      : paths
  return smoke ? matched.slice(0, 2) : matched
}

function builtEntry(pkg) {
  return join(root, 'packages', pkg, 'dist', `${pkg}.js`)
}

function builtGenerators(filter) {
  const requested =
    filter?.split(',').map((name) => name.trim()) ?? generatorNames
  const generators = []
  for (const name of new Set(requested)) {
    if (!generatorNames.includes(name))
      throw new Error(`Unknown generator: ${name}`)
    const entry = builtEntry(`sqip-plugin-${name}`)
    if (name === 'shapes' && !existsSync(entry)) {
      console.error(
        'Skipping shapes: no built shapes plugin (run npm run build when available).'
      )
    } else {
      generators.push(name)
    }
  }
  for (const entry of [
    builtEntry('sqip'),
    ...generators.map((name) => builtEntry(`sqip-plugin-${name}`))
  ]) {
    if (!existsSync(entry)) {
      throw new Error(
        `Missing ${relative(root, entry)}. Run npm run build first.`
      )
    }
  }
  return generators
}

async function main() {
  const { values } = parseArgs({
    options: {
      shapes: { type: 'string', default: '8' },
      reps: { type: 'string', default: '3' },
      json: { type: 'string' },
      smoke: { type: 'boolean' },
      images: { type: 'string' },
      generators: { type: 'string' },
      'shapes-quality': { type: 'string' }
    }
  })
  const n = positiveInteger(values.shapes, '--shapes')
  const requestedReps = positiveInteger(values.reps, '--reps')
  const reps = values.smoke ? 1 : requestedReps
  const generators = builtGenerators(values.generators)
  if (!generators.length) return
  const { sqip } = await import('sqip')
  const images = await imagesForRun(values.smoke, values.images)
  if (!images.length) throw new Error('No benchmark images matched --images')
  const results = []
  for (const image of images) {
    const input = await readFile(join(root, image))
    const { width, height } = (await sharp(input).metadata()).autoOrient
    const [targetWidth, targetHeight] = dimensions(width, height, 128)
    const [inputWidth] = dimensions(width, height, 300)
    const inputHeight = Math.max(1, Math.round((inputWidth * height) / width))
    const original = await rasterize(input, targetWidth, targetHeight)
    const options = {
      primitive: { numberOfPrimitives: n },
      triangle: { pts: Math.max(1, Math.round((n - 2) / 2)) },
      pixels: { pixels: pixelsForBudget(n, inputWidth, inputHeight) },
      potrace: {},
      shapes: {
        numberOfShapes: n,
        ...(values['shapes-quality'] && { quality: values['shapes-quality'] })
      }
    }
    const samples = Object.fromEntries(generators.map((name) => [name, []]))
    for (let rep = 0; rep < reps; rep++) {
      for (let i = 0; i < generators.length; i++) {
        const name = generators[(rep + i) % generators.length]
        try {
          const start = performance.now()
          const { content } = await sqip({
            input,
            outputFileName: 'benchmark',
            width: inputWidth,
            plugins: [{ name, options: options[name] }]
          })
          const ms = performance.now() - start
          const output = await rasterize(content, targetWidth, targetHeight)
          samples[name].push({
            ms,
            ...svgMetrics(content),
            rmse: rmse(original, output),
            ssim: ssim(original, output, targetWidth, targetHeight)
          })
        } catch (error) {
          throw new Error(
            `${image}, ${name}, repetition ${rep + 1}: ${error.message}`
          )
        }
      }
    }
    results.push({
      image,
      generators: generators.map((name) => ({
        generator: name,
        options: options[name],
        ...summarize(samples[name]),
        samples: samples[name]
      }))
    })
  }
  const aggregate = generators.map((generator, i) => ({
    generator,
    ...summarize(results.map((result) => result.generators[i]))
  }))
  if (values.json) {
    await writeFile(
      values.json,
      `${JSON.stringify({ shapes: n, reps, images: results, aggregate }, null, 2)}\n`
    )
  }
  const sections = [
    '# SQIP generator benchmark',
    `Budget: ${n} shapes; repetitions: ${reps}; images: ${images.length}.${values['shapes-quality'] ? ` Shapes quality: ${values['shapes-quality']}.` : ''}`,
    ...results.map(
      ({ image, generators }) => `## ${image}\n\n${table(generators)}`
    ),
    `## Aggregate\n\n${table(aggregate)}`
  ]
  console.log(sections.join('\n\n'))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
