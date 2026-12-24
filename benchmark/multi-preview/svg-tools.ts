// Small SVG helpers on top of svgo's parser (custom plugins give AST access).
import { optimize, type Config } from 'svgo'

export interface XElement {
  type: 'element'
  name: string
  attributes: Record<string, string>
  children: XChild[]
}
export type XChild = XElement | { type: string; value?: string }

type SvgoPlugins = NonNullable<Config['plugins']>

/**
 * Global svgo precision of the inline rewrites: svgo's default (3). sqip chain output is already at 1;
 * the shape fixtures draw a unit-square path at 3 decimals, which precision 1 visibly breaks.
 */
export const SVGO_PRECISION = 3

/** Run svgo with the given plugins, plus an optional AST transform applied last. */
export function svgo(
  svg: string,
  plugins: SvgoPlugins,
  transform?: (root: XElement) => void,
  floatPrecision?: number
): string {
  const all: SvgoPlugins = [...plugins]
  if (transform) {
    all.push({
      name: 'benchTransform',
      fn: (root) => {
        const el = root.children.find((c) => c.type === 'element')
        // SAFETY: XElement is a structural subset of svgo's XastElement
        if (el) transform(el as unknown as XElement)
        return {}
      }
    })
  }
  return optimize(svg, {
    multipass: plugins.length > 0,
    floatPrecision,
    plugins: all
  }).data
}

/** Parse to the root `<svg>` element. */
export function parse(svg: string): XElement {
  let out: XElement | undefined
  svgo(svg, [], (root) => {
    out = root
  })
  if (!out) throw new Error('No root element')
  return out
}

const escAttr = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
const escText = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;')

export function toXml(node: XChild): string {
  if (node.type === 'text') return escText((node as { value: string }).value)
  if (node.type !== 'element') return ''
  const el = node as XElement
  const attrs = Object.entries(el.attributes)
    .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
    .join('')
  if (el.children.length === 0) return `<${el.name}${attrs}/>`
  return `<${el.name}${attrs}>${el.children.map(toXml).join('')}</${el.name}>`
}

export function walk(
  el: XElement,
  fn: (el: XElement, parent: XElement | null) => void,
  parent: XElement | null = null
) {
  fn(el, parent)
  for (const c of el.children)
    if (c.type === 'element') walk(c as XElement, fn, el)
}

/** Ensure the root has an SVG namespace (inline markup drops it; standalone renderers need it). */
export function addXmlns(svg: string): string {
  return /^<svg[^>]*\sxmlns=/.test(svg)
    ? svg
    : svg.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"')
}

/** Insert markup right after the root `<svg …>` open tag. */
export function insertAfterRoot(svg: string, markup: string): string {
  return svg.replace(/^(<svg[^>]*>)/, `$1${markup}`)
}

/** HTML-attribute escaping (double-quoted). */
export function escapeAttr(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

/** Element count of an HTML document: start tags, with script bodies skipped. */
export function countElements(html: string): number {
  return (
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '<script>')
      .match(/<[a-zA-Z]/g) ?? []
  ).length
}

/** Memoise per-preview transforms (pages re-render the same previews for every N/layout). */
export function memo<A extends unknown[]>(
  fn: (...args: A) => string
): (...args: A) => string {
  const cache = new Map<string, string>()
  return (...args: A) => {
    const key = JSON.stringify(args)
    let v = cache.get(key)
    if (v === undefined) {
      v = fn(...args)
      cache.set(key, v)
    }
    return v
  }
}

/**
 * The SVG a data URI actually delivers (visual-diff input decoded from the
 * page payload, not the source). Raster data URIs are wrapped in an `<image>`.
 */
export function dataUriToSvg(
  uri: string,
  width: number,
  height: number
): string {
  const b64 = /^data:image\/svg\+xml;base64,(.*)$/s.exec(uri)
  if (b64) return Buffer.from(b64[1], 'base64').toString('utf8')
  const plain = /^data:image\/svg\+xml(?:;charset=[^,]*)?,(.*)$/s.exec(uri)
  if (plain) return decodeURIComponent(plain[1])
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><image width="100%" height="100%" preserveAspectRatio="none" href="${escapeAttr(uri)}"/></svg>`
}
