import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

export default defineConfig({
  root: resolve(__dirname),
  plugins: [vue(), tailwindcss()],
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    // Use terser instead of esbuild for minification: esbuild's identifier
    // mangler breaks @xterm/xterm's TypeScript enum IIFE (emits
    // `(void 0||(i={}))` referencing an undeclared `i`, throwing
    // "i is not defined" at runtime when rendering TUIs like opencode).
    minify: 'terser',
  },
  server: {
    proxy: {
      '/api': 'http://localhost:4001',
      '/v1': 'http://localhost:4001',
      '/session': { target: 'ws://localhost:4001', ws: true },
    },
  },
});
