/** Compact SVG serialisation of placed shapes. */
import type { ShapeSource } from 'sqip'

import {
  type PlacedShape,
  type RGB,
  isVertexKind,
  rectCorners
} from './raster.js'

export interface SvgInput {
  /** displayed size */
  width: number
  height: number
  /** working resolution = viewBox */
  viewWidth: number
  viewHeight: number
  /** null: no background rect */
  background: RGB | null
  shapes: PlacedShape[]
  /** user shape, defined once and reused */
  custom: Pick<ShapeSource, 'id' | 'symbol'> | null
}

const hex2 = (v: number) => v.toString(16).padStart(2, '0')

/** `#rgb` when lossless, else `#rrggbb`. */
export function hexColor([r, g, b]: RGB): string {
  if (r % 17 === 0 && g % 17 === 0 && b % 17 === 0) {
    return `#${(r / 17).toString(16)}${(g / 17).toString(16)}${(b / 17).toString(16)}`
  }
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`
}

/** Shortest decimal: 0.5 → ".5", -0.25 → "-.25" */
export function formatNumber(value: number): string {
  return String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, '$1.')
}

function element(shape: PlacedShape, fill: string, id?: string): string {
  const p = shape.p
  if (isVertexKind(shape.kind)) return `<path${fill} d="M${p.join(' ')}z"/>`
  const [cx, cy, a, b, rotation] = p
  switch (shape.kind) {
    case 'ellipse':
    case 'rotatedellipse':
      return `<ellipse${fill} cx="${cx}" cy="${cy}" rx="${a}" ry="${b}"${
        rotation ? ` transform="rotate(${rotation} ${cx} ${cy})"` : ''
      }/>`
    case 'rect':
      return rotation
        ? `<path${fill} d="M${rectCorners(p).join(' ')}z"/>`
        : `<rect${fill} x="${cx - a}" y="${cy - b}" width="${2 * a}" height="${2 * b}"/>`
    default:
      return `<use${fill} href="#${id}" x="${formatNumber(cx - a)}" y="${formatNumber(cy - b)}" width="${formatNumber(2 * a)}" height="${formatNumber(2 * b)}"${
        rotation ? ` transform="rotate(${rotation} ${cx} ${cy})"` : ''
      }/>`
  }
}

export function toSvg(input: SvgInput): string {
  const { width, height, viewWidth, viewHeight, background, shapes } = input
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${viewWidth} ${viewHeight}"`
  // Working size is rounded, so stretch instead of letterboxing
  if (width * viewHeight !== height * viewWidth) {
    svg += ' preserveAspectRatio="none"'
  }
  svg += '>'
  if (background) {
    svg += `<rect width="${viewWidth}" height="${viewHeight}" fill="${hexColor(background)}"/>`
  }
  if (input.custom && shapes.length) {
    // Only matters for strokes, which are never drawn here
    const symbol = input.custom.symbol.replaceAll(
      ' vector-effect="non-scaling-stroke"',
      ''
    )
    svg += `<defs>${symbol}</defs>`
  }
  const alphas = new Set(shapes.map((shape) => shape.alpha))
  const shared = alphas.size === 1 ? shapes[0].alpha : null
  // Parts of a custom shape may overlap, fill-opacity would add up there
  const attribute = input.custom ? 'opacity' : 'fill-opacity'
  const grouped = shared !== null && shared < 1 && !input.custom
  if (grouped) svg += `<g fill-opacity="${formatNumber(shared)}">`
  for (const shape of shapes) {
    const opacity =
      grouped || shape.alpha === 1
        ? ''
        : ` ${attribute}="${formatNumber(shape.alpha)}"`
    const fill = ` fill="${hexColor(shape.color)}"${opacity}`
    svg += element(shape, fill, input.custom?.id)
  }
  if (grouped) svg += '</g>'
  return svg + '</svg>'
}
