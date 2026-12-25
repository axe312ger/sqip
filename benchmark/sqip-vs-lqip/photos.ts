// Photo corpus: 11 demo originals + Unsplash photos listed in photos.json.
// Pinned benchmark input = the resized WebP copies in demo-app/public/compare-photos
// (committed); `download.ts` rebuilds them from the sources.
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export const ROOT = path.resolve(import.meta.dirname, '../..')
export const CACHE_DIR = path.join(import.meta.dirname, '.cache')
export const PHOTO_DIR = path.join(ROOT, 'demo-app/public/compare-photos')
/** Longest edge of the committed copies. */
export const PHOTO_WIDTH = 1200

export interface Photo {
  id: string
  origin: 'demo' | 'unsplash'
  subject: string
  licence: string
  /** demo: repo-relative path of the original. */
  file?: string
  unsplashId?: string
  description?: string
  photographer?: string | null
  photographerUrl?: string
  /** Photo page; null when unknown (see provenance). */
  page?: string | null
  /** demo: where the file comes from, and what is unknown. */
  provenance?: string
  /** unsplash: pinned resized download URL. */
  download?: string
  /** sha256 of the downloaded file (unsplash) or of the original in the repository (demo). */
  sha256?: string
}

export const PHOTOS: Photo[] = JSON.parse(
  await readFile(path.join(import.meta.dirname, 'photos.json'), 'utf8')
)

export const photoPath = (id: string) => path.join(PHOTO_DIR, `${id}.webp`)
export const photoUrl = (id: string) => `/compare-photos/${id}.webp`
