import data from './placeholder-compare.json'

const GRID = '<div class="pc-grid">'
const PHOTO = '<img class="pc-photo"'

/** The placeholder markup of every method, taken apart from its page. */
export const methods = data.pages.map((page) => {
  const start = page.html.indexOf(GRID)
  const end = page.html.lastIndexOf('</figure></div>') + '</figure></div>'.length
  const frames = page.html
    .slice(start, end)
    .split('<div class="pc-frame" style="')
    .slice(1)
    .map((card) => {
      const open = card.indexOf('">') + 2
      const photo = card.indexOf(PHOTO)
      return {
        ratio: card.slice(0, open - 2),
        placeholder: card.slice(open, photo),
        photo: card.slice(photo, card.indexOf('>', photo) + 1),
        credit: card.slice(card.indexOf('<figcaption>') + 12, card.indexOf('</figcaption>')),
      }
    })
  // `head` holds a shared stylesheet, `tail` a shared symbol or decoder script
  return { ...page, frames, head: page.html.slice(0, start), tail: page.html.slice(end) }
})

export type Method = (typeof methods)[number]

/** A photo or placeholder in a box that keeps the photo's aspect ratio. */
export const frame = ({ ratio }: Method['frames'][number], content: string) =>
  `<div class="pc-frame" style="${ratio}">${content}</div>`

export const css = data.css
export const photos = data.photos

/** Styles, symbols and filters of several methods, each only once. */
export const shared = (list: Method[], part: 'head' | 'tail') => [...new Set(list.map((m) => m[part]))].join('')
