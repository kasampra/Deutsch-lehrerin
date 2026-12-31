/// <reference types="vitest" />
import { defaultClientConditions, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Lets speech recognition use several processor cores. Browsers only allow that on isolated pages.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { headers },
  preview: { headers },
  worker: { format: 'es' },
  // speechWorker.ts names the one engine file it needs. Without this, a second 28 MB copy is shipped.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
