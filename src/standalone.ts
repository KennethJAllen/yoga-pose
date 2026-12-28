import '@fontsource-variable/source-sans-3'
import 'katex/dist/katex.min.css'
import './standalone.css'
import katex from 'katex'
import { mount } from './yoga-pose/main'

for (const el of document.querySelectorAll<HTMLElement>('[data-tex]')) {
  katex.render(el.dataset.tex ?? '', el, {
    displayMode: el.classList.contains('cs-math-block'),
    throwOnError: false,
  })
}

const root = document.getElementById('yp-app')
if (root) mount(root)
