import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

const ORIGINALS = path.resolve(
  import.meta.dirname,
  '../../demo/public/original'
)

// 3×3 grid of 60 % windows; offsets as fractions of the image size.
const CROPS = [0, 0.2, 0.4].flatMap((top) =>
  [0, 0.2, 0.4].map((left) => ({ left, top }))
)
const CROP_SIZE = 0.6

export interface Source {
  id: string
  load(): Promise<Buffer>
}

/** The demo originals first, then deterministic crops (variant-major) until `count` sources. */
export async function corpus(count: number): Promise<Source[]> {
  const files = (await readdir(ORIGINALS))
    .filter((f) => f.endsWith('.jpg'))
    .sort()
  const sources: Source[] = files.map((f) => ({
    id: path.parse(f).name,
    load: () => readFile(path.join(ORIGINALS, f))
  }))
  for (let k = 0; sources.length < count; k++) {
    const variant = Math.floor(k / files.length)
    if (variant >= CROPS.length)
      throw new Error(
        `Corpus limited to ${files.length * (CROPS.length + 1)} images`
      )
    const file = files[k % files.length]
    const { left, top } = CROPS[variant]
    sources.push({
      id: `${path.parse(file).name}@c${variant}`,
      load: async () => {
        const input = path.join(ORIGINALS, file)
        // rotate() applies EXIF orientation so crops match what browsers show
        const img = sharp(input).rotate()
        const { width, height } = await sharp(
          await img.clone().toBuffer()
        ).metadata()
        return img
          .extract({
            left: Math.round(width * left),
            top: Math.round(height * top),
            width: Math.round(width * CROP_SIZE),
            height: Math.round(height * CROP_SIZE)
          })
          .jpeg({ quality: 90 })
          .toBuffer()
      }
    })
  }
  return sources.slice(0, count)
}
