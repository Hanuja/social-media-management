import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Proxy /api calls to the WAMP-hosted Core PHP backend.
      // The backend router resolves any URI containing an /api/ segment.
      '/api': {
        target: 'http://localhost/social-media/backend',
        changeOrigin: true,
        rewrite: (path) => `/index.php${path}`,
      },
    },
  },
})
