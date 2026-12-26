import { SqipImageMetadata, SqipPlugin } from 'sqip'
import svgToMiniDataURI from 'mini-svg-data-uri'

/**
 * Ids like `s1a2b3c__a` keep SVGs apart that are inlined on one page. In a data
 * URI every SVG is a document of its own, so short ids do. They also repeat
 * from preview to preview, which compresses better.
 */
export function shortenIds(svg: string): string {
  // Scripts, styles and animations can refer to ids in more ways
  if (/<(style|script|animate|set)\b/i.test(svg)) return svg
  const ids = new Map<string, string>()
  for (const [, , id] of svg.matchAll(/\sid=(["'])([^"']+)\1/g)) {
    // a to z, then i26, i27, …
    const n = ids.size
    if (!ids.has(id)) ids.set(id, n < 26 ? (n + 10).toString(36) : `i${n}`)
  }
  if (!ids.size) return svg
  const short = (id: string) => ids.get(id) ?? id
  return svg
    .replace(
      /(\sid=)(["'])([^"']+)\2/g,
      (_, name, quote, id) => `${name}${quote}${short(id)}${quote}`
    )
    .replace(
      /(\s(?:xlink:)?href=)(["'])#([^"']+)\2/g,
      (_, name, quote, id) => `${name}${quote}#${short(id)}${quote}`
    )
    .replace(
      /url\((["']?)#([^"')]+)\1\)/g,
      (_, quote, id) => `url(${quote}#${short(id)}${quote})`
    )
}

export default class DataUriPlugin extends SqipPlugin {
  encodeBase64(rawSVGBuffer: Buffer): string {
    const base64 = rawSVGBuffer.toString('base64')
    return `data:image/svg+xml;base64,${base64}`
  }

  apply(imageBuffer: Buffer, metadata: SqipImageMetadata): Buffer {
    // The type is unknown when the input file itself is an SVG
    if (metadata.type !== 'svg' && !imageBuffer.includes('<svg')) {
      throw new Error(
        'The data-uri plugin needs an SVG buffer as input. Check if you run a vector plugin before it.'
      )
    }
    const svg = shortenIds(imageBuffer.toString())
    metadata.dataURI = svgToMiniDataURI(svg)
    metadata.dataURIBase64 = this.encodeBase64(Buffer.from(svg))
    return imageBuffer
  }
}
