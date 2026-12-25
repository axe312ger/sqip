// Pinned preview corpus: the generator output the published measurements use.
// primitive/triangle generation is not deterministic, so runs measure this
// checked-in snapshot; `run.ts --regenerate` rebuilds it from sqip.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib'

import { type Cached, toPreview } from './preview.ts'
import type { Preview } from './types.ts'

export const CORPUS_DIR = path.resolve(import.meta.dirname, 'corpus')

export interface SnapshotEntry extends Cached {
  sourceId: string
}

export interface Snapshot {
  generator: string
  label: string
  previews: SnapshotEntry[]
}

/** On disk SVG is stored as text (compresses far better than base64), raster as base64. */
interface StoredEntry {
  sourceId: string
  mimeType: string
  width: number
  height: number
  svg?: string
  base64?: string
}

const SVG = 'image/svg+xml'
const store = (e: SnapshotEntry): StoredEntry => {
  const { content, ...rest } = e
  return e.mimeType === SVG ? { ...rest, svg: Buffer.from(content, 'base64').toString('utf8') } : { ...rest, base64: content }
}
const load = (e: StoredEntry): SnapshotEntry => {
  const { svg, base64, ...rest } = e
  return { ...rest, content: svg !== undefined ? Buffer.from(svg, 'utf8').toString('base64') : (base64 as string) }
}

const file = (generator: string, dir: string) =>
  path.join(dir, `${generator}.json.br`)

/** `dir` lets other benchmarks (sqip-vs-lqip) keep their own pinned corpus in the same format. */
export async function writeSnapshot(
  snapshot: Snapshot,
  dir = CORPUS_DIR
): Promise<void> {
  await mkdir(dir, { recursive: true })
  const json = Buffer.from(JSON.stringify({ ...snapshot, previews: snapshot.previews.map(store) }))
  const br = brotliCompressSync(json, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: json.length
    }
  })
  await writeFile(file(snapshot.generator, dir), br)
}

export async function readSnapshot(
  generator: string,
  dir = CORPUS_DIR
): Promise<Snapshot> {
  let br: Buffer
  try {
    br = await readFile(file(generator, dir))
  } catch {
    throw new Error(
      `No corpus snapshot for ${generator}: run node benchmark/multi-preview/run.ts --regenerate`
    )
  }
  const raw = JSON.parse(brotliDecompressSync(br).toString('utf8')) as Omit<Snapshot, 'previews'> & { previews: StoredEntry[] }
  return { ...raw, previews: raw.previews.map(load) }
}

/** The first `count` previews of a generator's snapshot. */
export async function snapshotPreviews(
  generator: string,
  count: number
): Promise<Preview[]> {
  const { previews } = await readSnapshot(generator)
  if (previews.length < count)
    throw new Error(
      `Snapshot ${generator} has ${previews.length} previews, need ${count}`
    )
  return previews.slice(0, count).map((p) => toPreview(p.sourceId, p))
}
