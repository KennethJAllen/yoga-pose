import { expect, it } from 'vitest'
import { renderMath } from '../article'
import article from '../article.html?raw'

it('typesets every formula and leaves room for the explorer', () => {
  const html = renderMath(article)
  expect(html).not.toContain('data-tex')
  expect(html.match(/class="yp-math(-block)?"/g)).toHaveLength(article.match(/data-tex/g)!.length)
  expect(html).toContain('id="yp-app"')
})
