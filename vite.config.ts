import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: { host: true, port: 5174 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'mask-icon.svg', 'robots.txt'],
      registerType: 'autoUpdate',
      manifest: {
        id: '/',
        name: 'Heavy Duty Workout Tracker',
        short_name: 'Heavy Duty',
        description: 'A workout log that plans your next session from what you really did.',
        theme_color: '#0e1011',
        background_color: '#0e1011',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone', 'browser'],
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        lang: 'en',
        categories: ['health', 'fitness', 'lifestyle'],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Start open workout',
            short_name: 'Open workout',
            description: 'Start empty and add exercises as you go.',
            url: '/workout/open',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'View progress',
            short_name: 'Progress',
            description: 'See if you are getting stronger.',
            url: '/progress',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Workout history',
            short_name: 'History',
            description: 'Look back at your sessions.',
            url: '/history',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,webp}'],
      },
    }),
  ],
})
