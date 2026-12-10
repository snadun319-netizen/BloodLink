import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Keep browser requests on the dashboard origin. Pin the backend to IPv4
  // rather than depending on how the browser resolves localhost.
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true } },
  },
  preview: {
    proxy: { '/api': { target: 'http://127.0.0.1:4000', changeOrigin: true } },
  },
})
