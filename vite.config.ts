/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // a new version waits for a tap on the home screen, never mid-game
      manifest: {
        name: 'Phasekeeper', short_name: 'Phasekeeper', description: 'Phase 10 scores, phases and skips for the whole table',
        display: 'fullscreen', orientation: 'any', background_color: '#08070c', theme_color: '#08070c', start_url: '/', id: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'], navigateFallbackDenylist: [/^\/api\//] },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
});
