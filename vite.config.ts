import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { renderMath } from './src/yoga-pose/article'

export default defineConfig({
  base: './',
  plugins: [
    {
      name: 'article',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace('<!-- article -->', () =>
            renderMath(readFileSync('src/yoga-pose/article.html', 'utf8')),
          ),
      },
    },
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const capture = id.match(/\/(cmu-\d+)\.json$/)
          if (capture) return capture[1]
          if (id.includes('/node_modules/three/')) return 'three-math'
        },
      },
    },
  },
})
