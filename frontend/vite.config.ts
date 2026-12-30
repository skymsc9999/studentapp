import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  worker: { format: 'es' },
  plugins: [
    react(),
    {
      name: 'pdf-support-files',
      apply: 'build',
      generateBundle() {
        for (const dir of ['wasm', 'standard_fonts']) {
          const root = `node_modules/pdfjs-dist/${dir}`
          for (const file of readdirSync(root)) {
            const name = file.startsWith('LICENSE') ? `${file}.txt` : file
            this.emitFile({ type: 'asset', fileName: `pdf/${dir}/${name}`, source: readFileSync(`${root}/${file}`) })
          }
        }
      },
    },
    VitePWA({
      manifest: false,
      injectRegister: 'script',
      workbox: {
        // Cache static app files only. Authenticated PDFs are opt-in, per user.
        globPatterns: ['index.html', 'assets/**/*.{js,css,woff2}', 'pdf/**/*.{wasm,js,ttf,pfb}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
})
