import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
<<<<<<< HEAD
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
=======
      '/api': 'http://localhost:5000',
>>>>>>> 8a5945a1fb96fe3d1ccde931bc345f4b9ca5b04d
    },
  },
})
