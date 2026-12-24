// Strategies that call the real built packages (run `npm run build` first).
// sqip-plugin-svgo's `colorLevels` is measured at its real chain position via
// the `*-q16` generators (see config.ts), not as a strategy.
import { groupPreviews } from 'sqip'

import { dataUriToSvg } from '../svg-tools.ts'
import type { Preview, Strategy } from '../types.ts'

/** What a sqip result looks like to groupPreviews: SVG markup, or raster content with its mime type. */
const asResult = (p: Preview) =>
  p.raster
    ? {
        content: Buffer.from(p.raster.base64, 'base64'),
        metadata: { mimeType: p.raster.mimeType }
      }
    : { content: Buffer.from(p.svg), metadata: { mimeType: 'image/svg+xml' } }

/** Payload of class `cls` in the generated stylesheet. */
export function cssPayload(css: string, cls: string): string {
  const m = new RegExp(
    `\\.${cls}\\{background-image:url\\("([^"]*)"\\)\\}`
  ).exec(css)
  if (!m) throw new Error(`No rule for .${cls}`)
  return m[1]
}

const grouped = (name: string, hashClassNames: boolean): Strategy => ({
  name,
  render: (previews) => {
    const { css, classFor } = groupPreviews(previews.map(asResult), {
      hashClassNames
    })
    const classes = previews.map((_, i) => classFor(i))
    return {
      head: `<style>${css}</style>`,
      perPreview: classes.map((c) => `<div class="${c}"></div>`),
      // visual diff input: the payload decoded from the generated CSS, not the source SVG
      standalone: previews.map((p, i) =>
        dataUriToSvg(
          cssPayload(css, classes[i].split(' ')[1]),
          p.width,
          p.height
        )
      )
    }
  }
})

/** Shipped default: short index class names (`sqip-0`), for one call per page. */
export const groupPreviewsStrategy = grouped('group-previews', false)
/** The `hashClassNames: true` option: abbreviated hashes can collide across calls. */
export const groupPreviewsHashedStrategy = grouped(
  'group-previews-hashed',
  true
)
