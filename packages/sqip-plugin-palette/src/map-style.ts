import { SVG_PAINT_PROPS } from 'sqip'

// Read declaration boundaries, leaving nested values, strings and comments intact.
const TOKEN =
  /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*(?:"|$)|'(?:\\[\s\S]|[^'\\])*(?:'|$)|\\[\s\S]|\s+|./gs

export function mapStyle(
  style: string,
  map: (paint: string) => string
): string {
  let depth = 0
  let property = ''
  let hasColon = false
  let hasFlag = false
  let start = 0
  let end = 0
  let copied = 0
  let result = ''
  const flush = () => {
    if (
      hasColon &&
      start < end &&
      SVG_PAINT_PROPS.some((key) => key === property)
    ) {
      result += style.slice(copied, start) + map(style.slice(start, end))
      copied = end
    }
    property = ''
    hasColon = hasFlag = false
    start = end = 0
  }

  for (const { 0: token, index } of style.matchAll(TOKEN)) {
    if (depth === 0) {
      if (token === ';') {
        flush()
        continue
      }
      if (token === ':' && !hasColon) {
        property = style.slice(start, end).toLowerCase()
        hasColon = true
        start = end = 0
        continue
      }
      if (token === '!' && hasColon) hasFlag = true
    }
    if (token === '(' || token === '[' || token === '{') depth++
    if (depth && (token === ')' || token === ']' || token === '}')) depth--
    if (!hasFlag && !token.startsWith('/*') && !/^\s/.test(token)) {
      if (end === 0) start = index
      end = index + token.length
    }
  }
  flush()
  return result + style.slice(copied)
}
