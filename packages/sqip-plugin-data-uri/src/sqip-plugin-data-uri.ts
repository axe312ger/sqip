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
    metadata.type = 'svg'
    metadata.mimeType = 'image/svg+xml'
    metadata.dataURI = svgToMiniDataURI(imageBuffer.toString())
    metadata.dataURIBase64 = this.encodeBase64(imageBuffer)
    return imageBuffer
  }
}
