import { shortenEllipses } from '../../src/sqip-plugin-svgo'

const ellipse = (rest: string, transform = 'rotate(3 38 8)') =>
  `<ellipse cx="38" cy="8"${rest} rx="19" ry="4" transform="${transform}"/>`

test('names the centre of a rotated ellipse once', () => {
  expect(shortenEllipses(`<svg>${ellipse(' fill="#f00"')}</svg>`)).toBe(
    '<svg><ellipse fill="#f00" rx="19" ry="4" transform="translate(38 8)rotate(3)"/></svg>'
  )
})

test.each([
  ['another centre', ellipse('', 'rotate(3 38 9)')],
  ['more transforms', ellipse('', 'rotate(3 38 8)scale(2)')],
  ['no rotation', '<ellipse cx="38" cy="8" rx="19" ry="4"/>'],
  ['a gradient', `<g fill="url(#a)">${ellipse('')}</g>`],
  ['css', `<style>ellipse{transform-origin:0 0}</style>${ellipse('')}`],
  [
    'an animation',
    `${ellipse('').replace('/>', '>')}<animate attributeName="cx" to="9"/></ellipse>`
  ]
])('keeps an ellipse with %s', (_, svg) => {
  expect(shortenEllipses(svg)).toBe(svg)
})
