import react from '@vitejs/plugin-react'
import { cwd } from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => {
  const { VITE_HAZARD_SERVICE_URL: hazardService } = loadEnv(mode, cwd(), 'VITE_')
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        injectRegister: false,
        registerType: 'autoUpdate',
        injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['textures/**'], maximumFileSizeToCacheInBytes: 5e6 },
        manifest: {
          name: 'ADYA — Disaster insights',
          short_name: 'ADYA',
          description: 'Hazard susceptibility, live clouds and a saved 14-day forecast for your area.',
          start_url: '/',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#073a57',
          icons: [{ src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
        },
      }),
    ],
    optimizeDeps: { entries: ['index.html'] },
    server: {
      watch: { ignored: ['**/tmp/**', '**/var/**', '**/output/**', '**/test-results/**', '**/playwright-report/**'] },
      proxy: {
        // First match wins: alert sign-ups and Stop links live only on the API, even when /api goes to the hazards demo server.
        '/api/alerts/': 'http://127.0.0.1:3001',
        '/api/u/': 'http://127.0.0.1:3001',
        '/api': hazardService || 'http://127.0.0.1:3001',
        '/hazard-products': hazardService || 'http://127.0.0.1:8080',
      },
    },
  }
})
