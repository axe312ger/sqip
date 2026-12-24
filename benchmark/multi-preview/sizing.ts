import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

import type { SizeKey, Sizes } from './types.ts'

export const SIZE_KEYS: SizeKey[] = ['raw', 'gzip6', 'gzip9', 'br5', 'br11']

function brotli(buf: Buffer, quality: number): number {
  return brotliCompressSync(buf, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
      [constants.BROTLI_PARAM_QUALITY]: quality,
      [constants.BROTLI_PARAM_SIZE_HINT]: buf.length
    }
  }).length
}

/** Transfer size of a document: raw, gzip 6/9, brotli 5/11 (text mode). */
export function measure(html: string): Sizes {
  const buf = Buffer.from(html, 'utf8')
  return {
    raw: buf.length,
    gzip6: gzipSync(buf, { level: 6 }).length,
    gzip9: gzipSync(buf, { level: 9 }).length,
    br5: brotli(buf, 5),
    br11: brotli(buf, 11)
  }
}

export function subtract(a: Sizes, b: Sizes): Sizes {
  return {
    raw: a.raw - b.raw,
    gzip6: a.gzip6 - b.gzip6,
    gzip9: a.gzip9 - b.gzip9,
    br5: a.br5 - b.br5,
    br11: a.br11 - b.br11
  }
}
