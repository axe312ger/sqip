// Previews as CSS backgrounds: inline style attribute, or one <style> block with a class per preview.
import svgToMiniDataURI from 'mini-svg-data-uri'

import { dataUriToSvg, memo } from '../svg-tools.ts'
import type { Strategy } from '../types.ts'
import { rewrite } from './inline.ts'
import { LEVELS, quantizeColors } from './transforms.ts'

const SIZE = '.sq-bg{background-size:100% 100%}'

export const cssBgBase64: Strategy = {
  name: 'css-bg-b64',
  // base64 needs no quoting inside the style attribute
  render: (previews) => ({
    head: `<style>${SIZE}</style>`,
    perPreview: previews.map(
      (p) =>
        `<div class="sq-bg" style="background-image:url(data:image/svg+xml;base64,${Buffer.from(p.svg).toString('base64')})"></div>`
    ),
    standalone: previews.map((p) => p.svg) // base64 round-trips exactly
  })
}

function cssClass(name: string, prepare: (svg: string) => string): Strategy {
  // all previews move into one <style> in <head>: close together even in the spread layout.
  // mini-svg-data-uri uses single quotes and %-escapes '<', so url("…") is safe inside <style>.
  return {
    name,
    render: (previews) => {
      const uris = previews.map((p) => svgToMiniDataURI(prepare(p.svg)))
      return {
        head: `<style>${SIZE}${uris.map((uri, i) => `.sq${i}{background-image:url("${uri}")}`).join('\n')}</style>`,
        perPreview: previews.map((_, i) => `<div class="sq-bg sq${i}"></div>`),
        standalone: previews.map((p, i) =>
          dataUriToSvg(uris[i], p.width, p.height)
        )
      }
    }
  }
}

export const cssClassMini = cssClass('css-class-mini', (svg) => svg)
/** css-class-mini on colour-quantised (#rgb) previews: grouping plus the cheapest near-lossless rewrite. */
export const cssClassMiniQ16 = cssClass(
  'css-class-mini-q16',
  memo((svg: string) =>
    rewrite(svg, null, { transforms: [quantizeColors(LEVELS[16])] })
  )
)
