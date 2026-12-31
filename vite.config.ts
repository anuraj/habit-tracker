import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/habit-tracker/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Daymark - Habit Tracker',
        short_name: 'Daymark',
        description: 'Small steps. Lasting habits. Your offline-first habit tracker.',
        start_url: '/habit-tracker/',
        scope: '/habit-tracker/',
        display: 'standalone',
        related_applications: [
          { platform: 'webapp', url: 'https://anuraj.github.io/habit-tracker/manifest.webmanifest', id: 'https://anuraj.github.io/habit-tracker/' },
        ],
        prefer_related_applications: false,
        theme_color: '#245c45',
        background_color: '#f7f8f2',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        importScripts: ['/habit-tracker/notification-worker.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
