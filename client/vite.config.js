import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'HKTrav',
        short_name: 'HKTrav',
        description: 'Live Hong Kong bus times',
        display: 'standalone',
        theme_color: '#0a6b6b',
        background_color: '#f2f7f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      // Live times are never cached: an old countdown is worse than none.
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname === '/api/routes',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'routes' },
          },
          // Styles name the current tile set, so they are checked each time.
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/styles\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'map-styles', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 30 * 24 * 3600,
                purgeOnQuotaError: true,
              },
              // Opaque responses (status 0) are padded to megabytes each.
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  server: { proxy: { '/api': 'http://localhost:3001' } },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
