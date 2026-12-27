// Run from the repo with `node demo-app/scripts/generate-loading-optimized.mjs`
// after generate-loading.mjs. Stored, so that building the demo needs no built packages.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { sqip } from 'sqip'

const app = new URL('../', import.meta.url)
const source = await readFile(new URL('generated/loading.json', app), 'utf8')
const data = JSON.parse(source)
// Lets the tests notice when loading.json changed and this file did not.
const sourceSha256 = createHash('sha256').update(source).digest('hex')

// The default chain with 6 instead of 8 shapes
const plugins = [
  { name: 'shapes', options: { numberOfShapes: 6 } },
  'blur',
  { name: 'svgo', options: { colorLevels: 16 } },
  'data-uri',
]
async function previews(entries, dir) {
  const uris = []
  for (const { name } of entries) {
    const { metadata } = await sqip({ input: fileURLToPath(new URL(dir + name, app)), plugins, silent: true })
    uris.push(metadata.dataURI)
  }
  return uris
}
await writeFile(
  new URL('generated/loading-optimized.json', app),
  JSON.stringify({
    sourceSha256,
    photos: await previews(data.photos, '../demo/public/original/'),
    crops: await previews(data.crops, 'public/loading-crops/'),
  }) + '\n'
)
