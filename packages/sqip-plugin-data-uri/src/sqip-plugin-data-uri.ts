import {
  SqipCliOptionDefinition,
  SqipImageMetadata,
  SqipPlugin,
  SqipPluginOptions
} from 'sqip'
import svgToMiniDataURI from 'mini-svg-data-uri'

export default class DataUriPlugin extends SqipPlugin {
  static get cliOptions(): SqipCliOptionDefinition[] {
    return [
      {
        name: 'encodeQuotes',
        type: Boolean,
        description:
          'Write quotes as %22 in the data URI. Smaller pages with Next.js and other React server rendering, slightly larger ones elsewhere',
        defaultValue: false
      }
    ]
  }

  constructor(options: SqipPluginOptions) {
    super(options)
    this.options = { encodeQuotes: false, ...options.pluginOptions }
  }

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
    const uri = svgToMiniDataURI(svg)
    // React escapes ' in the HTML but not in the copy it sends for hydration, so
    // the two do not compress as one. With a ' in the SVG itself, it has to stay.
    metadata.dataURI =
      this.options.encodeQuotes && !svg.includes("'")
        ? uri.replaceAll("'", '%22')
        : uri
    metadata.dataURIBase64 = this.encodeBase64(Buffer.from(svg))
    return imageBuffer
  }
}
