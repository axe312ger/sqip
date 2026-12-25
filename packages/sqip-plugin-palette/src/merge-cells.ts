import { mergeRects, parseSvgPaint, type Rect } from 'sqip'

const SVG_NS = 'http://www.w3.org/2000/svg'
const CELL_ATTRS = new Set(['x', 'y', 'width', 'height', 'fill'])
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function cell(node: Element): Rect | null {
  if (
    node.localName !== 'rect' ||
    node.namespaceURI !== SVG_NS ||
    node.hasChildNodes() ||
    Array.from(node.attributes).some(({ name }) => !CELL_ATTRS.has(name))
  )
    return null

  const dimension = (key: string, fallback = '') => {
    const value = (node.getAttribute(key) ?? fallback).trim()
    return NUMBER.test(value) ? Number(value) : NaN
  }
  const x = dimension('x', '0')
  const y = dimension('y', '0')
  const width = dimension('width')
  const height = dimension('height')
  const fill = node.getAttribute('fill')
  if (
    !fill ||
    !parseSvgPaint(fill) ||
    ![x, y, x + width, y + height].every(Number.isFinite) ||
    !(x + width > x && y + height > y)
  )
    return null
  return { x, y, width, height, fill }
}

function isPlainGroup(group: Element, root: Element): boolean {
  for (let node = group; ; node = node.parentNode as Element) {
    if (
      node.hasAttribute('style') ||
      (node.getAttribute('stroke') ?? 'none') !== 'none'
    )
      return false
    if (node === root) return true
    if (node.localName !== 'g' || node.namespaceURI !== SVG_NS) return false
  }
}

export function mergePaintedCells(root: Element): void {
  // Stylesheets can address cells by sibling position or geometry.
  if (root.querySelector('style, link')) return
  for (const group of Array.from(root.querySelectorAll('g'))) {
    if (!isPlainGroup(group, root)) continue
    let nodes: Element[] = []
    let cells: Rect[] = []
    for (const node of [...Array.from(group.children), null]) {
      const rect = node && cell(node)
      if (rect) {
        nodes.push(node)
        cells.push(rect)
        continue
      }
      if (cells.length > 1) {
        const merged = mergeRects(cells)
        if (merged.length < cells.length) {
          for (const rect of merged) {
            const element = root.ownerDocument.createElementNS(SVG_NS, 'rect')
            for (const [key, value] of Object.entries(rect))
              element.setAttribute(key, String(value))
            group.insertBefore(element, nodes[0])
          }
          for (const old of nodes) group.removeChild(old)
        }
      }
      nodes = []
      cells = []
    }
  }
}
