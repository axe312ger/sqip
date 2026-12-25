// Download the Unsplash photos (pinned URLs, sha256-checked) into .cache/ and
// write the committed ~1200 px WebP copies of all photos.
//   node benchmark/sqip-vs-lqip/download.ts          download, verify, write copies
//   node benchmark/sqip-vs-lqip/download.ts --pin    record sha256 of new downloads in photos.json
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import {
  CACHE_DIR,
  PHOTO_DIR,
  PHOTO_WIDTH,
  PHOTOS,
  photoPath,
  ROOT
} from './photos.ts'

const pin = process.argv.includes('--pin')
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')

await mkdir(CACHE_DIR, { recursive: true })
await mkdir(PHOTO_DIR, { recursive: true })

let failed = 0
for (const p of PHOTOS) {
  let input: Buffer
  if (p.origin === 'demo') {
    input = await readFile(path.join(ROOT, p.file as string))
    if (p.sha256 !== sha(input)) {
      console.error(`${p.id}: sha256 does not match photos.json`)
      failed++
      continue
    }
  } else {
    const cached = path.join(CACHE_DIR, `${p.id}.jpg`)
    input = await readFile(cached).catch(async () => {
      const res = await fetch(p.download as string)
      if (!res.ok) throw new Error(`${p.id}: HTTP ${res.status}`)
      const b = Buffer.from(await res.arrayBuffer())
      await writeFile(cached, b)
      return b
    })
    const hash = sha(input)
    if (!p.sha256 && pin) p.sha256 = hash
    else if (p.sha256 !== hash) {
      console.error(`${p.id}: sha256 ${hash} does not match ${p.sha256}`)
      failed++
      continue
    }
  }
  await sharp(input)
    .rotate()
    .resize(PHOTO_WIDTH, PHOTO_WIDTH, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72 })
    .toFile(photoPath(p.id))
  console.log(`ok ${p.id}`)
}
if (pin)
  await writeFile(
    path.join(import.meta.dirname, 'photos.json'),
    JSON.stringify(PHOTOS, null, 2) + '\n'
  )
if (failed) {
  console.error(`${failed} checksum mismatch(es)`)
  process.exit(1)
}
