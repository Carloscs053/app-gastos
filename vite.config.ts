import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// `base` es la ruta donde se publica en GitHub Pages: https://<usuario>.github.io/app-gastos/
export default defineConfig({
  base: '/app-gastos/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'Mis gastos',
        short_name: 'Gastos',
        lang: 'es',
        description: 'Gastos e ingresos de mi cuenta personal',
        theme_color: '#0f5c52',
        background_color: '#0f5c52',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
