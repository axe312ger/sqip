import { existsSync } from 'fs'
import os from 'os'
import path from 'path'
import { deflateSync } from 'zlib'
import { describe, expect, test } from 'vitest'
import { mockedMetadata } from 'sqip'
import sharp from 'sharp'

import TrianglePlugin from '../../src/sqip-plugin-triangle'

const binary = path.resolve(
  __dirname,
  '..',
  '..',
  'triangle-binaries',
  `triangle-${os.platform()}-${os.arch()}${os.platform() === 'win32' ? '.exe' : ''}`
)

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data])
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}
// 64x64 RGB gradient PNG
const makePng = () => {
  const w = 64
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(w, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw = Buffer.alloc((w * 3 + 1) * w)
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = y * (w * 3 + 1) + 1 + x * 3
      raw[i] = x * 4
      raw[i + 1] = y * 4
      raw[i + 2] = (x + y) * 2
    }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

describe.skipIf(!existsSync(binary))('real triangle binary', () => {
  const plugin = () =>
    new TrianglePlugin({
      pluginOptions: { bg: '#ffffff' },
      sqipConfig: { input: 'x', output: 'x' }
    } as never)

  test('produces an svg from a png', async () => {
    const metadata = { ...mockedMetadata, type: 'pic', mimeType: 'image/png' }
    const out = await plugin().apply(makePng(), metadata as never)
    expect(out.toString()).toMatch(/<svg/)
    expect(out.toString()).toMatch(/<path/)
  }, 60_000)

  test('produces an svg from a webp', async () => {
    const webp = await sharp(makePng()).webp().toBuffer()
    const metadata = { ...mockedMetadata, type: 'webp', mimeType: 'image/webp' }
    const out = await plugin().apply(webp, metadata as never)
    expect(out.toString()).toMatch(/<path/)
  }, 60_000)

  test('rejects an empty input with a clear error', async () => {
    const metadata = { ...mockedMetadata, type: 'pic', mimeType: 'image/png' }
    await expect(
      plugin().apply(Buffer.alloc(0), metadata as never)
    ).rejects.toThrow(/could not decode the input image/)
  }, 60_000)
})
