import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replaceAll('\\', '/')
          if (normalized.includes('/node_modules/@supabase/')) {
            return 'vendor-supabase'
          }
          if (normalized.includes('/node_modules/lucide-react/')) {
            return 'vendor-lucide'
          }
        },
      },
    },
  },
})
