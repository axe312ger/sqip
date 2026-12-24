// Compact preview format + client-side decoder that rebuilds inline SVG.
//
// Grammar (one string per preview, stored in `data-q`):
//   node  := text | tag attr* ('{' node* '}' | ';')
//   tag   := code | '~' name '='          code = one char indexing TAGS
//   attr  := ['|'] (code | '~' name '=') value   code indexes ATTRS; '|' separates attributes
//   text  := '`' chars '`'
// Values escape `\ | { ;` with a backslash, text escapes `\` and '`'.
import {
  addXmlns,
  escapeAttr,
  memo,
  parse,
  type XChild,
  type XElement
} from '../svg-tools.ts'
import type { Preview, Strategy } from '../types.ts'
import { inlineSvgMarkup } from './baselines.ts'
import { precision, rewrite } from './inline.ts'
import { LEVELS } from './transforms.ts'

export const CODES =
  'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const TAGS =
  'svg g path rect ellipse circle polygon use defs filter feGaussianBlur symbol image polyline line linearGradient radialGradient stop clipPath mask'.split(
    ' '
  )
export const ATTRS =
  'fill fill-opacity d transform width height x y cx cy rx ry r points href viewBox id filter opacity stroke stroke-width class style preserveAspectRatio stdDeviation fill-rule vector-effect offset stop-color stroke-linecap stroke-linejoin x1 x2 y1 y2 clip-path'.split(
    ' '
  )

const code = (dict: string[], name: string) => {
  const i = dict.indexOf(name)
  return i >= 0 ? CODES[i] : `~${name}=`
}
const escValue = (v: string) => v.replace(/[\\|{;]/g, '\\$&')

function encodeNode(node: XChild): string {
  if (node.type === 'text')
    return (
      '`' + (node as { value: string }).value.replace(/[\\`]/g, '\\$&') + '`'
    )
  if (node.type !== 'element') return ''
  const el = node as XElement
  const attrs = Object.entries(el.attributes)
    .filter(([k]) => !k.startsWith('xmlns'))
    .map(([k, v]) => code(ATTRS, k) + escValue(v))
    .join('|')
  const kids = el.children.map(encodeNode).join('')
  return code(TAGS, el.name) + attrs + (kids ? `{${kids}}` : ';')
}

export function encode(svg: string): string {
  return encodeNode(parse(svg))
}

/** Reference decoder; DECODER_JS is the same algorithm, minified for the page. */
export function decode(s: string): string {
  let i = 0
  const read = (stops: string) => {
    let o = ''
    for (; i < s.length; i++) {
      const c = s[i]
      if (c === '\\') {
        o += s[++i]
        continue
      }
      if (stops.includes(c)) break
      o += c
    }
    return o
  }
  const name = (dict: string[]) => {
    const c = s[i++]
    if (c === '~') {
      const n = read('=')
      i++
      return n
    }
    return dict[CODES.indexOf(c)]
  }
  const esc = (v: string) =>
    v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const node = (): string => {
    if (s[i] === '`') {
      i++
      const t = read('`')
      i++
      return t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    }
    const tag = name(TAGS)
    let o = '<' + tag
    while (i < s.length && s[i] !== '{' && s[i] !== ';') {
      if (s[i] === '|') i++
      o += ' ' + name(ATTRS) + '="' + esc(read('|{;')) + '"'
    }
    if (s[i++] === ';') return o + '/>'
    o += '>'
    while (s[i] !== '}') o += node()
    i++
    return o + '</' + tag + '>'
  }
  let o = ''
  while (i < s.length) o += node()
  return o
}

// prettier-ignore
export const DECODER_JS = `(()=>{const C="${CODES}",T="${TAGS.join(' ')}".split(" "),A="${ATTRS.join(' ')}".split(" "),E=v=>v.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");document.querySelectorAll("[data-q]").forEach(e=>{const s=e.dataset.q;let i=0;const r=t=>{let o="";for(;i<s.length;i++){const c=s[i];if(c=="\\\\"){o+=s[++i];continue}if(t.includes(c))break;o+=c}return o},n=d=>{const c=s[i++];if(c=="~"){const x=r("=");i++;return x}return d[C.indexOf(c)]},N=()=>{if(s[i]=="\`"){i++;const t=r("\`");i++;return t.replace(/&/g,"&amp;").replace(/</g,"&lt;")}const g=n(T);let o="<"+g;while(i<s.length&&s[i]!="{"&&s[i]!=";"){if(s[i]=="|")i++;o+=" "+n(A)+'="'+E(r("|{;"))+'"'}if(s[i++]==";")return o+"/>";o+=">";while(s[i]!="}")o+=N();i++;return o+"</"+g+">"};let o="";while(i<s.length)o+=N();e.outerHTML=o})})()`

function decoderCandidate(
  name: string,
  prepare: (svg: string, index: number) => string
): Strategy {
  const enc = memo((svg: string, i: number) => encode(prepare(svg, i)))
  return {
    name,
    render: (previews: Preview[]) => {
      const codes = previews.map((p, i) => enc(p.svg, i))
      const runtimeDom = codes.map(decode)
      return {
        perPreview: codes.map((c) => `<i data-q="${escapeAttr(c)}"></i>`),
        bodyEnd: `<script>${DECODER_JS}</script>\n`,
        runtimeDom,
        standalone: runtimeDom.map(addXmlns)
      }
    }
  }
}

/** Input: the inline-svg baseline's markup (svgo, ids prefixed). */
export const jsDecoder = decoderCandidate('js-decoder', inlineSvgMarkup)
/** Input: precision-p0-q16 rewrite. */
export const jsDecoderP0Q16 = decoderCandidate('js-decoder-p0-q16', (svg, i) =>
  rewrite(svg, i, precision(true, LEVELS[16]))
)
