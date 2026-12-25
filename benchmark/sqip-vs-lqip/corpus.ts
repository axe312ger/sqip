// Pinned placeholder corpus: same snapshot format as multi-preview, own directory.
import path from 'node:path'

import { toPreview } from '../multi-preview/preview.ts'
import { readSnapshot } from '../multi-preview/snapshot.ts'
import type { Preview } from '../multi-preview/types.ts'
import {
  FAMILIES,
  LQIP_FORMATS,
  LQIP_WIDTHS,
  lqipName,
  PREVIEW_WIDTH
} from './config.ts'

export const CORPUS_DIR = path.join(import.meta.dirname, 'corpus')

export const previewHeight = (w = 1, h = 1) =>
  Math.round((PREVIEW_WIDTH * h) / w)

export type Kind = 'lqip' | 'blurhash' | 'svg'

export interface Method {
  name: string
  label: string
  /** LQIP, blurhash, or the SQIP variant: A blurred, B unblurred style. */
  group: 'LQIP' | 'blurhash' | 'A' | 'B'
  kind: Kind
  /** In photos.json order; blurhash previews carry the hash string as `svg` (not SVG). */
  previews: Preview[]
}

export const METHOD_NAMES: string[] = [
  ...LQIP_WIDTHS.flatMap((w) => LQIP_FORMATS.map((f) => lqipName(w, f))),
  'blurhash',
  ...FAMILIES.flatMap((f) => f.stages.map((s) => s.generator))
]

const groupOf = (name: string): Method['group'] => {
  if (name.startsWith('lqip-')) return 'LQIP'
  if (name === 'blurhash') return 'blurhash'
  for (const f of FAMILIES)
    for (const s of f.stages) if (s.generator === name) return s.variant
  throw new Error(`Unknown method ${name}`)
}

export async function loadMethod(name: string): Promise<Method> {
  const snap = await readSnapshot(name, CORPUS_DIR)
  const group = groupOf(name)
  const kind: Kind =
    group === 'LQIP' ? 'lqip' : group === 'blurhash' ? 'blurhash' : 'svg'
  const previews = snap.previews.map((e) =>
    kind === 'blurhash'
      ? {
          sourceId: e.sourceId,
          svg: Buffer.from(e.content, 'base64').toString('utf8'),
          width: e.width,
          height: e.height
        }
      : toPreview(e.sourceId, e)
  )
  return { name, label: snap.label, group, kind, previews }
}

export const loadMethods = () => Promise.all(METHOD_NAMES.map(loadMethod))
