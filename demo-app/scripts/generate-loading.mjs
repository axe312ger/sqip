// Run from the repo with `node demo-app/scripts/generate-loading.mjs` after the package build.
// Crop geometry is fixed; the default primitive binary can vary its preview between runs.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { sqip } from 'sqip'

const app = fileURLToPath(new URL('../', import.meta.url))
const original = resolve(app, '../demo/public/original')
const horse = join(app, 'shapes/osi-solid.svg')
const assets = join(app, 'public/loading-crops')
const output = join(app, 'generated/loading.json')
const files = await readdir(original)
const names = files.filter((name) => /\.jpg$/i.test(name) && !/logo/i.test(name)).sort()
if (names.length !== 11) throw new Error(`Expected 11 photos, found ${names.length}`)

async function previews(input, index) {
  // No plugin or width overrides: this is the package's default chain.
  const defaults = await sqip({ input })
  const plugins = [
    'shapes',
    ...(index % 2 ? [{ name: 'shape-transform', options: { shape: horse } }] : []),
    'svgo',
    'data-uri',
  ]
  const shapes = await sqip({ input, plugins })
  return [defaults, shapes].map((result) => {
    const { metadata } = Array.isArray(result) ? result[0] : result
    if (!metadata.dataURI) throw new Error(`Missing SVG data URI for ${input}`)
    return metadata.dataURI
  })
}

await mkdir(assets, { recursive: true })
await mkdir(dirname(output), { recursive: true })
const photos = []
const crops = []
for (const [index, name] of names.entries()) {
  const input = join(original, name)
  const { autoOrient: { width, height } } = await sharp(input).metadata()
  photos.push({ name, width, height, previews: await previews(input, index) })
  console.log(`Photo ${index + 1}/${names.length}: ${name}`)
}

// Move a 3:2 crop over a 3 × 4 lattice. Each source contributes at most ten cells.
for (let index = 0; index < 100; index++) {
  const photo = photos[index % photos.length]
  const cell = Math.floor(index / photos.length)
  const height = Math.floor(Math.min(photo.height, photo.width / 1.5) * 0.62)
  const width = Math.floor(height * 1.5)
  const left = Math.round(((cell % 3) / 2) * (photo.width - width))
  const top = Math.round((Math.floor(cell / 3) / 3) * (photo.height - height))
  const name = `crop-${String(index + 1).padStart(3, '0')}.webp`
  const input = join(assets, name)
  await sharp(join(original, photo.name)).autoOrient().extract({ left, top, width, height })
    .resize(480, 320, { fit: 'fill' }).webp({ quality: 76 }).toFile(input)
  // Feed SQIP the exact encoded asset shipped to the browser, not the source JPEG.
  const sha256 = createHash('sha256').update(await readFile(input)).digest('hex')
  crops.push({ name, original: photo.name, width: 480, height: 320, sha256, previews: await previews(input, index) })
  if ((index + 1) % 10 === 0) console.log(`Crops ${index + 1}/100`)
}
await writeFile(output, `${JSON.stringify({ photos, crops })}\n`)
