import { parseSvgPaint } from 'sqip'
import { _collections, type CustomPlugin, type XastElement } from 'svgo'

// Rewrites the output of svgo into forms that repeat from shape to shape and
// from preview to preview. That is not always the shortest text, but it is what
// gzip and brotli compress best. svgo would undo it, so this runs last.
//
// Only for documents built like the ones sqip writes, see isPreview(). In any
// other SVG, too many things can depend on how a shape is written.

type Point = [number, number]

/** Width of a custom shape before its uses scale it. */
const SYMBOL_WIDTH = 20

const round = (value: number, digits = 3) => +value.toFixed(digits) + 0

const format = (value: number, digits = 3) =>
  String(round(value, digits)).replace(/^(-?)0\./, '$1.')

/** Numbers with only the separators they need: `4 -2 .5` -> `4-2 .5` */
const join = (values: number[]) =>
  values
    .map((v) => format(v))
    .reduce((s, v) => `${s}${v[0] === '-' ? '' : ' '}${v}`)

const elements = (node: { children: { type: string }[] }) =>
  node.children.filter(
    (child): child is XastElement => child.type === 'element'
  )

const descendants = (node: { children: { type: string }[] }): XastElement[] =>
  elements(node).flatMap((child) => [child, ...descendants(child)])

const PREVIEW_ELEMENTS =
  /^(g|path|rect|ellipse|circle|polygon|use|defs|symbol|filter|fe[A-Z]\w*)$/

/** Flat shapes without CSS, animations, gradients, clips or outside references. */
function isPreview(root: { children: { type: string }[] }): boolean {
  const all = descendants(root)
  const inDefs = new Set(
    all.filter(({ name }) => name === 'defs').flatMap(descendants)
  )
  return all.every(
    (node, i) =>
      (i === 0 ? node.name === 'svg' : PREVIEW_ELEMENTS.test(node.name)) &&
      Object.entries(node.attributes).every(
        ([key, value]) =>
          !/^(style|class|marker.*|transform-origin|stroke-dash.*)$/.test(
            key
          ) &&
          (!value.includes('url(') ||
            (key === 'filter' && node.name === 'g')) &&
          (key !== 'id' || node.name === 'filter' || inDefs.has(node))
      )
  )
}

/** A canvas on which half a unit does not show, also when it is stretched. */
const isLarge = ({ attributes }: XastElement): boolean => {
  const [, , width, height] = (
    attributes.viewBox?.split(/[\s,]+/) ?? [
      0,
      0,
      attributes.width,
      attributes.height
    ]
  ).map(Number)
  return Math.max(width, height) >= 48 && Math.min(width, height) >= 12
}

/** Corners of a path that is one shape with straight edges, else null. */
function corners(d: string, mustReturn = false): Point[] | null {
  if (!/^m[^mcsqta]*$/i.test(d)) return null
  const tokens = d.match(/[a-z]|[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi) ?? []
  const points: Point[] = []
  let command = ''
  let x = 0
  let y = 0
  for (let i = 0; i < tokens.length;) {
    if (/^[a-z]$/i.test(tokens[i])) {
      command = tokens[i++]
      if (/z/i.test(command)) {
        if (i < tokens.length) return null
        break
      }
    }
    const relative = command === command.toLowerCase()
    const next = (from: number) => Number(tokens[i++]) + (relative ? from : 0)
    if (!/v/i.test(command)) x = round(next(x))
    if (!/h/i.test(command)) y = round(next(y))
    if (Number.isNaN(x + y)) return null
    const [px, py] = points.at(-1) ?? []
    if (x !== px || y !== py) points.push([x, y])
  }
  const [first, last] = [points[0], points[points.length - 1]]
  const returns =
    points.length > 1 && first[0] === last[0] && first[1] === last[1]
  if (mustReturn && !returns) return null
  if (returns) points.pop()
  return points.length > 1 ? points : null
}

/** The same shape from every corner, in both directions. */
const orders = (points: Point[]) =>
  [points, [...points].reverse()].flatMap((p) =>
    p.map((_, i) => [...p.slice(i), ...p.slice(0, i)])
  )

/** Relative and unclosed, a fill closes it anyway. */
function relativePath(points: Point[]): string {
  let d = `m${join(points[0])}`
  let last = 'l'
  for (let i = 1; i < points.length; i++) {
    const dx = round(points[i][0] - points[i - 1][0])
    const dy = round(points[i][1] - points[i - 1][1])
    const command = dy === 0 ? 'h' : dx === 0 ? 'v' : 'l'
    const text = join(
      command === 'h' ? [dx] : command === 'v' ? [dy] : [dx, dy]
    )
    d += command !== last ? command : text[0] === '-' ? '' : ' '
    d += text
    last = command
  }
  return d
}

/** Shortest text, then the start next to the origin. */
function polygonPath(points: Point[]): string {
  // Trying every corner takes too long for outlines, and saves little there
  if (points.length > 8) return relativePath(points)
  const rank = (p: Point[]) =>
    relativePath(p).length * 1e6 + Math.abs(p[0][0]) + Math.abs(p[0][1])
  return relativePath(
    orders(points).reduce((best, p) => (rank(p) < rank(best) ? p : best))
  )
}

interface Ellipse {
  cx: number
  cy: number
  rx: number
  ry: number
  /** 0 to 89 */
  angle: number
}

function readEllipse({ attributes }: XastElement): Ellipse | null {
  const { cx = '0', cy = '0', rx, ry, r, transform } = attributes
  const numbers = [cx, cy, rx ?? r, ry ?? r].map(Number)
  if (!numbers.every(Number.isFinite)) return null
  const [x, y] = numbers
  let [, , a, b] = numbers
  if (a <= 0 || b <= 0) return null
  let angle = 0
  if (transform) {
    const [, by, ...centre] =
      /^rotate\((\S+?)(?: ?(-?[\d.]+)[ ,]?(-?[\d.]+))?\)$/.exec(transform) ?? []
    if (!by || Number(centre[0] ?? 0) !== x || Number(centre[1] ?? 0) !== y) {
      return null
    }
    angle = ((Number(by) % 180) + 180) % 180
    if (!Number.isFinite(angle)) return null
  }
  if (angle >= 90) {
    angle -= 90
    ;[a, b] = [b, a]
  }
  return { cx: x, cy: y, rx: a, ry: b, angle: a === b ? 0 : round(angle) }
}

/**
 * One arc that starts and ends one unit apart. The start is rounded, which
 * moves the ellipse by up to 0.7 units.
 */
function arcPath({ cx, cy, rx, ry, angle }: Ellipse): string | null {
  const t = (angle * Math.PI) / 180
  const [cos, sin] = [Math.cos(t), Math.sin(t)]
  // The gap from start to end, on the unit circle
  const [ux, uy] = [cos / rx, -sin / ry]
  const length = Math.hypot(ux, uy)
  if (length > 1.9) return null
  const k = Math.sqrt(1 - (length * length) / 4) / length
  // Start as seen from the centre
  const sx = (-ux / 2 + uy * k) * rx
  const sy = (-uy / 2 - ux * k) * ry
  const x = Math.round(cx + sx * cos - sy * sin)
  const y = Math.round(cy + sx * sin + sy * cos)
  return `m${join([x, y])}a${join([rx, ry, angle])} 1 0 1 0`
}

/** `#rgb` plus an opacity as `#rgba`, when both have 16 levels. */
function shortAlpha({ attributes }: XastElement, hasGroupOpacity: boolean) {
  const opacity = attributes['fill-opacity']
  // Without its own fill-opacity it would get the one of the group
  if (!attributes.fill || (opacity && hasGroupOpacity)) return
  const paint = parseSvgPaint(attributes.fill, _collections?.colorsNames)
  if (!paint) return
  const [r, g, b, a] = paint
  if ([r, g, b].some((v) => v % 17)) return
  const alpha =
    (a === null ? 1 : typeof a === 'number' ? a : parseInt(a, 16) / 255) *
    Number(opacity ?? 1)
  if (alpha === 1 || !(alpha >= 0 && alpha <= 1)) return
  const digits = [r / 17, g / 17, b / 17, Math.round(alpha * 15)]
  if (digits[3] === 15) digits.pop()
  delete attributes['fill-opacity']
  attributes.fill = `#${digits.map((v) => v.toString(16)).join('')}`
}

function tidyPath({ attributes }: XastElement) {
  if (/^M0 0h[\d.]+v[\d.]+H0z$/.test(attributes.d)) {
    // Backgrounds look the same already, and a fill closes them anyway
    attributes.d = attributes.d.slice(0, -1)
    return
  }
  const points = corners(attributes.d)
  if (points && points.length > 2) attributes.d = polygonPath(points)
}

function tidyEllipse(node: XastElement, canArc: boolean) {
  const ellipse = readEllipse(node)
  if (!ellipse) return
  const { attributes } = node
  const { cx, cy, rx, ry, angle } = ellipse
  const d =
    canArc && [cx, cy, rx, ry].every(Number.isInteger) && arcPath(ellipse)
  for (const name of ['cx', 'cy', 'r', 'rx', 'ry', 'transform']) {
    delete attributes[name]
  }
  if (d) {
    node.name = 'path'
    attributes.d = d
    return
  }
  node.name = 'ellipse'
  // rotate(angle cx cy) would need the centre twice
  if (!angle && cx) attributes.cx = format(cx)
  if (!angle && cy) attributes.cy = format(cy)
  attributes.rx = format(rx)
  attributes.ry = format(ry)
  if (angle) {
    attributes.transform = `translate(${join([cx, cy])})rotate(${format(angle)})`
  }
}

/**
 * Triangles whose stroke only hides the gaps between them (sqip-plugin-triangle):
 * the paint once per triangle, and corners in the order that repeats the most.
 */
function tidyMesh(group: XastElement): boolean {
  const paths = elements(group)
  if (group.name !== 'g' || group.attributes['stroke-linecap'] !== 'round') {
    return false
  }
  // svgo moves a paint that all of them share to the group
  const colors = paths.map(({ attributes }) => {
    const { fill, stroke } = { ...group.attributes, ...attributes }
    // `inherit` or `currentColor` could mean two colors
    return fill === stroke &&
      parseSvgPaint(fill ?? '', _collections?.colorsNames)
      ? fill
      : undefined
  })
  const triangles = paths.map(({ name, attributes: { d, ...rest } }) =>
    name === 'path' &&
    Object.keys(rest).every((key) => key === 'fill' || key === 'stroke')
      ? corners(d, true)
      : null
  )
  if (
    group.attributes.color ||
    group.attributes['stroke-linejoin'] ||
    !colors.every(Boolean) ||
    !triangles.every((points) => points && points.length < 4) ||
    !triangles.some((points) => points?.length === 3)
  ) {
    return false
  }
  // The paths are closed now, so there are no caps left to be round
  delete group.attributes['stroke-linecap']
  group.attributes['stroke-linejoin'] = 'round'
  const oneColor = new Set(colors).size === 1
  group.attributes.fill = group.attributes.stroke = oneColor
    ? (colors[0] as string)
    : 'currentColor'
  let seen = ''
  paths.forEach((path, i) => {
    const points = triangles[i] as Point[]
    let best = { d: '', repeated: -1 }
    for (const order of orders(points)) {
      const d = `M${join(order.flat())}z`
      let repeated = 0
      for (let from = 0; from < d.length; from++) {
        while (
          from + repeated < d.length &&
          seen.includes(d.slice(from, from + repeated + 1))
        ) {
          repeated++
        }
      }
      if (repeated > best.repeated) best = { d, repeated }
    }
    // The neighbours are near, looking further back takes too long
    seen = (seen + best.d).slice(-2000)
    path.attributes = {
      ...(!oneColor && { color: colors[i] as string }),
      d: best.d
    }
  })
  return true
}

/**
 * Custom shapes: every use names its own box, and the symbol has the size of the
 * source file. Drawn SYMBOL_WIDTH wide around 0,0 instead, a use only needs
 * translate(), rotate() and scale().
 */
function shrinkSymbol(symbol: XastElement, uses: XastElement[]): boolean {
  const { id, viewBox, preserveAspectRatio, overflow, ...rest } =
    symbol.attributes
  // Without overflow it would clip, which a group does not do
  if (preserveAspectRatio !== 'none' || overflow !== 'visible') return false
  if (!id || !viewBox || Object.keys(rest).length) return false
  const [left, top, width, height] = viewBox.split(/[\s,]+/).map(Number)
  if (!(width > 0 && height > 0)) return false
  // Percentages refer to the symbol
  const values = descendants(symbol).flatMap((node) =>
    Object.values(node.attributes)
  )
  if (values.some((value) => value.includes('%'))) return false

  const boxes = uses.map(({ attributes }) => {
    const { x = 0, y = 0, transform } = attributes
    const [w, h] = [Number(attributes.width), Number(attributes.height)]
    const [cx, cy] = [Number(x) + w / 2, Number(y) + h / 2]
    const [, angle, turnX, turnY] =
      /^rotate\((\S+) (-?[\d.]+)[ ,]?(-?[\d.]+)\)$/.exec(transform) ?? []
    // The shapes plugin rounds the box, so its centre is a little off
    const inPlace = Math.hypot(Number(turnX) - cx, Number(turnY) - cy) < 0.2
    return w > 0 && h > 0 && Number.isFinite(cx + cy) && (!transform || inPlace)
      ? { cx, cy, w, h, angle }
      : null
  })
  if (!boxes.length || boxes.includes(null)) return false

  const scale = SYMBOL_WIDTH / width
  uses.forEach(({ attributes }, i) => {
    const { cx, cy, w, h, angle } = boxes[i] as NonNullable<(typeof boxes)[0]>
    for (const name of ['x', 'y', 'width', 'height']) delete attributes[name]
    const [sx, sy] = [w / SYMBOL_WIDTH, h / (height * scale)]
    attributes.transform =
      `translate(${join([round(cx, 1), round(cy, 1)])})` +
      (angle ? `rotate(${angle})` : '') +
      `scale(${Math.abs(sx - sy) < 0.01 * sx ? format(sx) : join([sx, sy])})`
  })
  // Only matters for strokes
  for (const child of elements(symbol)) delete child.attributes['vector-effect']
  symbol.name = 'g'
  symbol.attributes = {
    id,
    transform: `scale(${scale})translate(${-left - width / 2} ${-top - height / 2})`
  }
  return true
}

/** svgo still has to apply the new transform to the paths, see `onChange`. */
export function symbolPlugin(onChange: () => void): CustomPlugin {
  return {
    name: 'sqipSymbols',
    fn: (root) => {
      const all = descendants(root)
      // A stroke would get thinner with the shape, and small ones need more digits
      if (!isPreview(root) || !isLarge(all[0])) return
      if (all.some((node) => node.attributes.stroke)) return
      for (const { name, children } of all) {
        if (name !== 'defs') continue
        for (const symbol of elements({ children })) {
          if (symbol.name !== 'symbol') continue
          const uses = all.filter(
            ({ attributes }) =>
              (attributes.href ?? attributes['xlink:href']) ===
              `#${symbol.attributes.id}`
          )
          if (shrinkSymbol(symbol, uses)) onChange()
        }
      }
    }
  }
}

/**
 * `alpha16`: opacities may be rounded to 16 levels, like the colours.
 * `roundEllipses`: ellipses may move by up to 0.7 units.
 */
export function tidyPlugin(
  alpha16: boolean,
  roundEllipses: boolean
): CustomPlugin {
  return {
    name: 'sqipTidy',
    fn: (root) => {
      if (!isPreview(root)) return
      const visit = (
        node: XastElement,
        inherited: { stroke?: string; opacity?: string; canArc: boolean }
      ) => {
        const { attributes } = node
        const stroke = attributes.stroke ?? inherited.stroke
        if (node.name === 'svg' || node.name === 'g') {
          if (tidyMesh(node)) return
          const next = {
            stroke,
            opacity: attributes['fill-opacity'] ?? inherited.opacity,
            // Half a unit would be more once it is scaled
            canArc:
              inherited.canArc &&
              /^(translate\([^)]*\))?$/.test(attributes.transform ?? '')
          }
          for (const child of elements(node)) visit(child, next)
          return
        }
        if (!/^(path|rect|ellipse|circle|polygon|use)$/.test(node.name)) return
        // The shape of a use could have its own fill, but not the opacity
        const isMixed = node.name === 'use' && attributes['fill-opacity']
        if (alpha16 && !isMixed) shortAlpha(node, Boolean(inherited.opacity))
        if ((stroke ?? 'none') !== 'none') return
        if (node.name === 'path' && attributes.d) tidyPath(node)
        if (node.name === 'ellipse' || node.name === 'circle') {
          tidyEllipse(node, inherited.canArc)
        }
      }
      const [svg] = elements(root)
      visit(svg, {
        canArc: roundEllipses && isLarge(svg)
      })
    }
  }
}
