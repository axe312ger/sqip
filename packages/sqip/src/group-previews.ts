import { createHash } from 'node:crypto'

// Page-level helper: put all previews of a page into one stylesheet.
//
// Grouping keeps the previews next to each other in the HTML, so gzip's 32 KiB
// window sees them together even when the cards are far apart in the page.
// Dependency-free: SVGs are URL-encoded here, losslessly (the payload decodes
// to exactly the input markup).

export interface GroupablePreview {
  content: Buffer | string
  metadata?: {
    mimeType?: unknown
    [key: string]: unknown
  }
}

export interface GroupPreviewsOptions {
  /**
   * CSS class prefix (a valid CSS identifier). Default `sqip`. Do not combine a
   * prefix with the same prefix plus a number (`card` and `card-0`) on one page:
   * their class names overlap.
   */
  prefix?: string
  /**
   * Name each preview's class after a hash of its content (`sqip-1a2b3c4d`)
   * instead of its index (`sqip-0`). Abbreviated hashes can collide across
   * calls with the same prefix. Use a unique `prefix` per call to guarantee
   * separation. Costs about 12 B per distinct preview. Default `false`.
   */
  hashClassNames?: boolean
}

export interface GroupedPreviews {
  /** One stylesheet: a shared rule plus one rule per distinct preview. */
  css: string
  /**
   * Class attribute value for preview `i`, e.g. `sqip sqip-0` (or
   * `sqip sqip-1a2b3c4d` with `hashClassNames`).
   */
  classFor(i: number): string
  /** `classFor(i)` for every input, in input order. */
  classNames: string[]
}

/**
 * URL-encode an SVG for use as `url("…")` in CSS. The markup is kept byte for
 * byte: loading the URL gives back exactly the input. Percent-encoded are:
 * `"` (`'` is kept), `%`, every C0 control and DEL (URL parsing drops tab,
 * LF and CR and strips leading/trailing controls), leading and trailing
 * spaces (stripped by URL parsing), and characters that are unsafe in a URL,
 * a CSS string or a `<style>` element.
 */
export function svgToCssDataURI(svg: string): string {
  let start = 0
  let end = svg.length
  while (svg[start] === ' ') start++
  while (end > start && svg[end - 1] === ' ') end--
  const body = svg
    .slice(start, end)
    .replace(/[%#<>{}|\\^`[\]"\u0000-\u001f\u007f]/g, encodeURIComponent)
  return `data:image/svg+xml,${'%20'.repeat(start)}${body}${'%20'.repeat(svg.length - end)}`
}

const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })

/**
 * SVG bytes as a data URI that loads back to exactly these bytes: valid UTF-8
 * (a BOM is kept) goes through the text encoder; anything else (e.g. an
 * ISO-8859-1 SVG with non-ASCII bytes) is base64-encoded as it is.
 */
function svgBytesToDataURI(bytes: Buffer, edit = (svg: string) => svg): string {
  let text: string
  try {
    text = UTF8.decode(bytes)
  } catch {
    return `data:image/svg+xml;base64,${bytes.toString('base64')}`
  }
  return svgToCssDataURI(edit(text))
}

/** The savings of sqip-plugin-data-uri: no svgo id prefix, `'` needs no encoding. */
function compact(svg: string): string {
  const short = svg.replace(/\bs[0-9a-f]{6}__/g, '')
  // Only swap quotes that can't be anything but attribute delimiters
  return /'|<!|>[^<]*"/.test(short) ? short : short.replaceAll('"', "'")
}

function toDataURI(preview: string | Buffer | GroupablePreview): string {
  if (typeof preview === 'string') return svgToCssDataURI(preview)
  if (Buffer.isBuffer(preview)) return svgBytesToDataURI(preview)
  const { content, metadata } = preview
  const mimeType =
    typeof metadata?.mimeType === 'string' ? metadata.mimeType : 'image/svg+xml'
  if (!/^[\w.+-]+\/[\w.+-]+$/.test(mimeType)) {
    throw new TypeError(`groupPreviews: invalid mime type ${mimeType}`)
  }
  if (mimeType === 'image/svg+xml') {
    // Only what went through sqip-plugin-data-uri, other markup stays as it is
    const edit = typeof metadata?.dataURI === 'string' ? compact : undefined
    return typeof content === 'string'
      ? svgToCssDataURI(edit ? edit(content) : content)
      : svgBytesToDataURI(content, edit)
  }
  if (!Buffer.isBuffer(content)) {
    // a string has no defined bytes for binary formats
    throw new TypeError(`groupPreviews: ${mimeType} content must be a Buffer`)
  }
  return `data:${mimeType};base64,${content.toString('base64')}`
}

/**
 * Turn the previews of one page into a single stylesheet with one class per
 * distinct preview (identical previews share a class). Put `css` into one
 * `<style>` (or an external .css file) and `classFor(i)` on an element that
 * reserves the preview's box, e.g. the wrapper of the real `<img>`.
 * By default, class names are `<prefix>-<index of the distinct preview>` and
 * the indices restart in each call. Use a unique `prefix` per call for
 * guaranteed separation; optional abbreviated hashes can collide across calls.
 */
export function groupPreviews(
  previews: Array<string | Buffer | GroupablePreview>,
  opts: GroupPreviewsOptions = {}
): GroupedPreviews {
  const prefix = opts.prefix ?? 'sqip'
  if (!/^[a-zA-Z_][\w-]*$/.test(prefix)) {
    throw new Error(`Invalid CSS class prefix: ${prefix}`)
  }
  const nameByURI = new Map<string, string>()
  const usedNames = new Set<string>()
  const classNames = previews.map((preview) => {
    // a quote, backslash or newline would end the CSS string, '<' could close <style>
    const uri = toDataURI(preview).replace(/["\\\n\r<]/g, encodeURIComponent)
    let name = nameByURI.get(uri)
    if (name === undefined) {
      if (opts.hashClassNames) {
        const hash = createHash('sha256').update(uri).digest('hex')
        // shortcut: 8 hex digits; another groupPreviews() call on the same page
        // collides with odds ~n²/2^33 for n distinct previews, lengthen if pages
        // carry tens of thousands. Within one call a clash takes more digits.
        let len = 8
        while (usedNames.has(`${prefix}-${hash.slice(0, len)}`)) len += 4
        name = `${prefix}-${hash.slice(0, len)}`
      } else {
        name = `${prefix}-${usedNames.size}`
      }
      nameByURI.set(uri, name)
      usedNames.add(name)
    }
    return `${prefix} ${name}`
  })
  const rules = [
    `.${prefix}{background-size:cover;background-position:center;background-repeat:no-repeat}`,
    // Similar previews next to each other compress better
    ...[...nameByURI]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([uri, name]) => `.${name}{background-image:url("${uri}")}`)
  ]
  return {
    css: rules.join('\n'),
    classFor: (i: number) => {
      const name = classNames[i]
      if (name === undefined) throw new RangeError(`No preview at index ${i}`)
      return name
    },
    classNames
  }
}
