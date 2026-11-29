import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { pwa } from './pwa.ts'

export default defineConfig({
  // pwa: build par sw.js + manifest.webmanifest (Phase 5)
  plugins: [react(), tailwindcss(), pwa()],
  // Vite ka cache bhi D: par (CLAUDE.md T9)
  cacheDir: 'D:/BPMC/.cache/vite/web',
})
