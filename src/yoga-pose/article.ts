import katex from 'katex'
import { flows } from './flows'
import { analyzeFlow } from './flow-analysis'

/**
 * Typeset the article's maths: each empty `<span data-tex="…">` is set inline, and each
 * `<div data-tex="…">` as a displayed equation. Runs at build time, so pages ship no KaTeX code.
 */
export function renderMath(html: string): string {
  html = html.replace(/<span data-length="([AB])"><\/span>/g, (_, letter: string) => {
    const { frames } = flows.find((f) => f.name === 'Sun Salutation ' + letter)!
    const length = analyzeFlow(frames).traveled.at(-1)!
    return Math.round((length * 180) / Math.PI).toLocaleString('en-US') + '°'
  })
  return html.replace(/<(span|div)\s+data-tex="([^"]*)"\s*><\/\1>/g, (_, tag: string, tex: string) => {
    const displayMode = tag === 'div'
    const math = katex.renderToString(tex, { displayMode, throwOnError: true })
    return `<${tag} class="yp-math${displayMode ? '-block' : ''}">${math}</${tag}>`
  })
}
