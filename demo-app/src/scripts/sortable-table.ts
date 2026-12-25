// Each header cell holds a [data-label] for pages without JavaScript and a hidden
// button that replaces it. Cells sort by data-value; empty values stay at the end.
export function makeSortable(table: HTMLTableElement) {
  const body = table.tBodies[0]
  const rows = [...body.rows]
  const headers = [...(table.tHead?.rows[0].cells ?? [])]
  let last = -1
  let direction = 1
  headers.forEach((header, index) => {
    const button = header.querySelector('button')
    if (!button) return
    const value = (row: HTMLTableRowElement) => row.cells[index].dataset.value ?? ''
    const numeric = rows.every((row) => !Number.isNaN(Number(value(row))))
    header.querySelector<HTMLElement>('[data-label]')!.hidden = true
    button.hidden = false
    button.addEventListener('click', () => {
      direction = last === index ? -direction : 1
      last = index
      headers.forEach((cell, i) => {
        if (i === index) cell.setAttribute('aria-sort', direction === 1 ? 'ascending' : 'descending')
        else cell.removeAttribute('aria-sort')
        const arrow = cell.querySelector('button span')
        if (arrow) arrow.textContent = i !== index ? '↕' : direction === 1 ? '↑' : '↓'
      })
      rows.sort((a, b) => {
        const [left, right] = [value(a), value(b)]
        if (!left || !right) return Number(!left) - Number(!right)
        return direction * (numeric ? Number(left) - Number(right) : left.localeCompare(right))
      })
      body.append(...rows)
    })
  })
}
