import { SqipImageMetadata, SqipPlugin } from 'sqip'
import svgToMiniDataURI from 'mini-svg-data-uri'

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
    // sqip-plugin-svgo prefixes ids per image for SVGs inlined on one page. A
    // data uri is a document of its own, and equal ids compress better.
    const svg = imageBuffer.toString().replace(/\bs[0-9a-f]{6}__/g, '')
    metadata.dataURI = svgToMiniDataURI(svg)
    metadata.dataURIBase64 = this.encodeBase64(Buffer.from(svg))
    return imageBuffer
  }
}
