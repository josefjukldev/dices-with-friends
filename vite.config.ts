import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Dices with Friends',
        short_name: 'Dices',
        description: 'Farkle scorekeeper for the table. Works offline.',
        lang: 'cs',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#0F3D2E',
        theme_color: '#0F3D2E',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,webp}'] }
    })
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/engine/**', 'src/review/**'],
      reporter: ['text-summary', 'text'],
      // the floor only goes up: raise it when tests are added
      thresholds: {
        'src/engine/**': { lines: 100, functions: 98, statements: 95, branches: 86 },
        'src/review/**': { lines: 100, functions: 100, statements: 97, branches: 82 }
      }
    }
  }
});
