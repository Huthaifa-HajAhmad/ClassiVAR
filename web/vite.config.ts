import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const env = loadEnv('', '.', 'CLASSIVAR_');

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      manifest: false,
      injectRegister: 'inline',
      workbox: {
        globPatterns: ['index.html', 'assets/*.{js,css,wasm}', 'fonts/*.ttf'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${env.CLASSIVAR_API_PORT ?? '8787'}`,
        changeOrigin: false,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    // spacingGrid.test.ts reads the style sheets; with false they would arrive empty.
    css: true,
    // Many tests click through several steps with the real engine; 5 s is too short on a busy computer.
    testTimeout: 20_000,
  },
});
