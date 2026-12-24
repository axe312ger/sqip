// Shared defs hoisted out of the previews: one copy per page (inline sprite) or per site (external file).
import {
  addXmlns,
  insertAfterRoot,
  memo,
  parse,
  svgo,
  SVGO_PRECISION,
  toXml,
  walk,
  type XChild,
  type XElement
} from '../svg-tools.ts'
import type { Preview, RenderResult, Strategy } from '../types.ts'

const HOISTABLE = new Set([
  'filter',
  'symbol',
  'linearGradient',
  'radialGradient',
  'clipPath',
  'mask',
  'pattern'
])
export const SPRITE_PATH = '/shapes.svg'

const base = memo((svg: string) =>
  svgo(svg, ['preset-default', 'removeXMLNS'], undefined, SVGO_PRECISION)
)

const isEl = (c: XChild): c is XElement => c.type === 'element'

/** Rewrite `#id` references (href and url()) through `map`. */
function renameRefs(root: XElement, map: Map<string, string>) {
  walk(root, (el) => {
    for (const [k, v] of Object.entries(el.attributes)) {
      if (k === 'id' && map.has(v)) el.attributes.id = map.get(v) as string
      else if (
        (k === 'href' || k === 'xlink:href') &&
        v.startsWith('#') &&
        map.has(v.slice(1))
      )
        el.attributes[k] = '#' + map.get(v.slice(1))
      else if (v.includes('url(#'))
        el.attributes[k] = v.replace(/url\(#([^)]+)\)/g, (m, id) =>
          map.has(id) ? `url(#${map.get(id)})` : m
        )
    }
  })
}

interface Page {
  defs: Map<string, { id: string; xml: string; external: boolean }> // content key → hoisted def
  classes: Map<string, string> // CSS filter value → class name
}

/** Hoist one preview's shareable defs into `page`; returns the remaining inline markup. */
export function hoistPreview(
  svg: string,
  index: number,
  page: Page,
  external: boolean
): string {
  const root = parse(base(svg))
  // which ids are referenced via <use href> (external-capable) vs url() (must stay in the page)
  const usedByHref = new Set<string>()
  walk(root, (el) => {
    const h = el.attributes.href ?? el.attributes['xlink:href']
    if (el.name === 'use' && h?.startsWith('#')) usedByHref.add(h.slice(1))
  })
  const rename = new Map<string, string>()
  const hrefRename = new Map<string, string>()
  walk(root, (el) => {
    el.children = el.children.filter((c) => {
      if (!isEl(c) || !c.attributes.id) return true
      if (!(HOISTABLE.has(c.name) || el.name === 'defs')) return true
      const oldId = c.attributes.id
      const rest = { ...c.attributes }
      delete rest.id
      const key = toXml({ ...c, attributes: rest })
      let def = page.defs.get(key)
      if (!def) {
        def = {
          id: `sq${page.defs.size}`,
          xml: '',
          external: external && usedByHref.has(oldId)
        }
        def.xml = toXml({ ...c, attributes: { id: def.id, ...rest } })
        page.defs.set(key, def)
      }
      rename.set(oldId, def.id)
      if (def.external) hrefRename.set(oldId, def.id)
      return false
    })
  })
  // drop emptied <defs>
  walk(root, (el) => {
    el.children = el.children.filter(
      (c) => !(isEl(c) && c.name === 'defs' && c.children.length === 0)
    )
  })
  // remaining ids stay per preview: prefix them
  walk(root, (el) => {
    const id = el.attributes.id
    if (id && !rename.has(id)) rename.set(id, `p${index}${id}`)
  })
  renameRefs(root, rename)
  if (external) {
    walk(root, (el) => {
      for (const k of ['href', 'xlink:href']) {
        const v = el.attributes[k]
        if (v?.startsWith('#') && [...hrefRename.values()].includes(v.slice(1)))
          el.attributes[k] = SPRITE_PATH + v
      }
    })
  }
  // CSS filter functions (blur(12px) from sqip-plugin-blur) become one shared class
  walk(root, (el) => {
    const f = el.attributes.filter
    if (f && !f.startsWith('url(')) {
      let cls = page.classes.get(f)
      if (!cls) {
        cls = `sq-f${page.classes.size}`
        page.classes.set(f, cls)
      }
      delete el.attributes.filter
      el.attributes.class = el.attributes.class
        ? `${el.attributes.class} ${cls}`
        : cls
    }
  })
  return toXml(root)
}

function hoisted(name: string, external: boolean): Strategy {
  return {
    name,
    render: (previews: Preview[]): RenderResult => {
      const page: Page = { defs: new Map(), classes: new Map() }
      const perPreview = previews.map((p, i) =>
        hoistPreview(p.svg, i, page, external)
      )
      const css = [...page.classes]
        .map(([f, c]) => `.${c}{filter:${f}}`)
        .join('')
      const inlineDefs = [...page.defs.values()]
        .filter((d) => !d.external)
        .map((d) => d.xml)
        .join('')
      const externalDefs = [...page.defs.values()]
        .filter((d) => d.external)
        .map((d) => d.xml)
        .join('')
      const allDefs = [...page.defs.values()].map((d) => d.xml).join('')
      const standalone = perPreview.map((m) =>
        insertAfterRoot(
          addXmlns(m.split(`"${SPRITE_PATH}#`).join('"#')),
          (css ? `<style>${css}</style>` : '') +
            (allDefs ? `<defs>${allDefs}</defs>` : '')
        )
      )
      return {
        perPreview,
        head: css ? `<style>${css}</style>` : undefined,
        bodyEnd: inlineDefs
          ? `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${inlineDefs}</defs></svg>\n`
          : undefined,
        assets: externalDefs
          ? [
              {
                path: SPRITE_PATH,
                content: `<svg xmlns="http://www.w3.org/2000/svg"><defs>${externalDefs}</defs></svg>`
              }
            ]
          : undefined,
        standalone
      }
    }
  }
}

/** Shared defs once per page in a hidden inline `<svg>`; CSS blur as one class. */
export const hoistedInline = hoisted('hoisted', false)
/** `<use>` targets in a same-origin `/shapes.svg` (cacheable, +1 request); url() targets stay inline. */
export const externalSprite = hoisted('external-sprite', true)
