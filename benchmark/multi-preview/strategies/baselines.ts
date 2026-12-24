import svgToMiniDataURI from 'mini-svg-data-uri'
import { optimize } from 'svgo'

import { addXmlns, dataUriToSvg, memo, SVGO_PRECISION } from '../svg-tools.ts'
import type { Preview, Strategy } from '../types.ts'

const img = (p: Preview, src: string) =>
  `<img src="${src}" width="${p.width}" height="${p.height}" alt="">`

/** `<img>` per preview; the visual diff decodes the data URI that is actually in the page. */
function dataUriImg(name: string, toUri: (p: Preview) => string): Strategy {
  return {
    name,
    render: (previews) => {
      const uris = previews.map(toUri)
      return {
        perPreview: previews.map((p, i) => img(p, uris[i])),
        standalone: previews.map((p, i) =>
          dataUriToSvg(uris[i], p.width, p.height)
        )
      }
    }
  }
}

export const base64Img = dataUriImg(
  'base64-img',
  (p) => `data:image/svg+xml;base64,${Buffer.from(p.svg).toString('base64')}`
)

/** Raster generator output (blurhash JPEG) as it is: `<img src="data:image/jpeg;base64,…">`, no SVG wrapper. */
export const nativeImg: Strategy = {
  ...dataUriImg(
    'native-img',
    (p) => `data:${p.raster?.mimeType};base64,${p.raster?.base64}`
  ),
  applies: (previews) => previews.every((p) => p.raster)
}

// mini-svg-data-uri output is single-quote safe; the attribute uses double quotes
export const miniUriImg = dataUriImg('mini-uri-img', (p) =>
  svgToMiniDataURI(p.svg)
)

/** svgo-optimised SVG inlined in the DOM; ids prefixed per preview so the document stays valid. */
export const inlineSvgMarkup = memo(
  (svg: string, index: number): string =>
    optimize(svg, {
      multipass: true,
      floatPrecision: SVGO_PRECISION,
      plugins: [
        'preset-default',
        'removeXMLNS',
        { name: 'prefixIds', params: { prefix: `p${index}`, delim: '' } }
      ]
    }).data
)

export const inlineSvg: Strategy = {
  name: 'inline-svg',
  render: (previews) => {
    const perPreview = previews.map((p, i) => inlineSvgMarkup(p.svg, i))
    return { perPreview, standalone: perPreview.map(addXmlns) }
  }
}
