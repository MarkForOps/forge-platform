import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
    // Force a single copy of React across all packages in the monorepo.
    // Without this, packages that bundle their own React peer-dep can load
    // a second instance, making BrowserRouter's useRef call fail with
    // "Invalid hook call / Cannot read useRef (null)".
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true, rewrite: p => p.replace(/^\/api/, '') },
    },
  },
})
