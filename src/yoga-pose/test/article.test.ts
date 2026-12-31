import { expect, it } from 'vitest'
import { renderMath } from '../article'
import article from '../article.html?raw'

it('typesets every formula and leaves room for the explorer', () => {
  const html = renderMath(article)
  expect(html).not.toContain('data-tex')
  expect(html.match(/class="yp-math(-block)?"/g)).toHaveLength(article.match(/data-tex/g)!.length)
  expect(html).toContain('id="yp-app"')
})

it('pairs each demonstration with mathematics that can be read independently', () => {
  const sections = article.split('<section').slice(1)
  expect(sections).toHaveLength(4)
  expect(article).not.toContain('data-expand')
  for (const section of sections) {
    expect(section).toMatch(/<details open>\s*<summary>[^<]+<\/summary>/)
    expect(section).not.toContain('<summary>The mathematics')
    expect(section.split('<details open>')[0]).not.toContain('data-tex')
    expect(section.split('<details open>')[1]).toContain('data-tex')
  }
})

it('uses the continuous field and keeps totals and metric controls out of the flow', () => {
  const html = renderMath(article)
  expect(article).toContain('\\int_T\\theta')
  expect(article).toContain('\\omega(s,t)')
  expect(html).not.toContain('data-length=')
  expect(html).not.toContain('data-flow-controls')
  expect(html).not.toContain('data-orient')
})
