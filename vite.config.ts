import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Dices with Friends',
        short_name: 'Dices',
        description: 'Farkle scorekeeper for the table. Works offline.',
        lang: 'en',
        display: 'standalone',
        id: './',
        start_url: './',
        scope: './',
        background_color: '#1D2145',
        theme_color: '#1D2145',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        // the gingerbread sprites are only used in the Christmas look: they are cached when first needed
        // (and fetched ahead once that look is on), not at install
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /\/ginger\/\d+\.webp$/,
            handler: 'CacheFirst',
            options: { cacheName: 'ginger-sprites', expiration: { maxEntries: 60 } }
          }
        ]
      }
    })
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**', 'src/review/**', 'src/state/**', 'src/storage/**', 'src/sync/**'],
      reporter: ['text-summary', 'text'],
      // the floor only goes up: raise it when tests are added
      thresholds: {
        'src/engine/**': { lines: 100, functions: 98, statements: 95, branches: 86 },
        'src/review/**': { lines: 100, functions: 100, statements: 97, branches: 82 },
        'src/storage/**': { lines: 94, functions: 90, statements: 90, branches: 85 },
        'src/sync/**': { lines: 95, functions: 95, statements: 92, branches: 80 },
        'src/state/**': { lines: 45, functions: 40, statements: 40, branches: 25 }
      }
    }
  }
});
