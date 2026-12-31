import katex from 'katex'

/**
 * Typeset the article's maths: each empty `<span data-tex="…">` is set inline, and each
 * `<div data-tex="…">` as a displayed equation. Runs at build time, so pages ship no KaTeX code.
 */
export function renderMath(html: string): string {
  return html.replace(/<(span|div)\s+data-tex="([^"]*)"\s*><\/\1>/g, (_, tag: string, tex: string) => {
    const displayMode = tag === 'div'
    const math = katex.renderToString(tex, { displayMode, throwOnError: true })
    return `<${tag} class="yp-math${displayMode ? '-block' : ''}">${math}</${tag}>`
  })
}
