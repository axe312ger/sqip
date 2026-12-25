import { mapSvgPaint, SVG_PAINT_PROPS } from 'sqip'
import { _collections, type CustomPlugin } from 'svgo'

/**
 * Snap RGB to `levels` evenly spaced values per channel. 16 levels give
 * multiples of 17, i.e. every result has a `#rgb` short form.
 */
export function quantizeColor(value: string, levels: number): string {
  const step = 255 / (levels - 1)
  const q = (x: number) => Math.round(Math.round(x / step) * step)
  return mapSvgPaint(
    value,
    (r, g, b) => [q(r), q(g), q(b)],
    _collections?.colorsNames
  )
}

export function assertColorLevels(levels: unknown): number {
  if (
    typeof levels !== 'number' ||
    !Number.isInteger(levels) ||
    levels < 2 ||
    levels > 256
  ) {
    throw new Error(
      `colorLevels must be an integer between 2 and 256, got ${String(levels)}`
    )
  }
  return levels
}

// shortcut: styles with strings, escapes, comments or `;` in parentheses stay
// unchanged, use a CSS parser if such styles should be quantised too
const COMPLEX_STYLE = /["'\\]|\/\*|\([^();]*;/

function quantizeStyle(style: string, levels: number): string {
  if (COMPLEX_STYLE.test(style)) return style
  return style
    .split(';')
    .map((declaration) => {
      const colon = declaration.indexOf(':')
      const prop = declaration.slice(0, colon).trim().toLowerCase()
      if (colon < 0 || !SVG_PAINT_PROPS.some((key) => key === prop))
        return declaration
      const [value, ...flags] = declaration.slice(colon + 1).split('!')
      const color = value.trim()
      return (
        declaration.slice(0, colon + 1) +
        [
          value.replace(color, () => quantizeColor(color, levels)),
          ...flags
        ].join('!')
      )
    })
    .join(';')
}

/** svgo plugin: quantize colour attributes and style declarations. */
export function quantizeColorsPlugin(levels: number): CustomPlugin {
  return {
    name: 'sqipQuantizeColors',
    fn: () => ({
      element: {
        enter(node) {
          for (const prop of SVG_PAINT_PROPS) {
            const v = node.attributes[prop]
            if (v !== undefined)
              node.attributes[prop] = quantizeColor(v, levels)
          }
          const style = node.attributes.style
          if (style !== undefined) {
            node.attributes.style = quantizeStyle(style, levels)
          }
        }
      }
    })
  }
}
