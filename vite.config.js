import react from '@vitejs/plugin-react'
import { cwd } from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const { VITE_HAZARD_SERVICE_URL: hazardService } = loadEnv(mode, cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss()],
    optimizeDeps: { entries: ['index.html'] },
    server: {
      watch: { ignored: ['**/tmp/**', '**/var/**', '**/output/**', '**/test-results/**', '**/playwright-report/**'] },
      proxy: { '/api': hazardService || 'http://127.0.0.1:3001', '/hazard-products': hazardService || 'http://127.0.0.1:8080' },
    },
  }
})
