import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['campus-seal.png'],
      manifest: {
        name: 'Campus Equipment Management System',
        short_name: 'CEMS',
        description: 'Campus Equipment Management System: asset inventory, maintenance requests and equipment scheduling.',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        configure(proxy) {
          proxy.on('error', (error, _request, response) => {
            console.error(`CEMS API proxy error: ${error.message}`)
            if (!response || response.headersSent || response.destroyed) return
            response.writeHead(503, { 'Content-Type': 'application/json' })
            response.end(JSON.stringify({
              message: 'The CEMS API is not available. Start the system with "npm run dev", then try again.',
            }))
          })
        },
      },
    },
  },
})
