/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `npm run build` writes to ../web/dist, which app/server.py serves. `npm run dev` proxies /api to the Python
// server (real or SEVA_FAKE_BACKEND=1); set SEVA_API to point at another port.
const api = process.env['SEVA_API'] ?? 'http://localhost:8510';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: api, changeOrigin: false } } },
  build: {
    outDir: '../web/dist',
    emptyOutDir: true,
    // The server's CSP allows no inline scripts or styles, and fonts may not be data: URIs.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
});
